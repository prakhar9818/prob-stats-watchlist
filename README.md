# Probability & Statistics watch list

A web app for working through the 109 Probability and Statistics lectures of IIT Patna's M.Tech AI & DSE semester 1 (EMC 5103): Rich Radke's *Probability Bites* and Prof. Somesh Kumar's NPTEL course. Videos play **inside the app**, and your ticks, notes and the place you stopped in each video **sync across all your devices** once you sign in with Google.

**Live app:** https://prakhar9818.github.io/prob-stats-watchlist/

**Semester 1 reading plan:** https://prakhar9818.github.io/prob-stats-watchlist/plan/ (a separate page in `plan/index.html`: what to read by which date, in all four subjects)

It is the standalone version of the "Probability & Statistics watch list" page in Claude. That page keeps working and is still where notes are made automatically. Ticks and notes pass between the two through a Google Sheet, usually within two minutes (see [Sync with the Claude watch list](#sync-with-the-claude-watch-list)).

---

## Contents

- [What it does](#what-it-does)
- [How to use it](#how-to-use-it)
- [Money and notes](#money-and-notes)
- [How it works](#how-it-works)
- [Security and privacy](#security-and-privacy)
- [Run it locally](#run-it-locally)
- [Tests](#tests)
- [Deploy](#deploy)
- [Firebase setup (for a new copy)](#firebase-setup-for-a-new-copy)
- [Sync with the Claude watch list](#sync-with-the-claude-watch-list)
- [Changing the video list](#changing-the-video-list)
- [Troubleshooting](#troubleshooting)
- [Project structure](#project-structure)

---

## What it does

- **Plays each lecture in the app.** It uses YouTube's official IFrame Player API in privacy-enhanced mode (`youtube-nocookie.com`). Fullscreen, playback speed, captions and quality are in the player's own controls.
- **Picks up where you stopped.** The app saves your position every 15 seconds while a video plays, and again whenever you pause, close the video or switch videos. On another device, the same video resumes from that spot, and a "Start over" link is offered.
- **Ticks a video when it finishes.** This is on by default and can be turned off in the video window.
- **Syncs live across devices.** Tick a video on your phone and it shows as ticked on your laptop within a second or two. It works offline too: changes are kept and sent when the device is back online.
- **Syncs with the Claude watch list.** Ticks and notes made on the Claude page show up here, and the other way round, usually within two minutes.
- **Opens your notes for each video (owner only).** A doc icon beside each video opens its newest Google Doc of notes; the small arrow lists every version. The video window has the same buttons. They appear only while you're signed in with the owner's account.
- **Shows the syllabus for each video.** The units from your EMC 5103 syllabus tree that the video covers, with priority (P0–P3), scope and what to read, plus the official 2024 course outline for the topic group.
- **Weights progress by watching time.** Progress is shown overall, per source and per group, plus "Next up".
- **Lets you jot a note under each video.** Use it to record confusions with timestamps, for example.
- **Includes the revision-book plan.** It holds the three prompts to copy.
- **Works on phones.** The video window fills the screen, with Previous and Next at the bottom.

## How to use it

1. Open https://prakhar9818.github.io/prob-stats-watchlist/.
2. Press **Sign in with Google** and choose your account. Until you sign in, everything is saved in this browser only.
3. Tap a video's **title** to open the video window. Then:
   - Press play. Use the player's ⛶ button for fullscreen and ⚙ for speed.
   - Use **Previous / Next** at the bottom, or the ← → keys, to move through the list. These follow the filter you chose (All / To watch / Watched).
   - **Mark watched** ticks the video. It is also ticked automatically when the video ends, if "Tick as watched when it ends" is on.
   - **Start videos muted** remembers your choice on this device.
   - Write in **Your note**. It saves by itself and appears under the video in the list too.
   - **Open on YouTube / Open on NPTEL** opens the original page in a new tab.
   - Press **Esc**, tap ×, or tap outside the window to close it.
4. In the list, tick the box to mark a video watched. Use **Collapse all / Expand all** at the bottom right. Opening one group closes the others.
5. The dot under the progress card shows sync status: *Synced to your account*, *Saving…*, *Offline*, and so on.

Keyboard shortcuts in the video window: `←` `→` for previous and next, `Esc` to close. When the player has focus, YouTube's own shortcuts work: `k` play/pause, `f` fullscreen, `m` mute, `j`/`l` back/forward 10 s, `<` `>` speed.

Add `?mute=1` to the address to start every video muted (handy in a library or when testing), and `?login=redirect` to sign in with a full-page redirect instead of a pop-up.

## Money and notes

**This app cannot spend money.** It has no button that starts paid work.

Notes from the videos (Google Docs made with Gemini) are created by a background Claude task that only the owner's Claude account can run, from the Claude watch list. That page asks you to confirm the estimated cost before anything starts. The app links to it ("Make notes in the Claude watch list") and to each group's notes folder in Google Drive. Both links are kept in your private settings in the database, not in this public code.

**How notes avoid errors and wasted money** (all done by the Claude watch list and its background task; the app only shows the result):

- **Credits first.** Gemini is paid from prepaid credits in AI Studio. When they run out, every request is refused with error 402. Each run first makes one tiny check call (well under ₹1); if credits are empty it stops before any video, marks the videos *paused* (not failed) and records it. The Claude page then warns before spending, and the app shows "paused · credits" with a link to AI Studio billing. Refused requests cost nothing.
- **Never paying twice.** Gemini's answer for each video is saved in Drive (*Gemini answers* folder) before the notes are written. A retry, or a new version of the notes, reuses it at no Gemini cost unless you tick "Have Gemini watch again". Uploads are checked first, so a retried run never makes a duplicate doc.
- **Videos Gemini can't use** (private, removed, too long…) are marked *blocked* with the reason, left out of bulk runs, and shown as "can't open video" here. All 109 videos were checked on 26 Dec 2026: every one is public and playable, the longest is 54 minutes.
- **Runs sized by length.** A run holds up to 4 videos and about 75 minutes of video, so long NPTEL lectures don't overload one run.

Firebase runs on the free **Spark plan** with no billing account attached, so it can't be charged either. If a free quota were ever exceeded, Firebase would stop serving until the next day rather than bill.

## How it works

```
Browser (GitHub Pages, static files)
 ├─ index.html + css/app.css + js/*.js     plain ES modules, no build step
 ├─ YouTube IFrame Player API              in-app player (youtube-nocookie.com)
 ├─ Firebase Authentication                Sign in with Google (pop-up, redirect fallback on phones)
 └─ Cloud Firestore (asia-south1, Mumbai)  real-time sync + offline cache (IndexedDB)
        ▲
        │  every minute: Apps Script in the sync sheet (bridge/Code.gs)
        ▼
Google Sheet "Prob & Stats watch list · sync"  ◄──►  Claude watch list page (Google Sheets connector)
```

**Data model** (Firestore):

| Path | Fields | Meaning |
|---|---|---|
| `users/{uid}/videos/{videoKey}` | `d` bool, `c` string (≤ 5000 chars), `u` ms timestamp, `pos` s, `dur` s | watched, note, last change, resume position, length |
| `users/{uid}/meta/links` | `artifact`, `folders.{g1..g7}` | private links to the Claude watch list and the Drive notes folders |
| `users/{uid}/meta/docs` | `j` JSON string `{videoKey: [[version, Google Doc id, made ms], …]}`, `s` JSON string `{v: {videoKey: {s: paused\|blocked, n, at}}, g: {s: ok\|nocredit, at}}`, `u` ms | each video's notes docs (newest first) and processing state; written only by the sync script |

Video keys look like `pb5` (Probability Bites #5) or `np46` (NPTEL lesson 46).

**Sync rules:** each video is one document. The app listens to your collection with `onSnapshot`. A local change waits about 0.9 s for typing to pause, then is written with `setDoc(..., {merge: true})`. If an incoming change is older than an unsaved local edit, the local edit wins. Signed out, the same data lives in `localStorage`. When you sign in, any unsaved local changes are uploaded.

**Code map:**

| File | What it does |
|---|---|
| `js/data.js` | video list, lengths, YouTube ids, topic groups, syllabus units and mapping (data only) |
| `js/logic.js` | pure functions: catalog, progress, next/previous, resume point, merge, record cleaning, import |
| `js/store.js` | Firebase init, Google sign-in, Firestore listener and writes |
| `js/player.js` | YouTube IFrame API loader and a single reusable player |
| `js/app.js` | the interface: list, groups, filters, progress, account bar, video window |
| `js/firebase-config.js` | Firebase web config (identifies the project; not a secret) |
| `firestore.rules` | security rules, deployed in the Firebase console |

## Security and privacy

- **Only the owner's account can read or write data.** The Firestore rules allow access to `users/{uid}/…` only when the signed-in user's id is the owner's id. They also check the shape of every record: allowed fields, types, a note length limit and the video-key format. Anyone else who signs in is told that sync is private, and their ticks stay in their own browser.
- **The Firebase config in `js/firebase-config.js` is public by design.** It only names the project. Access is enforced by Authentication and the rules. The API key is also restricted, in Google Cloud, to this site, the Firebase sign-in domain and `http://localhost:5173`.
- **The site sends a Content-Security-Policy.** It allows scripts only from this site, Firebase (`gstatic.com`, `apis.google.com`) and YouTube, and frames only from YouTube and the Firebase sign-in domain.
- **No analytics or tracking.** Google Analytics was left off when the Firebase project was created. Videos use YouTube's privacy-enhanced mode.
- **The code is public; your data isn't.** The repository is public so GitHub Pages can host it for free. The video list and code are visible to anyone. Your ticks, notes and links are only in your Firestore data.
- **Notes docs are protected twice, on Google's servers.** First, the list of doc links lives in `users/{uid}/meta/docs`, which the Firestore rules let only the owner's account read; no app can write it (only the sync script, running as the owner, fills it in). A signed-out visitor or another Google account gets "permission denied" from the server, so the buttons never appear for them. Second, the docs themselves are private in Google Drive (shared with no one, no link sharing), so even a leaked link only shows Google's "You need access" page; editing needs the owner's account. The app keeps the list in memory only and drops it on sign-out.
- **The sync sheet and its script are private to the owner.** The sheet isn't shared. The script runs only in the owner's Google account, with the permissions the owner granted once: this spreadsheet, outside requests, its own timer and Firestore. It talks to Firestore with the owner's Google sign-in, so the database rules don't apply to it, but Google Cloud only lets the project's owner do that.
- **Never put passwords or private keys in this repository.** Nothing here needs one.

## Run it locally

You need any static file server; there is nothing to build. `localhost` is already an authorised domain for Google sign-in.

```bash
git clone https://github.com/prakhar9818/prob-stats-watchlist.git
cd prob-stats-watchlist
npm run dev            # serves on http://localhost:5173  (uses npx http-server)
# or, without Node:
python3 -m http.server 5173
```

Open http://localhost:5173. Sign-in, sync and the player work exactly as on the live site, against the same Firebase project.

## Tests

```bash
npm test               # Node 18+, no dependencies (node:test)
```

The unit tests in `tests/logic.test.js` check that:
- the catalog has 109 unique videos numbered in order, and each has a YouTube id and a length;
- every video maps to real syllabus units, and every group has an official outline;
- progress weighting, next/previous with filters, resume points and merge rules behave correctly;
- records are cleaned to the shape the security rules accept, and import ignores unknown or older data.

### Production check (done before each release)

Last run on 26 Dec 2026 against the live site, with videos muted. Everything passed: Google sign-in, owner-only sync, a tick in one tab appearing in another, play inside the app with YouTube's fullscreen control present, resume at the saved second, Next/Previous/Esc, and anonymous reads and writes refused (HTTP 403).

1. Open the live URL with `?mute=1`. Check that the list, progress and "Next up" show.
2. Sign in with Google and confirm the status says "Synced to your account".
3. Tick a video in one tab. It ticks in a second tab within a couple of seconds.
4. Open a video and play it (muted). Confirm the player shows YouTube's fullscreen and settings buttons.
5. Play a few seconds and pause. Reopen the video in the other tab and confirm it offers to resume there.
6. Try Next/Previous, the arrow keys and Esc. Check the phone layout at about 390 px wide.

## Deploy

The site is served by **GitHub Pages** from the `main` branch, root folder (Settings → Pages). A `.nojekyll` file makes Pages serve the files as they are.

```bash
git add -A && git commit -m "Describe the change" && git push
```

Pages publishes in about a minute. Because the files are plain modules, the browser may cache them, so do a hard reload to see a new version at once.

If you change `firestore.rules`, publish it in **Google Cloud console → Firestore → Security → New ruleset** (or Firebase console → Firestore → Rules). The file in the repository is the reference copy of what is live.

## Firebase setup (for a new copy)

These are the steps used to create project `prob-stats-watchlist`. You only need them to make a fresh copy.

1. **Create a project** in the [Firebase console](https://console.firebase.google.com). Leave Google Analytics off. It runs on the Spark plan by default; don't add billing.
2. **Authentication → Sign-in method → Google → Enable.** Set a support email.
3. **Authentication → Settings → Authorized domains:** add your Pages domain (here `prakhar9818.github.io`). `localhost` is there by default.
4. **Firestore:** create the `(default)` database in Native mode. Choose a region; this one uses `asia-south1` (Mumbai), and the region can't be changed later. Start with deny-all rules.
5. **Register a web app** (Project settings → Your apps → Web). Copy its config into `js/firebase-config.js`.
6. **Sign in once on the site.** Then copy your user id from Authentication → Users into `firestore.rules` (in `isOwner`) and publish the rules.
7. **Optional:** save the private links shown in the video window. Open the app signed in as the owner, open the browser console and run
   ```js
   wl.setLinks({artifact: "https://claude.ai/artifact/…", folders: {g1: "<Drive folder id>", g2: "…"}})
   ```
   This writes `users/{uid}/meta/links`, which only the owner can read.
8. **Optional but recommended:** in Google Cloud → APIs & Services → Credentials, restrict the "Browser key" to HTTP referrers `https://<you>.github.io/*`, `https://<project>.firebaseapp.com/*` (the sign-in helper) and `http://localhost:5173/*` (the local dev server).

## Sync with the Claude watch list

The Claude page can't reach Firestore, and this app can't reach the Claude page's storage, so a Google Sheet in the owner's Drive sits between them: **Prob & Stats watch list · sync**, in the watch-list folder. It has one row per video:

| key | video | watched | note | updated (ms) | position (s) | length (s) |
|---|---|---|---|---|---|---|

- **Notes docs → app.** When the Claude page finds the notes docs in Drive, it writes each video's list to the sheet's **docs** tab (`key | [[version, doc id, made ms], …] | state`), plus a `_gemini` row with the credit state. The script checks every entry (known video key, well-formed doc id) and copies the list to `users/{uid}/meta/docs` whenever it changes.
- **Claude page ⇄ sheet.** The Claude page reads the sheet with the owner's Google Sheets connector when it opens, every minute while it's visible, and about 2.5 s after any change. It writes only *watched*, *note* and *updated*.
- **Sheet ⇄ app.** A Google Apps Script bound to the sheet (`bridge/Code.gs`, project "Watch list sync") runs every minute as the owner. It asks Firestore only for records changed in the last few minutes (about one read when nothing changed), reads everything every 6 hours, and copies each row whichever way is newer. From the sheet it writes only *watched*, *note* and *updated*, so the app's saved position is kept.
- **Conflicts:** for each video the newer *updated* time wins, the same rule the app and the page use on their own.
- **Notes** are stored in the sheet as text (the note column is formatted as plain text and each note is written with a leading apostrophe), so a note like `=x` or `12` stays as typed.
- **Cost:** none. Apps Script is free, the connector calls are free, and Firestore stays within the free Spark quota with no billing account.
- **Limits:** a run takes about 2 seconds, so the script uses roughly 50 of the 90 minutes a day that Google gives timed scripts on a personal account. If that ever ran out, the sync would pause until the next day and catch up then; nothing is lost, because each side keeps its own copy.

**Leave the sheet alone.** Renaming the tab, moving rows or deleting the key column breaks the sync. Editing a cell by hand works only if you also put a newer time in *updated*.

**Checking or stopping the bridge:** open the sheet → Extensions → Apps Script. Run `status` to see the last run (View → Logs), `stop` to turn the sync off, and `setup` to turn it on again. Executions lists every run and any error.

**Setting it up again** (for a new copy): make the sheet with the header row above and one row per video key, format column D as plain text, then Extensions → Apps Script, paste `bridge/Code.gs` and `bridge/appsscript.json` (turn on "Show appsscript.json" in Project Settings), change `PROJECT` and `OWNER_UID` if needed, and run `setup` once. Google asks for permission for this spreadsheet, outside requests, triggers and Firestore. Then set `SHEET_ID` in the Claude page.

### Importing by hand

Before the sheet existed, the owner's ticks and notes from the Claude page were imported once. To import again by hand, open the app signed in, open the browser console (F12) and run:

```js
wl.import({ "pb0": {"d": true, "c": "note text", "u": 1798160000000}, "pb1": {"d": true, "c": "", "u": 1798160000000} })
```

The import keeps whichever side is newer, per video. `wl.export()` returns the app's data in the same shape.

## Changing the video list

Everything about the videos is in `js/data.js`:

- `PB`: `[key, title, YouTube id]` for Probability Bites; `PBLEN` holds their lengths.
- `B`, `C`: `[key, title, NPTEL lesson id, length, optional?]` for NPTEL; `NPYT` holds their YouTube ids.
- `GROUPS`: `[title, dates, picks]`. The picks are 1-based positions in the combined pool (PB, then B, then C).
- `SYL`, `VSYL`, `GOFF`: the syllabus units, the units for each video, and the official outline for each group.

Run `npm test` after any change. The tests catch missing YouTube ids, lengths and syllabus links.

## Troubleshooting

| Problem | What to do |
|---|---|
| "The owner of this video doesn't allow it to play on other sites" | That YouTube video has embedding turned off. Use **Open on YouTube**. |
| Sign-in pop-up doesn't appear | Allow pop-ups for the site, or open the app with `?login=redirect` to sign in with a full-page redirect. If the browser blocks pop-ups outright, the app switches to the redirect by itself. |
| Status says "Sync is private to this app's owner" | You're signed in with an account that isn't the owner's. Sign out and use the owner's Google account. |
| Status says "Couldn't sync" | Check your connection. Changes are kept and retried when the device is back online. |
| A new version doesn't show | Hard reload (Ctrl+Shift+R, or Cmd+Shift+R on a Mac). GitHub Pages and the browser cache files for a few minutes. |
| Player stays black | Check that nothing blocks `youtube-nocookie.com` (some ad blockers do), then reload. |

## Project structure

```
index.html            page markup, section styles, Content-Security-Policy
css/app.css           app-only styles (account bar, player, options)
js/app.js             interface
js/store.js           Firebase Auth + Firestore
js/player.js          YouTube IFrame Player API
js/logic.js           pure logic (unit-tested)
js/data.js            videos, groups, syllabus mapping
js/firebase-config.js Firebase web config
firestore.rules       security rules (reference copy)
bridge/Code.gs        Apps Script that syncs the sheet and Firestore (reference copy)
bridge/appsscript.json  its manifest (time zone, permissions)
tests/logic.test.js   unit tests (node:test)
package.json          npm run dev / npm test
.nojekyll             serve files as-is on GitHub Pages
```
