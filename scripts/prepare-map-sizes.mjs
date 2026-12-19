// Only the pinned reprocessed December 19 delivery is accepted. No product or inventory fetches.
import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {parseCatalog} from "../capacity-core.js";
import {pathToFileURL} from "node:url";

export function reason(row){
  if(row.status!=="calculated")return "missing";
  if(row.confidence==="published")return null;
  if(row.confidence==="estimated")return "estimate";
  const title=row.title.normalize("NFKC");
  // A product's display dimensions are unsuitable for compressible goods and thin items.
  if(/布|カバー|クッション|マット|ラグ|ポーチ|バッグ|タオル|ふとん|寝具|まくら|枕|織|クロス|ぬいぐるみ|スロー|シーツ|ケット|カーテン|ネット|ファブリック|シリコン|折り|折畳|セット|ケース入り/.test(title) ||
     /綿|ポリエステル|ナイロン|繊維|シリコ|レーヨン|ウレタン|麻|ウール/.test(row.material||"") ||
     Math.min(...Object.values(row.storageDimensionsMm))<20)return "shape";
  // Conservative first release: only selected rigid product families.
  return /マグ|カップ|グラス|ボウル|タンブラー|ディスペンサー|フラワーベース|花瓶|ティーポット|急須|ボトル|キャニスター|コンテナ|プレート|茶碗|皿|ピッチャー|ソープディッシュ|箸立て|加湿器|時計|クロック|ミラー|グラインダー|ディフューザー|キャンドル|オルゴール|フォトフレーム|ダストボックス|傘立て|じょうろ|ジョウロ|ゴブレット|ケトル|鍋|フライパン/.test(title)?null:"shape";
}
export function prepare(bytes){
  if(createHash("sha256").update(bytes).digest("hex")!=="b4836c5160d5cc9c080c71867ce91d2bc4c7187413ab9ad532bc91f8a390a2d1")
    throw Error("Unexpected artifact payload");
  const raw=JSON.parse(bytes);
  if(raw.version!==1||raw.generatedAt!=="2026-12-18T23:10:38.220Z"||
     raw.targetCount!==4158||raw.rows.length!==4158||raw.calculated!==3745||
     raw.historicalRows.length!==0)throw Error("Invalid totals");
  const compatible=raw.rows.filter(row=>row.method!=="official_round_bounding_box");
  if(compatible.length!==4150||parseCatalog({...raw,rows:compatible,targetCount:compatible.length}).size!==3737)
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
    if(method==="official_round_bounding_box"||status!=="calculated"||reason(row))continue;
    rows.push([pos,storageVolumeLiters,method]);
  }
  if(rows.length!==691)throw Error("Unexpected selected count");
  return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=prepare(await readFile(process.argv[2]));
  console.log("Selected sizes:",rows.length);
  await writeFile("map-sizes-20261219.json",JSON.stringify(rows)+"\n",{flag:"wx"});
}
