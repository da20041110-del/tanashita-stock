// Pinned verified December 20 delivery and individually checked official product pages. No remote fetches.
import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {parseCatalog,reason} from "../capacity-core.js";
import {pathToFileURL} from "node:url";

export {reason};
export function prepare(bytes,supplement){
  if(createHash("sha256").update(bytes).digest("hex")!=="a0b0cd4eb7db1571f46f64fac2f487b031772b9af0e22890fd2cccf7d4e8306c")
    throw Error("Unexpected artifact payload");
  const raw=JSON.parse(bytes);
  if(raw.version!==1||raw.generatedAt!=="2026-12-19T22:29:27.224Z"||
     raw.targetCount!==4159||raw.rows.length!==4159||raw.calculated!==3744||
     raw.historicalRows.length!==0)throw Error("Invalid totals");
  if(parseCatalog(raw).size!==raw.calculated)
    throw Error("Invalid compatible rows");
  const rows=[], seen=new Set();
  for(const row of raw.rows){
    const {pos,storageVolumeLiters,method,status,freshness}=row;
    const source=new URL(row.sourceUrl),checked=Date.parse(row.checkedAt);
    if(!/^\d{13}$/.test(pos)||seen.has(pos)||[...pos].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10!==0||
       row.sourceType!=="live_page_verified_pos"||freshness!=="current"||
       source.origin!=="https://francfranc.com"||source.username||source.password||
       !/^\/products\/[^/]+\/?$/.test(source.pathname)||!Number.isFinite(checked)||checked>Date.parse(raw.generatedAt))
      throw Error("Invalid source");
    seen.add(pos);
    if(status!=="calculated"||reason(row))continue;
    rows.push([pos,storageVolumeLiters,method]);
  }
  if(supplement?.version!==1||!Array.isArray(supplement.rows)||supplement.rows.length!==4)throw Error("Invalid supplementary data");
  for(const row of supplement.rows){
    if(seen.has(row.pos)||row.sourceType!=="official_page_reviewed_pos"||
       row.sourceUrl!=="https://francfranc.com/products/"+row.pos||row.checkedAt!=="2026-12-22"||reason(row))throw Error("Invalid supplemental source");
    parseCatalog({version:1,targetCount:1,rows:[row]});
    seen.add(row.pos);rows.push([row.pos,row.storageVolumeLiters,row.method]);
  }
  if(rows.length!==2266)throw Error("Unexpected selected count");
  return rows.sort((a,b)=>a[0].localeCompare(b[0]));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=prepare(await readFile(process.argv[2]),JSON.parse(await readFile(new URL("../data/size-supplement-20261222.json",import.meta.url))));
  console.log("Selected sizes:",rows.length);
  await writeFile("map-sizes-20261222.json",JSON.stringify(rows)+"\n",{flag:"wx"});
}
