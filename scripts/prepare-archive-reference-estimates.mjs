// Offline: only original verified public product size snapshots and canonical
// public master. Do not consume store inventory or an assortment list.
// Usage: node scripts/prepare-archive-reference-estimates.mjs OLD NEW INCREMENT
import fs from "node:fs";
import assert from "node:assert/strict";
import {reason,flatBagDimensions,shapeExteriorDimensions,reviewedExteriorDimensions,explicitStorageDimensions,parseCatalog,loadBaseline,parseVerifiedUpdates,mergeVerifiedSizes,parseStorageEstimates,mergeStorageEstimates,parseMeasuredPatterns,sizeForItem,masterColorModel} from "../capacity-core.js";
const j=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const [old,latest,increment]=process.argv.slice(2).map(j);
const master=j("products.json"),oldTable=j("data/storage-estimates.json"),patterns=parseMeasuredPatterns(j("data/storage-patterns.json"));
const current=mergeStorageEstimates(mergeVerifiedSizes(await loadBaseline(async()=>new Response(fs.readFileSync("map-sizes-20261222.json"))),parseVerifiedUpdates(increment)),parseStorageEstimates(oldTable));
const exactPos=p=>typeof p==="string"&&/^\d{13}$/.test(p)&&[...p].reduce((a,n,i)=>a+Number(n)*(i%2?3:1),0)%10===0;
const obs=new Map();
for(const r of [...old.rows,...latest.rows,...increment.rows]){
 if(!exactPos(r.pos)||!master[r.pos]||r.sourceType!=="live_page_verified_pos"||r.sourceUrl!=="https://francfranc.com/products/"+r.pos||
    typeof r.title!=="string"||!r.title.trim()||!Number.isFinite(Date.parse(r.checkedAt))||Date.parse(r.checkedAt)>Date.now())continue;
 if(!obs.has(r.pos)||Date.parse(r.checkedAt)>=Date.parse(obs.get(r.pos).checkedAt))obs.set(r.pos,r);
}
const table=new Map(oldTable.rows.map(x=>[x.pos,x]));
function evidence(r){
 let d=explicitStorageDimensions(r);if(d)return {kind:"archive_exact_geometry",d};
 d=flatBagDimensions(r);if(d)return {kind:"flat_bag_30mm",d};
 d=shapeExteriorDimensions(r);if(d)return {kind:"shape_exterior_3d",d};
 d=reviewedExteriorDimensions(r);if(d)return {kind:"reviewed_exterior_3d",d};
 const row={...r,status:"calculated",freshness:"current"};
 if(reason(row)!==null)return null;
 try{parseCatalog({version:1,targetCount:1,rows:[row]})}catch{return null}
 d=row.storageDimensionsMm;
 if(!d||![d.widthMm,d.depthMm,d.heightMm].every(v=>Number.isFinite(v)&&v>0&&v<=1000))return null;
 return {kind:"archive_exact_geometry",d:{widthMm:d.widthMm,depthMm:d.depthMm,heightMm:d.heightMm,sourceDepthMm:d.depthMm}};
}
const pack=(pos,r,kind,d)=>({pos,sourcePos:r.pos,sourceUrl:r.sourceUrl,sourceTitle:r.title,checkedAt:r.checkedAt,kind,...d});
const eligible=new Map(),groups=new Map(),blocked=new Set();
const unchanged=pos=>sizeForItem(current,pos,patterns,p=>master[p]?.name);
let direct=0,variant=0;
for(const [pos,r] of obs){
 const e=evidence(r), model=masterColorModel(pos,master[pos].name);
 if(!e){
  // A known individual geometry outside the admitted rules may contradict any
  // other color. Do not use that model for fallback if so.
  if(model&&(r.productDims||r.packageDims||r.storageVolumeLiters>0))blocked.add(model.key);
  continue;
 }
 if(!unchanged(pos)&&!table.has(pos)){table.set(pos,pack(pos,r,e.kind,e.d));direct++}
 if(!model||![e.d.widthMm,e.d.heightMm,e.d.depthMm].every(v=>v<=1000))continue;
 if(!groups.has(model.key))groups.set(model.key,[]);
 groups.get(model.key).push({r,...e,model});
}
for(const [pos,p] of Object.entries(master)){
 if(!exactPos(pos)||unchanged(pos)||table.has(pos))continue;
 const m=masterColorModel(pos,p.name);if(!m||blocked.has(m.key))continue;
 const refs=groups.get(m.key);if(!refs?.length)continue;
 const own=obs.get(pos);
 if(own&&(own.productDims||own.packageDims||own.storageVolumeLiters>0))continue;
 // Require a distinct known color and unanimity of all three axes. No second-
 // generation copying: every candidate reference comes from a verified page.
 if(new Set(refs.map(x=>[x.d.widthMm,x.d.heightMm,x.d.depthMm].join("/"))).size!==1)continue;
 const ref=refs.find(x=>x.r.pos!==pos&&x.model.color!==m.color);if(!ref)continue;
 const d={widthMm:ref.d.widthMm,heightMm:ref.d.heightMm,depthMm:ref.d.depthMm,sourceDepthMm:ref.d.depthMm};
 table.set(pos,pack(pos,ref.r,"master_model_color",d));variant++;
}
// Same specific cotton handkerchief series. Only items with individually
// confirmed 250×250 mm and cotton material receive the largest actually
// published 3 mm thickness from the same series. No unobserved names included.
const plain=s=>String(s||"").normalize("NFKC").replace(/\s/g,"");
const sameHank=r=>r.pos.startsWith("110517")&&/バロット.*ハンカチ/.test(r.title)&&
 [ "コットン","綿" ].includes(plain(r.material));
const hankRef=[...obs.values()].filter(r=>sameHank(r)&&plain(r.sizeText)==="W250×D250×H3mm"&&
 r.productDims?.widthMm===250&&r.productDims?.depthMm===250&&r.productDims?.heightMm===3).sort((a,b)=>a.pos.localeCompare(b.pos))[0];
let hankCount=0;
if(hankRef)for(const [pos,r] of obs){
 if(!sameHank(r)||plain(r.sizeText)!=="W250×D250mm"||unchanged(pos)||table.has(pos))continue;
 table.set(pos,pack(pos,hankRef,"barrot_cotton_thickness",{widthMm:250,depthMm:250,heightMm:3,sourceDepthMm:250}));hankCount++;
}
const rows=[...table.values()].sort((a,b)=>a.pos.localeCompare(b.pos));const result={version:1,rows};parseStorageEstimates(result);
for(const r of oldTable.rows)assert.deepEqual(table.get(r.pos),r);
fs.writeFileSync("data/storage-estimates.json",'{\n  "version": 1,\n  "rows": [\n'+rows.map(x=>"    "+JSON.stringify(x)).join(",\n")+"\n  ]\n}\n");
console.log({previous:oldTable.rows.length,direct,variant,hankCount,total:rows.length});
