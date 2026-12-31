// Offline projection of already acquired official POS/name/size evidence.
// Usage: node scripts/prepare-storage-estimates.mjs SIZE_JSON INCREMENT_JSON CATALOG_JSON
import fs from "node:fs";
import assert from "node:assert/strict";
import {flatBagDimensions,shapeExteriorDimensions,reviewedExteriorDimensions,parseStorageEstimates,reason} from "../capacity-core.js";
const json=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const [historical,increment,catalog]=process.argv.slice(2).map(json);
const products=new Map(catalog.products.map(p=>[p.itemCode,p]));
assert.equal(products.size,catalog.products.length);
const exactPos=p=>typeof p==="string"&&/^\d{13}$/.test(p)&&[...p].reduce((a,n,i)=>a+Number(n)*(i%2?3:1),0)%10===0;
const origin="https://francfranc.com/products/";
const verified=p=>p?.verifiedCode===true&&p.itemCodeSource==="visible_label"&&p.detectedItemCode===p.itemCode&&
  exactPos(p.itemCode)&&p.visibleCodeCandidates?.length===1&&p.visibleCodeCandidates[0]===p.itemCode&&p.imageStatus==="matched_visible_code";
const observed=new Map();
for(const row of [...historical.rows,...increment.rows]){
 const p=products.get(row.pos);
 if(!verified(p)||row.sourceType!=="live_page_verified_pos"||row.sourceUrl!==origin+row.pos||p.url!==row.sourceUrl||
    typeof row.title!=="string"||!row.title.trim()||!Number.isFinite(Date.parse(row.checkedAt)))continue;
 const prev=observed.get(row.pos);
 if(!prev||Date.parse(prev.checkedAt)<Date.parse(row.checkedAt))observed.set(row.pos,row);
}
const baseline=new Set(json("map-sizes-20261222.json").map(r=>r[0]));
const estimates=new Map(),bagSources=new Map(),shapeSources=new Map(),reviewedSources=new Map(),dishSources=new Map();
const pack=(pos,source,kind,d)=>({pos,sourcePos:source.pos,sourceUrl:source.sourceUrl,sourceTitle:source.title,checkedAt:source.checkedAt,kind,...d});
for(const [pos,r] of observed){
 const bag=flatBagDimensions(r);
 if(bag){
  bagSources.set(pos,pack(pos,r,"flat_bag_20mm",bag));
  if(!baseline.has(pos))estimates.set(pos,bagSources.get(pos));
 }
 const shape=shapeExteriorDimensions(r);
 if(shape){
  shapeSources.set(pos,pack(pos,r,"shape_exterior_3d",shape));
  if(!baseline.has(pos)&&!estimates.has(pos))estimates.set(pos,shapeSources.get(pos));
 }
 const revised=reviewedExteriorDimensions(r);
 if(revised){
  reviewedSources.set(pos,pack(pos,r,"reviewed_exterior_3d",revised));
  if(!baseline.has(pos)&&!estimates.has(pos))estimates.set(pos,reviewedSources.get(pos));
 }
 // Color-only official same-model links may use valid rigid exterior sizes.
 if(/セット|組|点|限定.*セット/.test(r.title)||reason(r)!==null||
    !["official_product_bounding_box","official_round_bounding_box"].includes(r.method))continue;
 const d=r.storageDimensionsMm;
 if(!d||![d.widthMm,d.heightMm,d.depthMm].every(n=>Number.isFinite(n)&&n>0&&n<=1000))continue;
 dishSources.set(pos,pack(pos,r,"same_model_color",{widthMm:d.widthMm,heightMm:d.heightMm,depthMm:d.depthMm,sourceDepthMm:d.depthMm}));
}
const color=/^(?:ホワイト|ブラック|ピンク|ブルー|グリーン|パープル|イエロー|レッド|オレンジ|ベージュ|グレー|アイボリー|ブラウン|ネイビー|ライトピンク|ライトブルー|シルバー|ゴールド|クリア|ミント|ダークグレー|ダークブラウン|ダークピンク|ライトグレー|ライトグリーン|チャコールグレー|ナチュラル|オフホワイト)$/;
const norm=s=>String(s||"").normalize("NFKC").replace(/\s+/g,"");
for(const p of products.values()){
 if(!verified(p)||baseline.has(p.itemCode)||estimates.has(p.itemCode))continue;
 // The catalog stores official explicit variant links, not a name prefix match.
 const link=p.sourceProductUrl;
 let parent=typeof link==="string"&&link.startsWith(origin)?link.slice(origin.length):null;
 let linked=parent&&exactPos(parent)&&p.sourceProductTitle&&color.test(p.variantLabel||"")&&
   norm(p.sourceProductTitle)===norm(products.get(parent)?.title)&&norm(p.title)===norm(p.sourceProductTitle+p.variantLabel);
 if(!linked){
  // A verified POS on the very same page and exact catalog title is usable
  // for a flexible or shape-holding bag model; same title alone is never enough.
  parent=typeof p.url==="string"&&p.url.startsWith(origin)?p.url.slice(origin.length):null;
  linked=parent&&exactPos(parent)&&p.urlCodeMismatch===true&&p.urlItemCode===parent&&
   norm(p.title)===norm(products.get(parent)?.title)&&(bagSources.has(parent)||shapeSources.has(parent));
 }
 if(!linked||parent===p.itemCode)continue;
 const ref=bagSources.get(parent)||shapeSources.get(parent)||reviewedSources.get(parent)||dishSources.get(parent);
 if(!ref)continue;
 // An independently acquired conflicting product geometry is not replaced.
 const own=observed.get(p.itemCode);
 if(own?.productDims&&[own.productDims.widthMm,own.productDims.heightMm,own.productDims.depthMm].every(Number.isFinite))continue;
 estimates.set(p.itemCode,{...ref,pos:p.itemCode});
}
for(const row of json("data/storage-estimates.json").rows)estimates.set(row.pos,row);
// Approved reference dimensions. Only exact POS in the canonical master;
// never use the reference for another product family or an unspecified size.
const referenceTargets={S:["1106010032136","1106010030569"],M:["1106010032198","1106010031122","1106010031139","1106010031092","1106010031115","1106010032211"]};
const master=json("products.json");
for(const [size,targets] of Object.entries(referenceTargets)){
 const ref=bagSources.get(size==="S"?"1106010030545":"1106010032167");
 assert.ok(ref);
 for(const pos of targets){
  const title=master[pos]?.name?.normalize("NFKC");
  assert.ok(exactPos(pos)&&/ロゴトート/.test(title)&&new RegExp("\\b"+size+"\\s*(?:[A-Z]{1,4})$").test(title.trim()),pos);
  if(!baseline.has(pos)&&!estimates.has(pos))estimates.set(pos,{...ref,pos,kind:"reference_flat_bag_20mm"});
 }
}
const result={version:1,rows:[...estimates.values()].sort((a,b)=>a.pos.localeCompare(b.pos))};
parseStorageEstimates(result);
fs.writeFileSync("data/storage-estimates.json",'{\n  "version": 1,\n  "rows": [\n'+result.rows.map(row=>"    "+JSON.stringify(row)).join(",\n")+"\n  ]\n}\n");
console.log({flatBags:result.rows.filter(r=>r.kind==="flat_bag_20mm").length,sameModelVariants:result.rows.filter(r=>r.kind==="same_model_color").length,shapeExteriors:result.rows.filter(r=>r.kind==="shape_exterior_3d").length,reviewedExteriors:result.rows.filter(r=>r.kind==="reviewed_exterior_3d").length,referenceTotes:result.rows.filter(r=>r.kind==="reference_flat_bag_20mm").length});
