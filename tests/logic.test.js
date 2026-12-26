// Unit tests for the pure logic. Run with: npm test  (Node 18+, no dependencies)
import test from "node:test";
import assert from "node:assert/strict";
import {buildCatalog,toSec,fmtClock,timeOf,pct,pct1,step,resumeAt,mergeRemote,toRecord,importRecords,parseDocs,parseStates} from "../js/logic.js";
import {SYL,VSYL,GOFF} from "../js/data.js";

const {parts,all,byKey}=buildCatalog();

test("catalog: 109 videos in 7 groups, numbered 1..109 in order",()=>{
  assert.equal(parts.length,7);
  assert.equal(all.length,109);
  assert.deepEqual(all.map(i=>i.n),Array.from({length:109},(_,i)=>i+1));
  assert.equal(new Set(all.map(i=>i.k)).size,109,"keys are unique");
});

test("catalog: every video can play in the app (has a YouTube id) and has a length",()=>{
  for(const it of all){
    assert.match(it.yt||"",/^[\w-]{11}$/,`${it.k} YouTube id`);
    assert.ok(it.sec>0,`${it.k} length`);
  }
});

test("syllabus: every video maps to known units, every group has an official outline",()=>{
  for(const it of all){
    assert.ok(Array.isArray(VSYL[it.k])&&VSYL[it.k].length,`${it.k} has units`);
    for(const id of VSYL[it.k])assert.ok(SYL[id],`${it.k} unit ${id} exists`);
  }
  for(const p of parts)assert.ok(GOFF[p.id],`${p.id} outline`);
});

test("time helpers",()=>{
  assert.equal(toSec("13:58"),838);
  assert.equal(fmtClock(0),"0:00");
  assert.equal(fmtClock(65),"1:05");
  assert.equal(fmtClock(3725),"1:02:05");
});

test("progress is weighted by watching time",()=>{
  const items=[{k:"a",sec:100},{k:"b",sec:300}];
  const [w,t]=timeOf(items,k=>k==="b");
  assert.deepEqual([w,t],[300,400]);
  assert.equal(pct(w,t),75);
  assert.equal(pct1(1,1000),"0.1");
  assert.equal(pct1(0,10),"0");
  assert.equal(pct(10,10),100);
});

test("next / previous follow the filter",()=>{
  const done=new Set(["pb1","pb2"]);const d=k=>done.has(k);
  assert.equal(step(all,"pb0",1,"all",d).k,"pb1");
  assert.equal(step(all,"pb0",1,"todo",d).k,"pb3");
  assert.equal(step(all,"pb3",-1,"done",d).k,"pb2");
  assert.equal(step(all,all[0].k,-1,"all",d),null);
  assert.equal(step(all,all[108].k,1,"all",d),null);
});

test("resume only part-way through a video",()=>{
  assert.equal(resumeAt(0,600),0);
  assert.equal(resumeAt(10,600),0);
  assert.equal(resumeAt(250.7,600),250);
  assert.equal(resumeAt(590,600),0,"near the end starts over");
});

test("merge: newer unsaved local change wins, otherwise remote wins",()=>{
  const local={d:true,c:"mine",u:200};
  assert.equal(mergeRemote(local,{d:false,c:"",u:100},true).state,local);
  const r=mergeRemote(local,{d:false,c:"theirs",u:300},true);
  assert.equal(r.state.c,"theirs");assert.equal(r.changed,true);
  assert.equal(mergeRemote(undefined,{d:true,u:1},false).state.d,true);
});

test("records are cleaned to the shape the security rules accept",()=>{
  const r=toRecord({d:1,c:"x".repeat(6000),u:12.7,pos:-3,dur:"600"});
  assert.deepEqual(Object.keys(r).sort(),["c","d","dur","pos","u"]);
  assert.equal(r.d,true);assert.equal(r.c.length,5000);assert.equal(r.u,12);assert.equal(r.pos,0);assert.equal(r.dur,600);
});

test("import keeps the newer side and ignores unknown keys",()=>{
  const state={pb1:{d:false,c:"",u:500}};
  const changed=importRecords(state,{pb0:{d:true,c:"hi",u:100},pb1:{d:true,u:400},zz9:{d:true,u:1}},new Set(all.map(i=>i.k)));
  assert.deepEqual(changed,["pb0"]);
  assert.equal(state.pb0.c,"hi");assert.equal(state.pb1.d,false);assert.ok(!state.zz9);
});

test("notes docs list: only known keys and well-formed ids, newest first",()=>{
  const keys=new Set(all.map(i=>i.k));
  const id="1xppj__fjQXJo8pz8YdGwFV4Os5CrMDJ9Q4qrg-qTtJw";
  const j=JSON.stringify({pb13:[[1,id.replace("1x","1y"),5],[2,id,9],[3,"bad id",1],["x",id,1]],evil:[[1,id,1]],pb0:"nope",pb1:[]});
  const d=parseDocs(j,keys);
  assert.deepEqual(Object.keys(d),["pb13"]);
  assert.deepEqual(d.pb13.map(o=>o.v),[2,1]);
  assert.equal(parseDocs(JSON.stringify({pb0:[[1,id,1],[1,id,1]]}),keys).pb0.length,1,"a doc listed twice shows once");
  assert.equal(d.pb13[0].url,"https://docs.google.com/document/d/"+id+"/edit");
  assert.deepEqual(parseDocs("not json",keys),{});
  assert.deepEqual(parseDocs(null,keys),{});
  assert.deepEqual(parseDocs("[1,2]",keys),{});
});

test("processing states: only paused/blocked videos and ok/nocredit credits pass",()=>{
  const keys=new Set(all.map(i=>i.k));
  const st=parseStates(JSON.stringify({v:{pb46:{s:"paused",n:"credits",at:"2026"},pb3:{s:"blocked",n:"private"},pb5:{s:"weird"},evil:{s:"paused"}},g:{s:"nocredit",at:"x"}}),keys);
  assert.deepEqual(Object.keys(st.v).sort(),["pb3","pb46"]);
  assert.equal(st.g.s,"nocredit");
  assert.deepEqual(parseStates("bad",keys),{v:{},g:null});
  assert.equal(parseStates(JSON.stringify({v:{},g:{s:"hacked"}}),keys).g,null);
});
