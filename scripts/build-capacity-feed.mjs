import fs from "node:fs";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {parseStorageEstimates,parseStorageSnapshot,parseMeasuredPatterns} from "../capacity-core.js";
// Compact schema stays stable regardless of future evidence table rules.
// Legacy clients know only the earliest two kinds; serve that valid subset
// so they never discard the entire table due to newer kinds.
export function buildCapacityFeed(table){
 const index=parseStorageEstimates(table);
 const snapshot={version:2,count:index.size,rows:[...index].map(([pos,s])=>[pos,s.liters,s.label,s.method])};
 assert.deepEqual(parseStorageSnapshot(snapshot),index);
 const legacy={version:1,rows:table.rows.flatMap(r=>{
  if(["flat_bag_30mm","same_model_color"].includes(r.kind))return [r];
  // Old v1 clients only understand the previous 30 mm flat-bag kind.
  // Keep their prior coverage until they load the v2/current app.
  if(r.kind==="flat_bag_20mm")return [{...r,kind:"flat_bag_30mm",depthMm:30}];
  // Older labels say "same model / color exterior approximation". Preserve
  // only evidence whose meaning matches that contract, not known individual
  // dimensions or broader category reference estimates with different labels.
  if(["master_model_color","shape_exterior_3d","reviewed_exterior_3d"].includes(r.kind)&&r.pos!==r.sourcePos&&
     r.sourceDepthMm===r.depthMm&&[r.widthMm,r.heightMm,r.depthMm].every(v=>v<=1000))return [{...r,kind:"same_model_color"}];
  return [];
 })};
 assert(legacy.rows.length>0);parseStorageEstimates(legacy);
 return {snapshot,legacy};
}
if(import.meta.url===pathToFileURL(process.argv[1]||"").href){
 const table=JSON.parse(fs.readFileSync("data/storage-estimates.json","utf8"));
 parseMeasuredPatterns(JSON.parse(fs.readFileSync("data/storage-patterns.json","utf8")));
 const {snapshot,legacy}=buildCapacityFeed(table);
 fs.writeFileSync("data/storage-estimates-v2.json",JSON.stringify(snapshot)+"\n");
 // Only change legacy endpoint in the disposable Pages deploy checkout.
 if(process.argv.includes("--publish"))fs.writeFileSync("data/storage-estimates.json",JSON.stringify(legacy)+"\n");
 console.log({snapshot:snapshot.count,legacy:legacy.rows.length});
}
