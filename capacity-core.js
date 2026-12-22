import {shelves} from "./date-shelves.js";

const methods=new Map([
  ["official_package_dimensions",["published","梱包"]],
  ["official_folded_dimensions",["published","折り畳み（公表）"]],
  ["official_product_bounding_box",["approximate","外寸概算"]],
  ["estimated_folded_thickness",["estimated","折り畳み推定"]],
  ["estimated_flat_textile_thickness",["estimated","布厚推定"]]
]);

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

function validPos(pos){
  if(typeof pos!=="string" || !/^\d{13}$/.test(pos)) return false;
  return [...pos].reduce((sum,d,i)=>sum+Number(d)*(i%2?3:1),0)%10===0;
}

export function parseCatalog(data){
  if(data?.version!==1 || !Array.isArray(data.rows) || !data.rows.length ||
     data.rows.length!==data.targetCount) throw Error("Invalid catalog");
  const seen=new Set(), sizes=new Map();
  for(const r of data.rows){
    if(!validPos(r?.pos)||seen.has(r.pos)) throw Error("Invalid or duplicate POS");
    seen.add(r.pos);
    if(["unknown","size_unparsed"].includes(r.status)&&r.storageVolumeLiters===null)continue;
    const method=methods.get(r.method), dims=r.storageDimensionsMm;
    const mm=[dims?.widthMm,dims?.depthMm,dims?.heightMm];
    const liters=r.storageVolumeLiters;
    if(r.status!=="calculated" || !method || r.confidence!==method[0] ||
       !["current","previous"].includes(r.freshness) ||
       !mm.every(n=>Number.isFinite(n)&&n>0&&n<=10000) ||
       !Number.isFinite(liters)||liters<=0 ||
       Math.abs(mm[0]*mm[1]*mm[2]/1e6-liters)>liters*1e-9) throw Error("Invalid size");
    sizes.set(r.pos,{liters,label:method[1]+(r.freshness==="previous"?"・前回値":"")});
  }
  return sizes;
}

export async function loadBaseline(request=fetch){
  const response=await request("./map-sizes-20261220.json",{
    credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",signal:AbortSignal.timeout(8000),referrerPolicy:"no-referrer"
  });
  if(!response.ok) throw Error("Catalog unavailable");
  const bytes=await response.arrayBuffer();
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
  if(hash!=="cc27c93e1030274ed6cb9e5a49c3366ba18fa1e0b229ee2afac7f9e7a56a7766") throw Error("Unexpected size snapshot");
  const rows=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(rows)||rows.length!==693||rows.some(row=>!Array.isArray(row)||row.length!==3))throw Error("Invalid snapshot rows");
  const sizes=new Map();
  for(const [pos,liters,method] of rows){
    const info=methods.get(method);
    if(!validPos(pos)||sizes.has(pos)||!Number.isFinite(liters)||liters<=0||
       !info||info[0]==="estimated") throw Error("Invalid MAP size");
    sizes.set(pos,{liters,label:info[1],method});
  }
  return sizes;
}

// Independent of the whole product catalog. The incremental job publishes exact-POS
// observations, not inventory. Reject malformed or cross-product observations as a unit.
export function parseVerifiedUpdates(data,now=Date.now()){
  const stamp=Date.parse(data?.lastVerifiedSizeAt);
  if(data?.version!==1||!Array.isArray(data.rows)||data.rows.length>15000||
     !Number.isFinite(stamp)||stamp>now+60000)throw Error("Invalid incremental sizes");
  const seen=new Set(),safe=new Map();
  for(const r of data.rows){
    const checked=Date.parse(r?.checkedAt);
    if(!r||!validPos(r.pos)||seen.has(r.pos)||r.sourceType!=="live_page_verified_pos"||
       r.sourceUrl!=="https://francfranc.com/products/"+r.pos||
       typeof r.title!=="string"||!r.title.trim()||r.title.length>250||
       !Number.isFinite(checked)||checked>stamp||checked<=0)throw Error("Invalid source");
    seen.add(r.pos);
    // Only use supported, measured storage dimensions, never inferred thickness.
    if(!methods.has(r.method)||r.confidence==="estimated")continue;
    const row={...r,status:"calculated",freshness:"current"};
    const normalized=parseCatalog({version:1,targetCount:1,rows:[row]}).get(r.pos);
    if(reason(row))continue;
    if(normalized)safe.set(r.pos,{...normalized,method:r.method});
  }
  return safe;
}
export function mergeVerifiedSizes(baseline,updates){
  const sizes=new Map(baseline);
  for(const [pos,size] of updates){
    const prior=sizes.get(pos);
    if(!prior||(prior.method==="official_product_bounding_box"&&
      ["official_package_dimensions","official_folded_dimensions"].includes(size.method)))sizes.set(pos,size);
  }
  return sizes;
}
export async function loadSizes(request=fetch){
  // Public same-origin fixed URL; no POS, quantity, session credential or referrer
  // is sent to the separate product-search application.
  const updates=(async()=>{
    try{
      const r=await request("/francfranc-product-finder/data/verified-size-observations.json",{
        credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",
        referrerPolicy:"no-referrer",signal:AbortSignal.timeout(4000)
      });
      if(!r.ok)throw Error("Unavailable");
      const body=await r.text();
      if(body.length>10_000_000)throw Error("Size feed too large");
      return parseVerifiedUpdates(JSON.parse(body));
    }catch{return new Map();}
  })();
  const [base,extra]=await Promise.all([loadBaseline(request),updates]);
  return mergeVerifiedSizes(base,extra);
}

export function missingReason(sizes,pos){
  return sizes ? "収納寸法が不明、または外寸のみでは判定困難" : "サイズ表を確認できません";
}

export function measure(id,items,sizes){
  const shelf=shelves.get(id);
  if(!shelf||!Array.isArray(items)) return null;
  let total=0, known=0, used=0;
  const missing=new Set(), labels=new Set();
  for(const item of items){
    if(!item||typeof item!=="object")return null;
    const {pos,quantity}=item;
    if(!Number.isSafeInteger(quantity)||quantity<0) return null;
    if(!quantity) continue;
    total+=quantity;
    const size=sizes?.get(pos);
    if(!size){missing.add(pos);labels.add(missingReason(sizes,pos));continue}
    known+=quantity;
    used+=quantity*size.liters;
    labels.add(size.label);
  }
  if(!Number.isSafeInteger(total)||!Number.isFinite(used)) return null;
  if(total&&!known) used=null;
  return {shelf,total,known,used,labels:[...labels],missing:missing.size,
    percent:used===null?null:used/shelf.liters*100};
}
