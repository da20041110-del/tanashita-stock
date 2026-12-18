// Only the pinned first delivery is accepted. Never fetch product or inventory data.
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
  if(createHash("sha256").update(bytes).digest("hex")!=="6a28e777d17827e73e1d179cb933ef77eedad36ce4eb652c2f25801e79812104")
    throw Error("Unexpected artifact payload");
  const raw=JSON.parse(bytes);
  if(parseCatalog(raw).size!==3640||raw.targetCount!==6945)throw Error("Invalid totals");
  const rows=[];
  for(const row of raw.rows){
    const {pos,storageVolumeLiters,method,status,freshness}=row;
    if(status==="calculated"&&(row.sourceType!=="live_page_verified_pos"||freshness!=="current"||
      !row.sourceUrl.startsWith("https://francfranc.com/products/")||
      !Number.isFinite(Date.parse(row.checkedAt))||row.checkedAt>raw.generatedAt))throw Error("Invalid source");
    if(!reason(row))rows.push([pos,storageVolumeLiters,method]);
  }
  return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=prepare(await readFile(process.argv[2]));
  console.log("Selected sizes:",rows.length);
  await writeFile("map-sizes-50170623233.json",JSON.stringify(rows)+"\n",{flag:"wx"});
}
