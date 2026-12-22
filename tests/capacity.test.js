import test from "node:test";
import assert from "node:assert/strict";
import {shelves} from "../date-shelves.js";
import {measure,parseCatalog,loadSizes,loadBaseline,parseVerifiedUpdates,mergeVerifiedSizes} from "../capacity-core.js";
const pos="0000000000017";
const row={pos,status:"calculated",freshness:"current",storageVolumeLiters:10,
 storageDimensionsMm:{widthMm:500,depthMm:100,heightMm:200},
 method:"estimated_folded_thickness",confidence:"estimated"};
const data={version:1,targetCount:1,rows:[row]};
const sizes=parseCatalog(data);
test("all shelf boundaries and liters",()=>{
 assert.equal(shelves.size,79);
 for(let i=1;i<=79;i++){
  const s=shelves.get(String(i).padStart(2,"0"));
  const expected=i<=6?91.875:i<=33?98:i<=39?91.875:i<=47?74.1:i<=55?68.25:i<=71?74.1:68.25;
  assert.equal(s.liters,expected);
  assert.equal(s.w*s.d*s.h,expected*1000);
 }
});
test("exact POS, quantity coverage, empty, unavailable, overflow",()=>{
 const check=items=>measure("01",items,sizes);
 const unknown={pos:" "+pos,quantity:1};
 assert.equal(check(null),null);
 assert.equal(check([]).percent,0);
 assert.equal(check([unknown]).used,null);
 const m=check([{pos,quantity:2},{pos,quantity:1},unknown]);
 assert.deepEqual([m.known,m.total,m.used,m.missing],[3,4,30,1]);
 assert.ok(check([{pos,quantity:10}]).percent>100);
 assert.equal(m.labels[0],"折り畳み推定");
 assert.equal(parseCatalog({...data,rows:[{...row,method:"official_folded_dimensions",confidence:"published"}]}).get(pos).label,"折り畳み（公表）");
});
test("bad catalog or unpublished",async()=>{
 for(const storageVolumeLiters of [NaN,-1,Infinity,0,1,"10",null])
  assert.throws(()=>parseCatalog({...data,rows:[{...row,storageVolumeLiters}]}));
 assert.throws(()=>parseCatalog({...data,targetCount:2,rows:[row,row]}));
 assert.throws(()=>parseCatalog({...data,version:2}));
 assert.throws(()=>parseCatalog({...data,rows:[{...row,pos:"0000000000018"}]}));
 await assert.rejects(loadSizes(async()=>({ok:false,status:404})));
});

import {summary,compactReading,renderAll} from "../capacity-ui.js";
test("tank colors and displayed percentages agree around cutoffs",()=>{
 for(const [percent,expected,text] of [[0,"low","0%"],[49.999,"low","49.9%"],[50,"middle","50%"],[79.999,"middle","79.9%"],[79.99999999999999,"high","80%"],[80,"high","80%"],[105,"high","105%"]]){
  const m={...measure("01",[{pos,quantity:1}],sizes),percent};
  const [rate,,state]=summary(m);
  assert.equal(rate.split("　")[0],text);
  assert.equal(state,expected);
  const partial=summary({...m,total:2,missing:1});
  assert.equal(partial[2],"unknown");
  assert.match(partial[0],/^計算できた商品の容量目安/);
  assert.doesNotMatch(partial[0],/%/);
  assert.match(partial[1],/未計測1点/);
 }
 const missing=summary(measure("01",[{pos,quantity:1}],null));
 assert.equal(missing[2],"unknown");
 assert.match(missing[0],/未計測/);
});

import {readFile} from "node:fs/promises";
import {reason,prepare} from "../scripts/prepare-map-sizes.mjs";
test("pinned MAP snapshot, duplicate protection and unmeasured reasons",async()=>{
 const bytes=await readFile(new URL("../map-sizes-20261220.json",import.meta.url));
 const sizes=await loadBaseline(async()=>new Response(bytes));
 assert.equal(sizes.size,693);
 assert.ok(JSON.parse(bytes).every(row=>row.length===3));
 assert.equal([...sizes.values()].filter(s=>s.label==="外寸概算").length,549);
 assert.equal([...sizes.values()].filter(s=>s.label==="梱包").length,118);
 assert.equal([...sizes.values()].filter(s=>s.label==="折り畳み（公表）").length,26);
 const unmeasured="0000000000048";
 const partial=measure("01",[{pos:unmeasured,quantity:1},{pos:sizes.keys().next().value,quantity:1}],sizes);
 assert.equal(partial.known,1);
 assert.match(partial.labels.join(" "),/収納寸法が不明/);
 await assert.rejects(loadSizes(async()=>new Response(bytes.subarray(0,-1))));
 assert.throws(()=>prepare(bytes));
});
test("do not infer storage space from thin, soft or estimated products",()=>{
 const example={...row,title:"マグ",confidence:"approximate",method:"official_product_bounding_box"};
 assert.equal(reason(example),null);
 assert.equal(reason({...example,title:"マグカバー"}),"shape");
 assert.equal(reason({...example,material:"ポリエステル"}),"shape");
 assert.equal(reason({...example,storageDimensionsMm:{widthMm:200,depthMm:200,heightMm:8}}),"shape");
 assert.equal(reason(row),"estimate");
 assert.equal(reason({...example,title:"クッション",confidence:"published",method:"official_package_dimensions"}),null);
});

test("independent live size feed, exact direct POS, valid dimensions and conservative override",()=>{
 const checkedAt="2026-12-22T00:00:00Z",lastVerifiedSizeAt="2026-12-22T01:00:00Z";
 const p={...row,title:"マグ",sourceUrl:"https://francfranc.com/products/"+pos,
 sourceType:"live_page_verified_pos",checkedAt,method:"official_product_bounding_box",confidence:"approximate"};
 const wrap=rows=>({version:1,lastVerifiedSizeAt,rows});
 const live=parseVerifiedUpdates(wrap([p]),Date.parse(lastVerifiedSizeAt));
 assert.equal(live.size,1);
 const old=new Map([[pos,{liters:11,label:"外寸概算",method:"official_product_bounding_box"}]]);
 assert.equal(mergeVerifiedSizes(old,live).get(pos).liters,11);
 const stronger=parseVerifiedUpdates(wrap([{...p,method:"official_package_dimensions",confidence:"published"}]),Date.parse(lastVerifiedSizeAt));
 assert.equal(mergeVerifiedSizes(old,stronger).get(pos).liters,10);
 for(const invalid of [{...p,sourceUrl:"https://francfranc.com/products/other"},{...p,storageVolumeLiters:11},{...p,checkedAt:"2030-01-01T00:00:00Z"},{...p,pos:"0000000000018"}])assert.throws(()=>parseVerifiedUpdates(wrap([invalid]),Date.parse(lastVerifiedSizeAt)));
 assert.throws(()=>parseVerifiedUpdates(wrap([p,p]),Date.parse(lastVerifiedSizeAt)));
 assert.equal(parseVerifiedUpdates(wrap([{...p,title:"マグカバー"}]),Date.parse(lastVerifiedSizeAt)).size,0);
});
test("missing or invalid optional feed preserves pinned baseline and requests no credentials",async()=>{
 const bytes=await readFile(new URL("../map-sizes-20261220.json",import.meta.url));
 let calls=[];
 const index=await loadSizes(async(url,options)=>{
  calls.push(url);assert.equal(options.credentials,"omit");assert.equal(options.referrerPolicy,"no-referrer");
  if(url.startsWith("/francfranc-product-finder/"))return new Response("bad");
  return new Response(bytes);
 });
 assert.equal(index.size,693);assert.equal(calls.length,2);
 assert.ok(calls.every(url=>!url.includes("?")&&!url.includes(pos)));
 await assert.rejects(loadSizes(async()=>({ok:false})));
});
test("overview card reading uses same thresholds and never labels partial stock as empty",()=>{
 for(const [pct,state] of [[0,"low"],[50,"middle"],[80,"high"]]){
  const m={...measure("01",[{pos,quantity:1}],sizes),percent:pct};
  assert.equal(compactReading(m).state,state);
  assert.match(compactReading(m).text,new RegExp(pct+"%"));
 }
 const m=measure("01",[{pos,quantity:1},{pos:"0000000000048",quantity:2}],sizes);
 assert.equal(compactReading(m).state,"unknown");
 assert.equal(compactReading(m).text,"未計測（一部）");
 assert.equal(compactReading(measure("01",[{pos,quantity:1}],null)).text,"未計測");
});
