import {shelves} from "./date-shelves.js";

const methods=new Map([
  ["official_package_dimensions",["published","梱包"]],
  ["official_folded_dimensions",["published","折り畳み（公表）"]],
  ["official_product_bounding_box",["approximate","外寸概算"]],
  ["official_round_bounding_box",["approximate","外寸概算（円形を外接矩形で計算）"]],
  ["estimated_folded_thickness",["estimated","折り畳み推定"]],
  ["estimated_flat_textile_thickness",["estimated","布厚推定"]]
]);

// Official 3-axis external dimensions are a practical estimate, not a claim of
// packed dimensions. Only strongly variable, compressible or ambiguous products
// require a measured/official packed size. Do not reject rigid products simply
// because a lining, coating or small component contains textile.
export function reason(row){
  if(row.status!=="calculated")return "missing";
  if(row.confidence==="published"&&["official_package_dimensions","official_folded_dimensions"].includes(row.method))return null;
  if(row.confidence==="estimated")return "estimate";
  if(row.confidence!=="approximate"||!["official_product_bounding_box","official_round_bounding_box"].includes(row.method))return "missing";
  if(typeof row.title!=="string"||!row.title.trim())return "missing";
  const title=row.title.normalize("NFKC");
  // Accessories with these names hold rather than consist of fabric.
  const actual=title.replace(/タオル(?:ハンガー|ホルダー|バー|スタンド)|バッグチャーム|布団乾燥機/g,"");
  if(/タオル|ハンカチ|まくら|マクラ|枕|ふとん|布団|寝具|シーツ|ガーゼケット|肌掛け|毛布|ブランケット|スロー|クッション|ヌードクッション|カーテン|ラグ|カーペット|クロス|ぬいぐるみ|ファブリック|布製|ソフト収納|折り畳|折りたた|折畳|圧縮|エコバッグ|トート|ショルダーバッグ|トラベルバッグ|バッグ|ポーチ|衣類|エプロン|ベッドパッド|敷きパッド|ベッドスプレッド|パジャマ|ルームウェア|マフラー|ストール|スカーフ|靴下|ソックス|手袋|ルームシューズ|スリッパ|セット/.test(actual))return "shape";
  // Flexible mats/covers are not safely described by the open size. Rigid
  // boxes, lamps, clocks, cases, pens and baskets do not need a family whitelist.
  if(/(?:ランチョン|バス|キッチン|玄関|チェア|ヨガ)マット|オーバル マット|マットレス|チェアパッド|(?:まくら|クッション|掛け布団|ソファ)カバー/.test(actual))return "shape";
  const d=row.storageDimensionsMm;
  // An assembled product longer than any shelf is not a useful estimate of its
  // actual stored package. Exclude clearly assembled furniture and full-size trees.
  if(d&&Math.max(d.widthMm,d.depthMm,d.heightMm)>800&&/ソファ|ベッド|シェルフ|キャビネット|ラック|テーブル|チェア|ワゴン|オットマン|カウチ|ツリー|ドレッサー|デスク|ダイニング/.test(actual))return "shape";
  return null;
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
  const response=await request("./map-sizes-20261222.json",{
    credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",signal:AbortSignal.timeout(8000),referrerPolicy:"no-referrer"
  });
  if(!response.ok) throw Error("Catalog unavailable");
  const bytes=await response.arrayBuffer();
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
  if(hash!=="72c15cf0e8b88397c7d77247f72470b3f46ba56b941b833a265444bf4bb4a831") throw Error("Unexpected size snapshot");
  const rows=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(rows)||rows.length!==2266||rows.some(row=>!Array.isArray(row)||row.length!==3))throw Error("Invalid snapshot rows");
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
    if(!prior||(["official_product_bounding_box","official_round_bounding_box"].includes(prior.method)&&
      ["official_package_dimensions","official_folded_dimensions"].includes(size.method)))sizes.set(pos,size);
  }
  return sizes;
}
async function loadVerifiedFeed(request){
  const r=await request("/francfranc-product-finder/data/verified-size-observations.json",{
    credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",
    referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)
  });
  if(!r.ok)throw Error("Unavailable");
  const body=await r.text();
  if(body.length>10_000_000)throw Error("Size feed too large");
  return parseVerifiedUpdates(JSON.parse(body));
}

// Cache only the immutable, hash-pinned baseline for this session. Recheck
// the public feed with a short cooldown, even when an active view rerenders.
// Retain the last validated feed on a temporary failure, with a stale notice.
export function createSizeRefresh(request=fetch,now=Date.now,interval=60000){
  let baseline,previous=new Map(),pending,last,attemptAt=-Infinity;
  return function refresh(){
    if(pending)return pending;
    if(last&&now()-attemptAt<interval)return Promise.resolve(last);
    attemptAt=now();
    if(!baseline)baseline=loadBaseline(request).catch(error=>{baseline=null;throw error});
    pending=Promise.all([baseline,loadVerifiedFeed(request).then(index=>({index,ok:true}),()=>({ok:false}))])
      .then(([base,feed])=>{
        if(feed.ok)previous=feed.index;
        last={index:mergeVerifiedSizes(base,previous),latest:feed.ok,checkedAt:now()};
        return last;
      }).finally(()=>{pending=null});
    return pending;
  };
}

export async function loadSizes(request=fetch){
  return (await createSizeRefresh(request)()).index;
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
