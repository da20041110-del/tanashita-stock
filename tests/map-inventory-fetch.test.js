import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../stock-ui.js",import.meta.url),"utf8");
const block=src.slice(src.indexOf(" let mapActive="),src.indexOf(" let liveRevision="));
const importCall='await import("./capacity-ui.js?v=capacity-release")';
assert.ok(block.includes(importCall));
const script=block.replace(importCall,"await loadCapacityUi()")+"\nmapActive=true;";

function fixture({count=201,metadata={fromCache:false,hasPendingWrites:false},invalid=false,networkError=false,delay=false}={}){
 const rows=Array.from({length:count},(_,i)=>({shelfNo:String(i%79+1).padStart(2,"0"),pos:String(i+1).padStart(13,"0"),quantity:1}));
 if(invalid&&rows.length)rows[0].shelfNo="99";
 const render=[],queries=[],handlers={},buttons=Array.from({length:79},(_,i)=>({
  textContent:String(i+1).padStart(2,"0"),dataset:{},style:{removeProperty(){}},setAttribute(){},removeAttribute(){}
 }));
 let time=0,active=true,release;
 const els={loadMapCapacity:{disabled:false,addEventListener(_,f){handlers.click=f}},
  mapAsOf:{textContent:""},mapRetry:{textContent:""},capacityMap:{textContent:""},mapReading:{replaceChildren(){}},
  map:{classList:{contains:()=>active},querySelector:()=>null}
 };
 const sdk={async getDocsFromServer(q){
  queries.push(q);if(delay)await new Promise(r=>release=r);
  if(networkError)throw Error("unavailable");
  return {metadata,docs:rows.map(x=>({data:()=>x}))};
 }};
 const ctx=vm.createContext({$:id=>els[id],sdk,db:{},signedIn:true,Date,
  query:(...parts)=>parts,collection:(_db,name)=>name,where:(...parts)=>parts,
  performance:{now:()=>time},document:{querySelectorAll:()=>buttons},
  loadCapacityUi:async()=>({renderMap:async(items,current)=>{assert.ok(current());render.push(items)}})
 });
 vm.runInContext(script,ctx);
 return {rows,render,queries,els,buttons,click:()=>handlers.click(),advance:ms=>{time+=ms;},
  leave:()=>{active=false;vm.runInContext("mapActive=false;clearMap('')",ctx);},release:()=>release()};
}
test("MAP reads one complete confirmed active-stock snapshot for 0, 201 and 3,174 rows",async()=>{
 for(const count of [0,201,3174]){
  const f=fixture({count});await f.click();
  assert.equal(f.queries.length,1);
  assert.deepEqual(f.queries[0],["stock",["quantity",">",0]]);
  assert.equal(f.render.length,1);
  assert.equal(f.render[0].length,count);
  assert.equal(f.render[0].at(-1)?.shelfNo,f.rows.at(-1)?.shelfNo);
  assert.match(f.els.mapAsOf.textContent,new RegExp(count+"件"));
  assert.equal(f.els.loadMapCapacity.disabled,false);
  await f.click();assert.equal(f.queries.length,1);
  assert.match(f.els.mapRetry.textContent,/60秒/);
  f.advance(60000);await f.click();assert.equal(f.queries.length,2);
 }
});
test("incomplete or unconfirmed snapshots remain unknown, never false empty",async()=>{
 for(const opts of [{metadata:{fromCache:true,hasPendingWrites:false}},{metadata:{fromCache:false,hasPendingWrites:true}},{invalid:true},{networkError:true}]){
  const f=fixture(opts);await f.click();assert.equal(f.render.length,0);
  assert.equal(f.els.mapAsOf.textContent,"");assert.match(f.els.capacityMap.textContent,/未計測/);
  assert.ok(f.buttons.every(x=>x.dataset.capacity==="unknown"));
  assert.equal(f.els.loadMapCapacity.disabled,false);
 }
});
test("double tap, leaving screen and stale response cannot redraw the map",async()=>{
 const f=fixture({delay:true});const first=f.click();await f.click();assert.equal(f.queries.length,1);
 f.leave();f.release();await first;assert.equal(f.render.length,0);assert.equal(f.els.mapAsOf.textContent,"");
});
