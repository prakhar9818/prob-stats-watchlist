// Probability & Statistics watch list: the app.
// Works signed out (saved in this browser). Signed in with the owner's Google account, every tick, note and
// playback position syncs through Firestore to every device, live.
import {SYL,VSYL,GOFF} from "./data.js";
import {buildCatalog,fmtM,fmtClock,timeOf,pct,pct1,step,resumeAt,mergeRemote,toRecord,importRecords,parseDocs,parseStates} from "./logic.js";
import * as P from "./player.js";

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const params=new URLSearchParams(location.search);

const {parts,all,byKey}=buildCatalog();
const keys=new Set(all.map(i=>i.k));
const partOf={};for(const p of parts)partOf[p.id]=p;

// ---------- local state (works without signing in) ----------
const LS="pswl-app-v1",PREF="pswl-app-prefs-v1";
let state={},dirty=new Set(),prefs={muted:false,autoMark:true};
try{const s=JSON.parse(localStorage.getItem(LS)||"{}");state=s.state||{};dirty=new Set(s.dirty||[])}catch(e){}
try{prefs={...prefs,...JSON.parse(localStorage.getItem(PREF)||"{}")}}catch(e){}
const persist=()=>{try{localStorage.setItem(LS,JSON.stringify({state,dirty:[...dirty]}))}catch(e){}};
const savePrefs=()=>{try{localStorage.setItem(PREF,JSON.stringify(prefs))}catch(e){}};
const isDone=k=>!!state[k]?.d;

// ---------- list ----------
const DONE='<svg class="okm" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.5 6.5 5 9l4.5-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHEV='<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const statLine=(d,n,w,t,sep)=>{
  const W=Math.round(w/60),T=Math.round(t/60);
  if(!d)return `${n} videos${sep}${fmtM(T)}`;
  if(d>=n)return `${DONE}${n} videos${sep}${fmtM(T)}`;
  return `${d}/${n} videos${sep}${fmtM(W)}/${fmtM(T)}${sep}${fmtM(T-W)} left`;
};
const meta=p=>{
  const share=Math.round(100*p.items.reduce((s,i)=>s+i.sec,0)/all.reduce((s,i)=>s+i.sec,0));
  return `<span class="pfix"><span class="pd">${esc(p.d)}</span><i>·</i><span class="share" title="This group's fixed share of all watching time">${share}% of total</span></span><i class="sep">·</i><span class="pstat" id="ps-${p.id}"></span>`;
};
const row=it=>`<li class="row" id="r-${it.k}"><label class="ck"><input type="checkbox" id="c-${it.k}" data-k="${it.k}" aria-label="Watched: ${esc(it.t)}"></label><div class="top"><span class="n">${it.n}</span><button class="t" type="button" data-open="${it.k}" aria-haspopup="dialog">${esc(it.t)}</button>${it.len?`<span class="meta">${esc(it.len)}</span>`:""}${it.o?`<span class="opt">optional</span>`:""}<span class="dx" id="x-${it.k}"></span></div><div class="vers" id="vl-${it.k}" hidden></div><textarea id="m-${it.k}" data-k="${it.k}" rows="1" placeholder="Note…" aria-label="Note for ${esc(it.t)}"></textarea></li>`;

const FK="pswl-app-fold-v1";
let fold=null;
try{const s=localStorage.getItem(FK);if(s!==null)fold=new Set(JSON.parse(s))}catch(e){}
if(!fold){const nx=parts.find(p=>p.items.some(i=>!isDone(i.k)))||parts[0];fold=new Set(parts.filter(p=>p!==nx).map(p=>p.id))}
$("parts").innerHTML=parts.map(p=>`<section class="part${fold.has(p.id)?" fold":""}" id="part-${p.id}"><div class="ph"><h2><button class="tog" id="tog-${p.id}" type="button" data-p="${p.id}" aria-expanded="${!fold.has(p.id)}" aria-controls="body-${p.id}">${CHEV}<span>${esc(p.h)}</span></button></h2><span class="pc"><span class="pmeta">${meta(p)}</span><span class="pp" id="pc-${p.id}"></span></span></div><div class="sbar" aria-hidden="true"><i id="sb-${p.id}"></i></div><div class="pbody" id="body-${p.id}"><ol class="list">${p.items.map(row).join("")}<li class="empty" id="e-${p.id}"></li></ol></div></section>`).join("");

const fabState=()=>{const n=parts.filter(p=>fold.has(p.id)).length;$("foldAll").disabled=n===parts.length;$("openAll").disabled=n===0};
const setFold=(id,on)=>{if(on)fold.add(id);else fold.delete(id);$("part-"+id).classList.toggle("fold",on);$("tog-"+id).setAttribute("aria-expanded",String(!on))};
const saveFold=()=>{try{localStorage.setItem(FK,JSON.stringify([...fold]))}catch(e){}fabState()};
fabState();
const PK="pswl-app-plan-v1";
const setPlan=open=>{$("part-plan").classList.toggle("fold",!open);$("tog-plan").setAttribute("aria-expanded",String(open))};
try{if(localStorage.getItem(PK)==="open")setPlan(true)}catch(e){}
// One group at a time: opening a group closes the others, and the tapped heading stays where it was on screen
document.addEventListener("click",e=>{
  const t=e.target.closest?.(".tog");if(!t)return;
  if(t.id==="tog-plan"){const open=$("part-plan").classList.contains("fold");setPlan(open);try{localStorage.setItem(PK,open?"open":"closed")}catch(e){}return}
  const id=t.dataset.p;
  if(!fold.has(id)){setFold(id,true);saveFold();return}
  const y0=t.getBoundingClientRect().top;
  for(const p of parts)setFold(p.id,p.id!==id);
  saveFold();
  const dy=t.getBoundingClientRect().top-y0;if(dy)window.scrollBy(0,dy);
});
$("foldAll").addEventListener("click",()=>{for(const p of parts)setFold(p.id,true);saveFold()});
$("openAll").addEventListener("click",()=>{for(const p of parts)setFold(p.id,false);saveFold()});
// Copy buttons on the prompts
const copyText=async t=>{try{await navigator.clipboard.writeText(t);return true}catch(e){}
  try{const ta=document.createElement("textarea");ta.value=t;ta.setAttribute("readonly","");ta.style.cssText="position:fixed;top:0;left:0;opacity:0;font-size:16px";document.body.appendChild(ta);ta.select();const ok=document.execCommand("copy");ta.remove();return ok}catch(e){return false}};
document.addEventListener("click",async e=>{
  const b=e.target.closest?.(".copy");if(!b)return;
  const pre=b.closest(".prompt").querySelector("pre"),lbl=b.querySelector("span");
  if(await copyText(pre.textContent)){lbl.textContent="Copied";b.classList.add("ok")}
  else{lbl.textContent="Select and copy";const r=document.createRange();r.selectNodeContents(pre);const s=getSelection();s.removeAllRanges();s.addRange(r)}
  clearTimeout(b._t);b._t=setTimeout(()=>{lbl.textContent="Copy";b.classList.remove("ok")},1800);
});

const grow=m=>{m.style.height="auto";m.style.height=m.scrollHeight+"px"};
let vmKey=null;
const apply=k=>{
  const s=state[k]||{},c=$("c-"+k),m=$("m-"+k),r=$("r-"+k);if(!c)return;
  c.checked=!!s.d;r.classList.toggle("done",!!s.d);
  if(document.activeElement!==m){m.value=s.c||"";grow(m)}
  if(vmKey===k)vmSync();
};
// The doc icon beside a video opens its newest notes; the arrow lists every version. Owner only.
const DOC_SVG='<svg viewBox="0 0 16 16" width="17" height="17" aria-hidden="true"><path d="M4 1.8h5.2L12.5 5v9.2H4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M9 2v3.3h3.3M6 8.3h4.5M6 10.8h4.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
const CARET_SVG='<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const fmtWhen=t=>{try{return new Date(t).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}catch(e){return ""}};
const renderDoc=k=>{
  const x=$("x-"+k),vl=$("vl-"+k);if(!x)return;
  x.textContent="";if(vl){vl.textContent="";vl.hidden=true}
  const vs=owner?(ndocs[k]||[]):[],ps=owner?nstate.v[k]:null;
  if(ps&&!vs.length){const b=node("span","pst stale",ps.s==="blocked"?(/copyright|recitation/i.test(ps.n||"")?"copyright filter":"can't open video"):"paused · credits");b.title=ps.n||"";x.append(b)}
  if(!vs.length)return;
  const top=vs[0];
  const a=node("a","doc");a.href=top.url;a.target="_blank";a.rel="noopener";
  a.title=`Open notes, version ${top.v}`;a.setAttribute("aria-label",a.title);
  a.innerHTML=DOC_SVG;a.append(node("small",null,"v"+top.v));x.append(a);
  if(vs.length<2)return;
  const open=vOpen.has(k);
  const b=node("button","vbtn");b.type="button";b.dataset.vk=k;
  b.title=`All ${vs.length} versions`;b.setAttribute("aria-label",b.title);
  b.setAttribute("aria-expanded",String(open));b.setAttribute("aria-controls","vl-"+k);
  b.innerHTML=CARET_SVG;x.append(b);
  if(vl&&open){
    for(const o of vs){
      const c=node("a","vchip"+(o===top?" cur":""));c.href=o.url;c.target="_blank";c.rel="noopener";
      c.setAttribute("aria-label",`Open notes, version ${o.v}`+(o.t?`, made ${fmtWhen(o.t)}`:""));
      c.append(node("b",null,"v"+o.v));if(o.t)c.append(node("span",null,fmtWhen(o.t)));vl.append(c);
    }
    vl.hidden=false;
  }
};
document.addEventListener("click",e=>{
  const b=e.target.closest?.(".vbtn[data-vk]");if(!b)return;
  const k=b.dataset.vk;if(vOpen.has(k))vOpen.delete(k);else vOpen.add(k);renderDoc(k);
});
const filterEmpty=()=>{
  const f=document.body.dataset.f;
  for(const p of parts){
    const d=p.items.filter(i=>isDone(i.k)).length,e=$("e-"+p.id);
    const none=(f==="todo"&&d===p.items.length)||(f==="done"&&d===0);
    e.style.display=none?"block":"none";
    e.textContent=f==="todo"?"All watched in this part.":"Nothing watched in this part yet.";
  }
};
const progress=()=>{
  for(const p of parts){
    const [w,t]=timeOf(p.items,isDone);
    $("pc-"+p.id).textContent=pct(w,t)+"%";
    $("ps-"+p.id).innerHTML=statLine(p.items.filter(i=>isDone(i.k)).length,p.items.length,w,t,"<i>·</i>");
    $("pc-"+p.id).classList.toggle("full",w>=t);
    $("sb-"+p.id).style.width=(100*w/t)+"%";
  }
  for(const [id,src] of [["a","pb"],["b","np"]]){
    const its=all.filter(i=>i.src===src),[w,t]=timeOf(its,isDone);
    $("mini-"+id).textContent=pct(w,t)+"%";
    $("mc-"+id).innerHTML=statLine(its.filter(i=>isDone(i.k)).length,its.length,w,t," · ");
    $("bar-"+id).style.width=(100*w/t)+"%";
  }
  const [w,t]=timeOf(all,isDone),d=all.filter(i=>isDone(i.k)).length;
  $("pct").textContent=pct1(w,t)+"%";
  $("barAll").style.width=(100*w/t)+"%";
  $("gsub").innerHTML=statLine(d,all.length,w,t," · ");
  const nx=all.find(i=>!isDone(i.k)),a=$("nextLink"),b=$("nextBtn");
  if(nx){a.textContent=`#${nx.n} · ${nx.t}`;a.disabled=false;a.dataset.k=nx.k;b.dataset.k=nx.k;b.hidden=false}
  else{a.textContent=`All ${all.length} watched. Well done.`;a.disabled=true;b.hidden=true}
  filterEmpty();
};

// ---------- sync status ----------
const ST={local:"Saved on this device · sign in to sync across devices",connecting:"Connecting…",synced:"Synced to your account",saving:"Saving…",
  offline:"Offline · changes are kept and sync when you're back online",error:"Couldn't sync · changes are kept on this device and will retry",
  guest:"Sync is private to this app's owner · saved on this device only"};
const status=s=>{$("status").dataset.s=s;$("statusText").textContent=ST[s]};

// ---------- saving ----------
let store=null,owner=false,links=null;
// Notes docs: {key: [{v, id, t, url}]}, newest first. Held in memory only, filled while the owner is signed in, emptied on sign-out.
let ndocs={},nstate={v:{},g:null};const vOpen=new Set();
const BILLING_URL="https://aistudio.google.com/billing";
const busy={},again={},timers={};
const anyBusy=()=>Object.values(busy).some(Boolean);
const push=k=>{
  if(!store||!owner){status(store&&store.currentUser()?"guest":"local");return}
  if(busy[k]){again[k]=1;return}
  busy[k]=1;status(navigator.onLine?"saving":"offline");
  (async()=>{
    let ok=true;
    try{do{again[k]=0;await store.pushVideo(k,toRecord(state[k]||{}))}while(again[k]);dirty.delete(k);persist()}
    catch(e){ok=false;console.warn("sync",k,e)}
    busy[k]=0;
    if(!ok)status(navigator.onLine?"error":"offline");else if(!anyBusy())status("synced");
  })();
};
const save=k=>{state[k]={...(state[k]||{}),u:Date.now()};dirty.add(k);persist();progress();push(k)};
const setWatched=(k,on)=>{state[k]={...(state[k]||{}),d:on};apply(k);save(k)};

document.addEventListener("change",e=>{
  const c=e.target;if(!c.matches?.(".ck input"))return;
  setWatched(c.dataset.k,c.checked);
});
const noteInput=(k,v,from)=>{
  state[k]={...(state[k]||{}),c:v};persist();
  const m=$("m-"+k);if(m&&m!==from){m.value=v;grow(m)}
  const vn=$("vm-note");if(vmKey===k&&vn&&vn!==from)vn.value=v;
  clearTimeout(timers[k]);timers[k]=setTimeout(()=>{timers[k]=0;save(k)},900);
};
document.addEventListener("input",e=>{
  const m=e.target;if(m.tagName!=="TEXTAREA"||!m.dataset.k)return;
  if(m.closest(".row"))grow(m);
  noteInput(m.dataset.k,m.value,m);
});
document.addEventListener("focusout",e=>{
  const m=e.target;if(m.tagName!=="TEXTAREA"||!m.dataset.k)return;
  const k=m.dataset.k;if(timers[k]){clearTimeout(timers[k]);timers[k]=0;save(k)}
});
$("nextBtn").addEventListener("click",()=>{const k=$("nextBtn").dataset.k;if(k)setWatched(k,true)});
for(const b of document.querySelectorAll(".chip[data-f]"))b.addEventListener("click",()=>{
  document.body.dataset.f=b.dataset.f;
  for(const x of document.querySelectorAll(".chip[data-f]"))x.setAttribute("aria-pressed",String(x===b));
  filterEmpty();if(vmKey)vmSync();
});
addEventListener("resize",()=>{for(const m of document.querySelectorAll(".row textarea"))if(m.value)grow(m)});
addEventListener("online",()=>{for(const k of [...dirty])push(k)});
addEventListener("offline",()=>{if(owner)status("offline")});

// ---------- account bar ----------
const G_SVG='<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';
const renderAcct=u=>{
  const a=$("acct");a.textContent="";
  if(!store){a.append(node("span","hint","Sync isn't available right now · everything is saved on this device."));return}
  if(!u){
    const b=node("button","btn sm gbtn");b.type="button";b.innerHTML=G_SVG+"<span>Sign in with Google</span>";
    b.addEventListener("click",async()=>{b.disabled=true;try{await store.signIn()}catch(e){status("error");console.warn(e)}b.disabled=false});
    a.append(b,node("span","hint","Sign in to sync your ticks, notes and where you stopped in each video across your devices."));return;
  }
  const who=node("div","who"),av=node("span","av");
  const nm=u.displayName||u.email||"Signed in";
  if(u.photoURL){const img=node("img");img.alt="";img.referrerPolicy="no-referrer";img.src=u.photoURL;img.onerror=()=>{av.textContent=nm[0]};av.append(img)}else av.textContent=nm[0];
  const t=node("div","nm",nm);t.append(node("small",null,owner?"Syncing across your devices":"This app syncs only for its owner"));
  who.append(av,t);
  const so=node("button","btn sm","Sign out");so.type="button";so.addEventListener("click",()=>store.signOut());
  a.append(who,so);
};

// ---------- video sheet with the in-app player ----------
const EXT_SVG='<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M9.5 2.5h4v4M13.3 2.7 7.5 8.5M12 9.5v3.5H3V4h3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const X_SVG='<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const muteParam=params.get("mute")==="1";
let vmBack=null,posTimer=0,lastPosSave=0;
const vmStep=(k,dir)=>step(all,k,dir,document.body.dataset.f,isDone);
const ytWatch=it=>it.yt?"https://www.youtube.com/watch?v="+it.yt:it.u;

const vmBuild=()=>{
  const d=node("div","vm");d.id="vm";d.hidden=true;
  d.innerHTML=`<div class="vmbox" role="dialog" aria-modal="true" aria-labelledby="vm-t"><div class="vmhead"><span class="vmpos" id="vm-pos"></span><button type="button" class="vmx" id="vm-x" aria-label="Close">${X_SVG}</button></div>
<div class="vmbody" id="vm-body"><h2 id="vm-t" tabindex="-1"></h2><p class="vmmeta" id="vm-m"></p>
<div class="vmplayer" id="vm-pw"><div id="vm-player"></div><div class="vmmsg" id="vm-msg" hidden></div></div>
<div class="vmresume" id="vm-resume" hidden><span id="vm-rtext"></span><button type="button" class="linkbtn" id="vm-restart">Start over</button></div>
<div class="vmact" id="vm-act"></div>
<div class="vmopts"><label><input type="checkbox" id="vm-autom">Tick as watched when it ends</label><label><input type="checkbox" id="vm-mute">Start videos muted</label></div>
<p class="vmkeys"><kbd>←</kbd> <kbd>→</kbd> previous / next video · <kbd>Esc</kbd> close · fullscreen and speed are in the player</p>
<section class="vmsec"><h3><label for="vm-note">Your note</label></h3><textarea class="vmnote" id="vm-note" placeholder="Note…"></textarea></section>
<section class="vmsec"><h3>Notes docs</h3><div class="vmdocs" id="vm-docs"></div></section>
<section class="vmsec"><h3>In the syllabus <span>· EMC 5103 Probability and Statistics</span></h3><ul class="vmu" id="vm-u"></ul><p class="vmoff" id="vm-off"></p><p class="vmfine">Units and readings come from your syllabus tree, matched to this video by its title. P0 is core, P3 is for the last few marks. End-semester exam about 8 May 2027 (estimate).</p></section></div>
<div class="vmfoot"><button type="button" class="vmnav" id="vm-prev"><small>Previous</small><span></span></button><button type="button" class="vmnav nx" id="vm-next"><small>Next</small><span></span></button></div></div>`;
  document.body.append(d);
  d.addEventListener("click",e=>{if(e.target===d)vmClose()});
  $("vm-x").addEventListener("click",vmClose);
  $("vm-prev").addEventListener("click",()=>{const o=vmStep(vmKey,-1);if(o)vmShow(o.k)});
  $("vm-next").addEventListener("click",()=>{const o=vmStep(vmKey,1);if(o)vmShow(o.k)});
  $("vm-note").dataset.k="";
  $("vm-autom").checked=prefs.autoMark;$("vm-autom").addEventListener("change",e=>{prefs.autoMark=e.target.checked;savePrefs()});
  $("vm-mute").checked=prefs.muted||muteParam;$("vm-mute").addEventListener("change",e=>{prefs.muted=e.target.checked;savePrefs();P.mute(prefs.muted)});
  $("vm-restart").addEventListener("click",()=>{P.seek(0);P.play();$("vm-resume").hidden=true});
  document.addEventListener("keydown",e=>{
    if(!vmKey||d.hidden||e.defaultPrevented)return;
    if(e.key==="Escape"){e.preventDefault();vmClose();return}
    const typing=/^(TEXTAREA|INPUT|SELECT)$/.test(e.target.tagName);
    if(!typing&&(e.key==="ArrowLeft"||e.key==="ArrowRight")){const o=vmStep(vmKey,e.key==="ArrowLeft"?-1:1);if(o){e.preventDefault();vmShow(o.k)}return}
    if(e.key==="Tab"){const f=[...d.querySelectorAll('a[href],button:not(:disabled),textarea,input,iframe,[tabindex="0"]')].filter(x=>x.offsetParent!==null);if(!f.length)return;
      const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}
  });
  return d;
};
// Save where the video is, every 15 s while playing and whenever it pauses, ends or the sheet changes video
const savePos=(force)=>{
  const k=vmKey;if(!k||!P.isReady())return;
  const pos=Math.floor(P.time()),dur=Math.floor(P.duration());
  if(!dur)return;
  const s=state[k]||{};
  if(!force&&Math.abs((s.pos||0)-pos)<5)return;
  state[k]={...s,pos,dur};
  const now=Date.now();
  if(force||now-lastPosSave>15000){lastPosSave=now;save(k)}else persist();
};
const onState=st=>{
  clearInterval(posTimer);
  if(st===P.STATES.PLAYING){posTimer=setInterval(()=>savePos(false),5000);$("vm-resume").hidden=true}
  else if(st===P.STATES.PAUSED)savePos(true);
  else if(st===P.STATES.ENDED){
    const k=vmKey;if(!k)return;
    state[k]={...(state[k]||{}),pos:0,dur:Math.floor(P.duration())||state[k]?.dur||0};
    if(prefs.autoMark&&!isDone(k)){state[k].d=true;apply(k)}
    save(k);
  }
};
const vmSync=()=>{
  const k=vmKey,it=byKey[k];if(!k||!it||!$("vm"))return;
  const w=isDone(k),wb=$("vm-w");
  if(wb){wb.setAttribute("aria-pressed",String(w));wb.textContent=w?"✓ Watched":"Mark watched"}
  const nt=$("vm-note");if(document.activeElement!==nt)nt.value=state[k]?.c||"";
  for(const [id,dir] of [["vm-prev",-1],["vm-next",1]]){const o=vmStep(k,dir),b=$(id);b.disabled=!o;b.querySelector("span").textContent=o?`#${o.n} · ${o.t}`:(dir<0?"Start of the list":"End of the list")}
  const box=$("vm-docs");box.textContent="";
  const f=links&&links.folders&&links.folders[it.g];
  const vs=owner?(ndocs[k]||[]):[];
  if(vs.length){
    const a=node("a","btn sm on");a.href=vs[0].url;a.target="_blank";a.rel="noopener";a.innerHTML=DOC_SVG;a.append(`Open notes (v${vs[0].v})`);box.append(a);
    for(const o of vs.slice(1)){const c=node("a","btn sm");c.href=o.url;c.target="_blank";c.rel="noopener";c.append(`v${o.v}`+(o.t?` · ${fmtWhen(o.t)}`:""));c.setAttribute("aria-label",`Open notes, version ${o.v}`);box.append(c)}
  }
  if(f&&/^[\w-]+$/.test(f)){const a=node("a","btn sm");a.href="https://drive.google.com/drive/folders/"+f;a.target="_blank";a.rel="noopener";a.innerHTML=EXT_SVG;a.append("Open this group's notes in Drive");box.append(a)}
  const ps=owner?nstate.v[k]:null,blocked=ps&&ps.s==="blocked";
  if(links&&!blocked&&typeof links.artifact==="string"&&links.artifact.startsWith("https://claude.ai/")){const a=node("a","btn sm");a.href=links.artifact;a.target="_blank";a.rel="noopener";a.innerHTML=EXT_SVG;a.append("Make notes in the Claude watch list");box.append(a)}
  if(!box.children.length)box.append(node("span","none",owner?"No notes links saved yet.":"Sign in with the owner's account to open the notes."));
  if(blocked)box.append(node("p","vmwarn",`Gemini can't use this video${ps.n?": "+ps.n:""}. Notes can't be made for it.`));
  else if((ps&&ps.s==="paused"&&!vs.length)||(owner&&nstate.g&&nstate.g.s==="nocredit")){
    const p=node("p","vmwarn",ps&&ps.s==="paused"&&!vs.length?"Notes for this video are paused because Gemini's prepaid credits ran out. Nothing was spent. Add credits in ":"Gemini's prepaid credits are used up, so new notes are paused. Add credits in ");
    const a=node("a",null,"AI Studio billing");a.href=BILLING_URL;a.target="_blank";a.rel="noopener";p.append(a,", then make notes in the Claude watch list.");box.append(p)}
  box.append(node("p","vmfine","Notes are made by your Claude watch list, which confirms the cost first. This app never spends money. The docs are private in your Google Drive: only your Google account can open or edit them."));
};
const vmShow=k=>{
  const it=byKey[k];if(!it)return;
  if(vmKey&&vmKey!==k)savePos(true);
  vmKey=k;
  const p=partOf[it.g],src=it.src==="np"?"NPTEL · Prof. Somesh Kumar":"Probability Bites · Rich Radke";
  $("vm-pos").textContent=`Video ${it.n} of ${all.length} · ${p.h}`;
  $("vm-t").textContent=it.t;
  const m=$("vm-m");m.textContent="";m.append(src+(it.len?" · "+it.len:"")+(it.o?" · optional":"")+" · planned for ");m.append(node("b",null,p.d));
  const act=$("vm-act");act.textContent="";
  if(it.src==="np"){const a=node("a","btn sm");a.href=it.u;a.target="_blank";a.rel="noopener";a.innerHTML=EXT_SVG;a.append("Open on NPTEL");act.append(a)}
  if(it.yt){const a=node("a","btn sm");a.href=ytWatch(it);a.target="_blank";a.rel="noopener";a.innerHTML=EXT_SVG;a.append("Open on YouTube");act.append(a)}
  const w=node("button","btn sm vmw");w.type="button";w.id="vm-w";w.addEventListener("click",()=>setWatched(vmKey,!isDone(vmKey)));act.append(w);
  $("vm-note").dataset.k=k;
  const ul=$("vm-u");ul.textContent="";
  for(const id of VSYL[k]||[]){const u=SYL[id];if(!u)continue;const li=node("li"),h=node("div");
    h.append(node("span","prio"+(u[1]===0?" p0":""),"P"+u[1]),node("b",null,u[0]));li.append(h,node("p",null,u[3]),node("div","rd","Read: "+u[2]));ul.append(li)}
  if(!ul.children.length)ul.append(node("li",null,"No unit matched for this video."));
  $("vm-off").textContent="Official outline for this group: "+(GOFF[p.id]||"");
  $("vm-body").scrollTop=0;
  // player
  const s=state[k]||{},start=resumeAt(s.pos,s.dur),msg=$("vm-msg");
  $("vm-resume").hidden=!start;if(start)$("vm-rtext").textContent=`Resuming at ${fmtClock(start)} of ${fmtClock(s.dur)}.`;
  msg.hidden=true;
  if(!it.yt){msg.hidden=false;msg.innerHTML="";msg.append(node("span",null,"This lecture has no YouTube copy."));const a=node("a",null,"Open it on NPTEL");a.href=it.u;a.target="_blank";a.rel="noopener";msg.append(a)}
  else P.show({el:"vm-player",videoId:it.yt,start,muted:prefs.muted||muteParam,onState,
    onError:c=>{msg.hidden=false;msg.innerHTML="";msg.append(node("span",null,P.errorText(c)));const a=node("a",null,"Watch it on YouTube");a.href=ytWatch(byKey[vmKey]);a.target="_blank";a.rel="noopener";msg.append(a)}})
    .catch(e=>{msg.hidden=false;msg.textContent=e.message});
  vmSync();
};
const vmOpen=k=>{
  const d=$("vm")||vmBuild();
  if(d.hidden)vmBack=document.activeElement;
  vmShow(k);d.hidden=false;document.body.style.overflow="hidden";
  $("vm-t").focus();
};
const vmClose=()=>{
  const d=$("vm");if(!d||d.hidden)return;
  savePos(true);P.pause();clearInterval(posTimer);
  const k=vmKey;d.hidden=true;vmKey=null;document.body.style.overflow="";
  if(k&&timers[k]){clearTimeout(timers[k]);timers[k]=0;save(k)}
  const r=k&&$("r-"+k),t=r&&r.querySelector(".t");
  if(vmBack&&document.contains(vmBack)&&vmBack!==document.body)vmBack.focus();else if(t)t.focus();
  vmBack=null;
};
document.addEventListener("click",e=>{
  const a=e.target.closest?.("[data-open], #nextLink");if(!a)return;
  const k=a.dataset.open||a.dataset.k;if(k&&byKey[k])vmOpen(k);
});
addEventListener("pagehide",()=>savePos(true));
document.addEventListener("visibilitychange",()=>{if(document.hidden)savePos(true)});

// ---------- import from the Claude watch list (run in the console: wl.import({...})) ----------
window.wl={
  import(obj){const changed=importRecords(state,obj,keys);for(const k of changed){apply(k);save(k)}progress();return `${changed.length} videos imported`},
  export(){return JSON.parse(JSON.stringify(state))},
  async setLinks(l){if(!store||!owner)throw new Error("Sign in with the owner's account first");links=await store.setLinks(l);if(vmKey)vmSync();const pa=$("planArtifact");if(pa&&links.artifact)pa.href=links.artifact;return links}
};

// ---------- start ----------
for(const it of all)apply(it.k);
progress();status("local");renderAcct(null);
(async()=>{
  try{store=await import("./store.js")}catch(e){console.warn("sync unavailable",e);store=null;renderAcct(null);return}
  let first=true;
  store.initStore({
    onUser:(u,isOwner)=>{owner=!!(u&&isOwner);renderAcct(u);if(!u){links=null;status("local")}else if(!owner)status("guest");if(!owner){ndocs={};nstate={v:{},g:null};vOpen.clear()}for(const it of all)renderDoc(it.k);if(vmKey)vmSync()},
    onDocs:d=>{ndocs=d&&typeof d.j==="string"?parseDocs(d.j,keys):{};nstate=d&&typeof d.s==="string"?parseStates(d.s,keys):{v:{},g:null};for(const it of all)renderDoc(it.k);if(vmKey)vmSync()},
    onLinks:l=>{links=l;const pa=$("planArtifact");if(pa&&l&&typeof l.artifact==="string"&&l.artifact.startsWith("https://claude.ai/"))pa.href=l.artifact;if(vmKey)vmSync()},
    onStatus:s=>status(s),
    onVideos:(changes,fromCache,pending)=>{
      for(const {k,v} of changes){
        if(!keys.has(k)||busy[k]||timers[k])continue;
        const r=mergeRemote(state[k],v,dirty.has(k));
        if(r.state!==state[k]){state[k]=r.state;dirty.delete(k)}
        if(r.changed)apply(k);
      }
      persist();progress();
      if(!fromCache&&first){first=false;for(const k of [...dirty])push(k)}
      if(!anyBusy())status(!navigator.onLine?"offline":fromCache?"connecting":pending?"saving":"synced");
    }
  });
})();
