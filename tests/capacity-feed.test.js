import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {buildCapacityFeed} from "../scripts/build-capacity-feed.mjs";
import {parseStorageEstimates,parseStorageSnapshot,createSizeRefresh,loadBaseline,measure} from "../capacity-core.js";
const table=JSON.parse(fs.readFileSync(new URL("../data/storage-estimates.json",import.meta.url)));
const bytes=fs.readFileSync(new URL("../map-sizes-20261222.json",import.meta.url));
const {snapshot,legacy}=buildCapacityFeed(table);
const original=parseStorageEstimates(table);
test("compact deployed snapshot preserves every previously verified estimate and legacy clients see only compatible kinds",()=>{
 assert.deepEqual(parseStorageSnapshot(snapshot),original);
 assert.equal(snapshot.count,table.rows.length);
 assert(JSON.stringify(snapshot).length<JSON.stringify(table).length/2);
 assert(legacy.rows.every(r=>["flat_bag_30mm","same_model_color"].includes(r.kind)));
 assert(legacy.rows.length>0);
 // Future source method names can be added without invalidating the stable wire schema.
 const next=structuredClone(snapshot);next.rows[0][3]="future_method";assert.equal(parseStorageSnapshot(next).size,snapshot.count);
 for(const change of [x=>x.rows[0][0]="123",x=>x.rows[0][1]=-1,x=>x.rows[0][2]="",x=>x.rows.push(x.rows[0]),x=>x.count--]){
  const bad=structuredClone(snapshot);change(bad);assert.throws(()=>parseStorageSnapshot(bad));
 }
});
test("network and validation failure retain public sizes even after full reload",async()=>{
 let time=Date.now(),fail=false;const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
 const request=async(url,opts)=>{
  assert.equal(opts.credentials,"omit");
  if(url==="./map-sizes-20261222.json")return new Response(bytes);
  if(url==="./data/storage-estimates-v2.json")return fail?new Response("bad"):Response.json(snapshot);
  return new Response("unavailable",{status:503});
 };
 const first=await createSizeRefresh(request,()=>time,60000,storage)();
 assert.equal(first.estimatesLatest,true);
 fail=true;time+=60000;
 const reload=await createSizeRefresh(request,()=>time,60000,storage)();
 assert.equal(reload.estimatesLatest,false);
 assert.deepEqual(reload.index,first.index);
 for(const pos of ["1106010031122","1106010032198","1106010032266","1106080062187"])assert.equal(reload.index.get(pos).liters,first.index.get(pos).liters);
 assert.equal(measure("01",[{pos:"1106010031122",quantity:1}],reload.index).known,1);
 assert.equal(saved.size,1);
 assert([...saved.keys()].every(k=>k.startsWith("tanashita-public-capacity-v2:")));
});
test("fresh client can use precached release data on public network failure",async()=>{
 const before={caches:globalThis.caches,location:globalThis.location};
 try{
  globalThis.location={href:"https://test.invalid/tanashita-stock/"};
  globalThis.caches={match:async u=>String(u).endsWith("map-sizes-20261222.json")?new Response(bytes):String(u).endsWith("storage-estimates-v2.json")?Response.json(snapshot):undefined};
  const data=await createSizeRefresh(async()=>{throw Error("offline")},Date.now,60000,null)();
  assert.equal(data.estimatesLatest,false);assert.equal(data.index.get("1106010031122").liters,3.96);
  assert.equal(data.index.get("1106010032266").liters,3.42);
 }finally{for(const [k,v] of Object.entries(before)){if(v===undefined)delete globalThis[k];else globalThis[k]=v}}
});
