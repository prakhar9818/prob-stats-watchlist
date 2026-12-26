// Pure logic shared by the app and the unit tests: no DOM, no network.
import {PB,B,C,PBLEN,PB_EST,NPYT,GROUPS,yt,np} from "./data.js";

export const toSec=s=>{const [m,x]=String(s).split(":").map(Number);return m*60+x};
export const fmtM=t=>{const h=Math.floor(t/60),m=t%60;return h?(m?`${h}h ${m}m`:`${h}h`):`${m}m`};
export const fmtClock=s=>{s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+":"+String(m).padStart(2,"0"):m)+":"+String(x).padStart(2,"0")};

// The pool keeps the original numbering (1–67 Probability Bites, 68–83 and 84–109 NPTEL); groups pick from it.
export function buildCatalog(){
  const pool=[
    ...PB.map(([k,t,v])=>({k,t,u:yt(v),yt:v,len:PBLEN[k],sec:PBLEN[k]?toSec(PBLEN[k]):PB_EST,est:!PBLEN[k],src:"pb"})),
    ...B.map(([k,t,l,len,o])=>({k,t:"NPTEL "+t,u:np(l),yt:NPYT[k],len,o:!!o,sec:toSec(len),src:"np"})),
    ...C.map(([k,t,l,len])=>({k,t:"NPTEL "+t,u:np(l),yt:NPYT[k],len,sec:toSec(len),src:"np"}))
  ];
  const pick=(...xs)=>xs.flatMap(x=>Array.isArray(x)?Array.from({length:x[1]-x[0]+1},(_,i)=>pool[x[0]-1+i]):[pool[x-1]]);
  const parts=GROUPS.map(([h,d,s],i)=>({id:"g"+(i+1),h:`${i+1}. ${h}`,d,items:pick(...s)}));
  let n=0;for(const p of parts)for(const it of p.items){it.n=++n;it.g=p.id}
  const all=parts.flatMap(p=>p.items),byKey={};for(const it of all)byKey[it.k]=it;
  return {parts,all,byKey};
}

// Progress is weighted by each video's watching time
export const timeOf=(items,isDone)=>{let w=0,t=0;for(const i of items){t+=i.sec;if(isDone(i.k))w+=i.sec}return [w,t]};
export const pct=(w,t)=>!t?0:w>=t?100:Math.floor(100*w/t);
export const pct1=(w,t)=>!w||!t?"0":w>=t?"100":(Math.floor(1000*w/t)/10).toFixed(1);

// Next / Previous follow the list filter: all, todo (not watched) or done (watched)
export function step(all,k,dir,filter,isDone){
  const i=all.findIndex(x=>x.k===k);if(i<0)return null;
  for(let j=i+dir;j>=0&&j<all.length;j+=dir){const d=isDone(all[j].k);if(filter==="all"||(filter==="todo"&&!d)||(filter==="done"&&d))return all[j]}
  return null;
}

// Where to resume a video: only when it was left part-way (not at the very start or the very end)
export function resumeAt(pos,dur){
  if(!pos||pos<15)return 0;
  if(dur&&pos>dur-20)return 0;
  return Math.floor(pos);
}

// Merge a remote record into local state. Local unsaved changes win if they are newer.
export function mergeRemote(local,remote,localDirty){
  if(localDirty&&local&&(local.u||0)>(remote.u||0))return {state:local,changed:false};
  const next={d:!!remote.d,c:typeof remote.c==="string"?remote.c:"",u:remote.u||0,pos:+remote.pos||0,dur:+remote.dur||0};
  const changed=!local||local.d!==next.d||local.c!==next.c||(local.pos||0)!==next.pos;
  return {state:next,changed};
}

// Clean a record before it is written to the database (the security rules check the same shape)
export function toRecord(s){
  return {d:!!s.d,c:String(s.c||"").slice(0,5000),u:Math.floor(s.u||Date.now()),pos:Math.max(0,Math.floor(s.pos||0)),dur:Math.max(0,Math.floor(s.dur||0))};
}

// Import records exported from the Claude watch list: {key:{d,c,u}}. Keeps whichever side is newer.
export function importRecords(state,incoming,validKeys){
  const changed=[];
  for(const [k,v] of Object.entries(incoming||{})){
    if(!validKeys.has(k)||!v||typeof v!=="object")continue;
    const cur=state[k];
    if(cur&&(cur.u||0)>=(v.u||0))continue;
    state[k]={...(cur||{}),d:!!v.d,c:typeof v.c==="string"?v.c.slice(0,5000):"",u:v.u||Date.now()};
    changed.push(k);
  }
  return changed;
}

// The notes docs list from users/{uid}/meta/docs (field j): {key: [[version, Google Doc id, made ms], ...]}.
// Keeps only known video keys and well-formed doc ids; newest version first. Returns {key: [{v, id, t, url}]}.
export function parseDocs(j,validKeys){
  let o;try{o=JSON.parse(typeof j==="string"?j:"")}catch(e){return {}}
  if(!o||typeof o!=="object"||Array.isArray(o))return {};
  const out={};
  for(const [k,L] of Object.entries(o)){
    if(!validKeys.has(k)||!Array.isArray(L))continue;
    const vs=L.filter(x=>Array.isArray(x)&&Number.isInteger(x[0])&&x[0]>0&&typeof x[1]==="string"&&/^[\w-]{20,100}$/.test(x[1]))
      .map(x=>({v:x[0],id:x[1],t:Number.isFinite(x[2])?x[2]:0,url:"https://docs.google.com/document/d/"+x[1]+"/edit"}))
      .sort((a,b)=>b.v-a.v||b.t-a.t)
      .filter((o,i,arr)=>arr.findIndex(x=>x.id===o.id)===i);
    if(vs.length)out[k]=vs;
  }
  return out;
}

// Processing states from users/{uid}/meta/docs (field s): {v: {key: {s: "paused"|"blocked", n, at}}, g: {s: "ok"|"nocredit", at} | null}
export function parseStates(j,validKeys){
  let o;try{o=JSON.parse(typeof j==="string"?j:"")}catch(e){return {v:{},g:null}}
  const clean=(x,allowed)=>x&&typeof x==="object"&&allowed.includes(x.s)?{s:x.s,n:typeof x.n==="string"?x.n.slice(0,160):"",at:typeof x.at==="string"?x.at:""}:null;
  const v={};
  if(o&&o.v&&typeof o.v==="object")for(const [k,x] of Object.entries(o.v)){if(!validKeys.has(k))continue;const c=clean(x,["paused","blocked"]);if(c)v[k]=c}
  return {v,g:o?clean(o.g,["ok","nocredit"]):null};
}
