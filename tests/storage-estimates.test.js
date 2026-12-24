import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {flatBagDimensions,parseStorageEstimates,mergeStorageEstimates,parseVerifiedUpdates,loadBaseline,createSizeRefresh,measure} from "../capacity-core.js";
import {compactReading} from "../capacity-ui.js";
const table=JSON.parse(fs.readFileSync(new URL("../data/storage-estimates.json",import.meta.url)));
const sizes=parseStorageEstimates(table);
const bag="1106010030545", dish="1101090081494";
const source={pos:bag,title:"ロゴトート 2 S",sourceUrl:"https://francfranc.com/products/"+bag,
 sourceType:"live_page_verified_pos",checkedAt:"2026-12-19T21:43:40.418Z",material:"コットン",
 sizeText:"W370×D3×H410mm",productDims:{widthMm:370,heightMm:410,depthMm:3},
 method:"estimated_folded_thickness",confidence:"estimated"};
test("explicit official width and height with approved 3cm storage estimate; no shape guessing",()=>{
 assert.deepEqual(flatBagDimensions(source),{widthMm:370,heightMm:410,sourceDepthMm:3,depthMm:30});
 assert.deepEqual(flatBagDimensions({...source,productDims:null,sizeText:"W420×H470mm(持ち手含まず)"}),{widthMm:420,heightMm:470,sourceDepthMm:null,depthMm:30});
 for(const r of [{...source,title:"ロゴトート ファー S"},{...source,title:"トートバッグセット"},{...source,material:"硬質合成皮革"},{...source,productDims:{widthMm:120,heightMm:410,depthMm:330}},{...source,productDims:null,sizeText:"W370mm"},{...source,packageDims:{widthMm:10,heightMm:20,depthMm:30}}])assert.equal(flatBagDimensions(r),null);
 const update=parseVerifiedUpdates({version:1,lastVerifiedSizeAt:source.checkedAt,rows:[source]});
 assert.equal(update.get(bag).liters,4.551);
 assert.match(update.get(bag).label,/厚3cm/);
});
test("reviewed bag and same-model color reference estimates are distinct, prior verified data wins",()=>{
 assert.equal(sizes.get(bag).liters,4.551);assert.match(sizes.get(bag).label,/3cm/);
 assert.equal(sizes.get(dish).liters,.36);assert.match(sizes.get(dish).label,/同型・色違い/);
 const official={liters:2,label:"梱包",method:"official_package_dimensions"};
 assert.equal(mergeStorageEstimates(new Map([[bag,official]]),sizes).get(bag),official);
 for(const pos of ["1101090081562","1101090081296","1101090081234","1101090081326","1101090081340"])assert.ok(sizes.has(pos));
 assert.ok(sizes.has("1106010032181"));assert.ok(!sizes.has("1106010031122"));
 for(const change of [r=>r.rows[0].pos="123",r=>r.rows[0].sourceUrl="https://example.com/products/123",r=>r.rows[0].depthMm=0,r=>r.rows.push(r.rows[0]),r=>{r.rows.find(x=>x.kind==="flat_bag_30mm").depthMm=31},r=>{r.rows.find(x=>x.kind==="same_model_color").sourcePos=r.rows.find(x=>x.kind==="same_model_color").pos}]){const data=structuredClone(table);change(data);assert.throws(()=>parseStorageEstimates(data))}
});
test("capacity uses estimates without treating unknown products as empty, and retains data on failure",async()=>{
 const bytes=fs.readFileSync(new URL("../map-sizes-20261222.json",import.meta.url));
 const baseline=await loadBaseline(async()=>new Response(bytes));
 const merged=mergeStorageEstimates(baseline,sizes);
 const m=measure("39",[{pos:bag,quantity:2},{pos:dish,quantity:1}],merged);
 assert.equal(m.known,3);assert.ok(Math.abs(m.used-(4.551*2+.36))<1e-9);
 const partial=measure("39",[{pos:bag,quantity:1},{pos:"1106010031122",quantity:1}],merged);
 assert.equal(partial.known,1);assert.equal(compactReading(partial).state,"unknown");
 let broken=false,now=Date.now();
 const refresh=createSizeRefresh(async(url,opts)=>{
  assert.equal(opts.cache,"no-store");assert.equal(opts.credentials,"omit");
  if(url==="./map-sizes-20261222.json")return new Response(bytes);
  if(url==="./data/storage-estimates.json")return broken?new Response("",{status:503}):Response.json(table);
  return new Response("",{status:503});
 },()=>now);
 const a=await refresh();assert.equal(a.estimatesLatest,true);assert.equal(a.index.get(bag).liters,4.551);
 broken=true;now+=61000;const b=await refresh();assert.equal(b.estimatesLatest,false);assert.equal(b.index.get(bag).liters,4.551);
});
