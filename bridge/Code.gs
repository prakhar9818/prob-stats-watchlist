/**
 * Watch-list sync bridge: Google Apps Script bound to the sync sheet.
 *
 *   watch-list app (Firestore)  <->  this sheet  <->  Claude watch list page (Google Sheets connector)
 *
 * A time-driven trigger runs sync() every minute as the sheet's owner. Each video is one row:
 *   A key | B video | C watched | D note | E updated (ms) | F position (s) | G length (s)
 * For each row the side with the newer "updated" value wins, the same rule the app and the page use.
 *
 * Cost: none. Apps Script is free, and Firestore calls are billed to the Firebase project, which is on
 * the free Spark plan with no billing account. Each run reads only the records changed in the last
 * few minutes (about 1 Firestore read when nothing changed), plus a full read every 6 hours.
 */
const PROJECT = 'prob-stats-watchlist';
const OWNER_UID = 'q0xMSPbGPDe7YUljQ9OVv5i03Z13';
const SHEET_NAME = 'sync';
const DOCS = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents';
const VIDEOS = DOCS + '/users/' + OWNER_UID + '/videos';
const KEY_RE = /^(pb|np)\d{1,3}$/;
const LOOKBACK_MS = 10 * 60 * 1000;      // re-check records changed in the last 10 minutes (device clocks can differ)
const FULL_EVERY_MS = 6 * 60 * 60 * 1000; // and read every record every 6 hours

function headers_() {
  // X-Goog-User-Project sends the call to the Firebase project (free quota) instead of the script's hidden project.
  return { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': PROJECT };
}

function call_(url, opts) {
  const r = UrlFetchApp.fetch(url, Object.assign({ headers: headers_(), muteHttpExceptions: true }, opts || {}));
  const code = r.getResponseCode();
  if (code >= 300) {
    const err = new Error('Firestore ' + code + ': ' + r.getContentText().slice(0, 300));
    err.transient = code === 429 || code >= 500;
    throw err;
  }
  return JSON.parse(r.getContentText() || '{}');
}

const num_ = v => v ? Number(v.integerValue != null ? v.integerValue : v.doubleValue || 0) : 0;
function fromDoc_(d) {
  const f = d.fields || {};
  return { k: d.name.split('/').pop(), d: !!(f.d && f.d.booleanValue), c: (f.c && f.c.stringValue) || '',
    u: num_(f.u), pos: num_(f.pos), dur: num_(f.dur) };
}

function listAll_() {
  const out = {};
  let token = '';
  do {
    const j = call_(VIDEOS + '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : ''));
    (j.documents || []).forEach(d => { const r = fromDoc_(d); out[r.k] = r; });
    token = j.nextPageToken || '';
  } while (token);
  return out;
}

function changedSince_(u) {
  const body = { structuredQuery: { from: [{ collectionId: 'videos' }],
    where: { fieldFilter: { field: { fieldPath: 'u' }, op: 'GREATER_THAN', value: { integerValue: String(Math.max(0, Math.floor(u))) } } } } };
  const res = call_(DOCS + '/users/' + OWNER_UID + ':runQuery', { method: 'post', contentType: 'application/json', payload: JSON.stringify(body) });
  const out = {};
  (Array.isArray(res) ? res : []).forEach(x => { if (x.document) { const r = fromDoc_(x.document); out[r.k] = r; } });
  return out;
}

function getOne_(k) {
  const r = UrlFetchApp.fetch(VIDEOS + '/' + k, { headers: headers_(), muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return null;
  if (r.getResponseCode() >= 300) throw new Error('Firestore ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return fromDoc_(JSON.parse(r.getContentText()));
}

// The page changes only watched, note and updated, so only those go to Firestore and the app's
// saved position stays. A record that does not exist yet also gets position 0 and the length.
function writeFirestore_(k, s, exists) {
  const fields = { d: { booleanValue: !!s.d }, c: { stringValue: String(s.c || '').slice(0, 5000) }, u: { integerValue: String(Math.floor(s.u)) } };
  if (!exists) { fields.pos = { integerValue: '0' }; fields.dur = { integerValue: String(Math.max(0, Math.floor(s.dur || 0))) }; }
  const mask = Object.keys(fields).map(f => 'updateMask.fieldPaths=' + f).join('&');
  call_(VIDEOS + '/' + k + '?' + mask, { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ fields }) });
}

// Notes are written as text: the leading apostrophe stops Sheets reading "=..." as a formula or "12" as a number.
const noteCell_ = c => c ? "'" + c : '';

function sync() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  const props = PropertiesService.getScriptProperties();
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    const rows = sh.getRange(2, 1, n, 7).getValues();
    const now = Date.now();
    let fsU = JSON.parse(props.getProperty('fsU') || 'null');
    let cursor = Number(props.getProperty('cursor') || 0);
    const lastFull = Number(props.getProperty('lastFull') || 0);
    let fresh;
    if (!fsU || now - lastFull > FULL_EVERY_MS) {
      fresh = listAll_();
      fsU = {};
      Object.keys(fresh).forEach(k => { fsU[k] = fresh[k].u; });
      props.setProperty('lastFull', String(now));
    } else {
      fresh = changedSince_(cursor - LOOKBACK_MS);
      Object.keys(fresh).forEach(k => { fsU[k] = fresh[k].u; });
    }
    Object.keys(fresh).forEach(k => { cursor = Math.max(cursor, fresh[k].u); });

    let toSheet = 0, toApp = 0;
    rows.forEach((row, i) => {
      const k = String(row[0]);
      if (!KEY_RE.test(k)) return;
      const s = { d: row[2] === true || String(row[2]).toUpperCase() === 'TRUE', c: String(row[3] == null ? '' : row[3]),
        u: Number(row[4]) || 0, pos: Number(row[5]) || 0, dur: Number(row[6]) || 0 };
      const fu = fsU[k] || 0;
      let f = fresh[k];
      if (!f && fu > s.u) f = getOne_(k); // Firestore is newer but this run did not read it
      if (f && f.u > s.u) {
        sh.getRange(2 + i, 3, 1, 5).setValues([[f.d, noteCell_(f.c), f.u, f.pos, f.dur || s.dur]]);
        toSheet++;
      } else if (s.u > fu) {
        writeFirestore_(k, s, k in fsU);
        fsU[k] = s.u;
        cursor = Math.max(cursor, s.u);
        toApp++;
      }
    });
    props.setProperties({ fsU: JSON.stringify(fsU), cursor: String(cursor),
      lastSync: new Date(now).toISOString() + ' · to sheet ' + toSheet + ' · to app ' + toApp, lastError: '' });
  } catch (e) {
    props.setProperty('lastError', new Date().toISOString() + ' ' + e.message);
    if (!e.transient) throw e; // a lasting problem (for example lost permission) shows up in the script's Executions list
  } finally {
    lock.releaseLock();
  }
}

/** Run once by hand: authorises the script and starts the every-minute sync. Safe to run again. */
function setup() {
  stop();
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(1).create();
  sync();
  const p = PropertiesService.getScriptProperties();
  Logger.log('Sync is on. ' + p.getProperty('lastSync') + (p.getProperty('lastError') ? ' · last error: ' + p.getProperty('lastError') : ''));
}

/** Stops the automatic sync. */
function stop() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sync').forEach(t => ScriptApp.deleteTrigger(t));
}

/** Shows when the last sync ran and what it did (View → Logs). */
function status() {
  const p = PropertiesService.getScriptProperties();
  Logger.log('Last sync: ' + p.getProperty('lastSync') + ' · last error: ' + (p.getProperty('lastError') || 'none') +
    ' · triggers: ' + ScriptApp.getProjectTriggers().length);
}
