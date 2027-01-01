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

// User-approved storage estimate: a flexible bag laid flat occupies its
// published width × body height × 20 mm. Do not apply to structured bags,
// heavily padded bags, travel/luggage, accessories or deep gussets.
export function flatBagDimensions(row){
  const title=String(row?.title||"").normalize("NFKC"),material=String(row?.material||"").normalize("NFKC"),text=String(row?.sizeText||"").normalize("NFKC");
  if(!/トート|エコバッグ|ワンハンドルバッグ|チャンキーミニバッグ/.test(title)||
     /キャリー|トラベル|バニティ|スクエア|保冷|PC|パソコン|バッグインバッグ|チャーム|セット|ファー|ボア|キルト|キルティング|ランチ|バスケット|レザー|ハード/.test(title)||
     !/コットン|綿|ポリエステル|ナイロン|レーヨン|アクリル|麻/.test(material)||
     /合成皮革|合皮|本革|牛革|中綿|中わた|ウレタンフォーム|硬質|ストロー|ラタン/.test(material)||
     /拡張前|拡張後|サイズ違い|チャーム:/.test(text))return null;
  if(row.packageDims||row.method==="official_package_dimensions"||row.method==="official_folded_dimensions")return null;
  let w=row.productDims?.widthMm,h=row.productDims?.heightMm,d=row.productDims?.depthMm??null;
  if(!Number.isFinite(w)||!Number.isFinite(h)){
    // One explicitly labelled W/H pair, with millimetre unit, no inferred axes.
    const m=text.match(/^\s*(?:約\s*)?W\s*(\d+(?:\.\d+)?)\s*[×xX]\s*H\s*(\d+(?:\.\d+)?)\s*mm/i);
    if(!m)return null;
    w=Number(m[1]);h=Number(m[2]);d=null;
  }
  if(![w,h].every(n=>Number.isFinite(n)&&n>=80&&n<=800)||
     d!==null&&(!Number.isFinite(d)||d<0||d>150))return null;
  return {widthMm:w,heightMm:h,sourceDepthMm:d,depthMm:20};
}
function estimatedBag(row){
  const d=flatBagDimensions(row);
  if(!d)return null;
  return {liters:d.widthMm*d.heightMm*d.depthMm/1e6,label:"バッグ収納厚2cm概算",method:"flat_bag_20mm"};
}
// Shape-holding bags and pouches do not use the flat 20 mm approximation.
// Use actual published 3-axis product geometry conservatively, even when
// an older pipeline inferred folded thickness instead of the exterior.
export function shapeExteriorDimensions(row){
  const title=String(row?.title||"").normalize("NFKC"),text=String(row?.sizeText||"").normalize("NFKC");
  if(!/ポーチ|メイクバッグ|スクエアバッグ/.test(title)||
     /セット|詰合|詰め合わせ|巾着|フラット|折り畳|折りたた|圧縮|チャーム|ポーチ付|バッグインバッグ|エコバッグ|キャリー|トラベル|パッカブル/.test(title)||
     /拡張前|拡張後|セット内容|(?:[0-9]+(?:点|個|枚)入り)/.test(text)||
     row.packageDims||row.method==="official_package_dimensions"||row.method==="official_folded_dimensions")return null;
  // Require unambiguous first body dimensions (W × D × H millimetres).
  const m=text.match(/^\s*(?:約\s*)?W\s*(?:約\s*)?(\d+(?:\.\d+)?)\s*[×xX]\s*D\s*(?:約\s*)?(\d+(?:\.\d+)?)\s*[×xX]\s*H\s*(?:約\s*)?(\d+(?:\.\d+)?)\s*mm/i);
  if(!m)return null;
  const [w,d,h]=m.slice(1).map(Number),product=row.productDims;
  if(![w,d,h].every(n=>Number.isFinite(n)&&n>=20&&n<=800)||
     product?.widthMm!==w||product?.depthMm!==d||product?.heightMm!==h)return null;
  return {widthMm:w,heightMm:h,depthMm:d,sourceDepthMm:d};
}
function estimatedShape(row){
  const d=shapeExteriorDimensions(row);
  return d?{liters:d.widthMm*d.heightMm*d.depthMm/1e6,label:"形状を保つ商品の外寸概算",method:"shape_exterior_3d"}:null;
}
// Explicit published geometry for selected products previously rejected by
// the blanket textile/set rule. No implied thickness or component-size guesses.
function reviewedExteriorKind(title,d){
  title=String(title||"").normalize("NFKC");
  const axes=[d?.widthMm,d?.depthMm,d?.heightMm];
  if(!axes.every(v=>Number.isFinite(v)&&v>0&&v<=3000))return null;
  if(/ペアギフト/.test(title)&&axes.every(v=>v>=10&&v<=600))return "pairgift";
  if(/メイク(?:アップ)?ブラシセット/.test(title)&&axes.every(v=>v>=10&&v<=500))return "brushset";
  if(/セット|詰合|詰め合わせ|[0-9]+(?:枚|点|組|個)入り/.test(title)){
    return /ボディケアギフトセット|バスギフトセット/.test(title)&&axes.every(v=>v>=30&&v<=600)?"gift":null;
  }
  if(/クッションカバー|スロー|ひざ掛け|ブランケット|毛布|キッチンマット|ランチ(?:ョン)?マット|ハンカチ/.test(title)&&
    !/中材|ヌード|カバー付き|電気|ホルダー|ハンガー/.test(title)&&Math.min(...axes)<=50)return "textile";
  if(/ファブリックミスト|クッキングコンテナ クロス/.test(title)&&axes.every(v=>v<=500))return "rigid";
  if(/パジャマ|ルームウェア/.test(title)&&axes.every(v=>v>=15&&v<=600)&&Math.min(...axes)<=150)return "garment";
  if(/折り(?:たたみ|畳み)傘/.test(title)&&axes.every(v=>v<=400)&&Math.max(...axes)>=180&&axes.filter(v=>v<=120).length===2)return "umbrella";
  return null;
}
export function reviewedExteriorDimensions(row){
  if(row?.packageDims||row?.method!=="official_product_bounding_box"||row?.confidence!=="approximate")return null;
  const text=String(row.sizeText||"").normalize("NFKC");
  const m=text.match(/^\s*(?:約\s*)?W\s*(?:約\s*)?(\d+(?:\.\d+)?)\s*[×xX]\s*D\s*(?:約\s*)?(\d+(?:\.\d+)?)\s*[×xX]\s*H\s*(?:約\s*)?(\d+(?:\.\d+)?)\s*mm/i);
  if(!m)return null;
  const [w,d,h]=m.slice(1).map(Number),p=row.productDims;
  if(p?.widthMm!==w||p?.depthMm!==d||p?.heightMm!==h)return null;
  const dim={widthMm:w,depthMm:d,heightMm:h,sourceDepthMm:d};
  const kind=reviewedExteriorKind(row.title,dim);
  if(!kind||kind==="umbrella"&&!/ケース収納時|収納時|折りたたみ時/.test(text)||
     kind==="pairgift"&&!/商品サイズ\s*[:：]/.test(text)||
     kind==="garment"&&!/トップス\s*[:：]/.test(text)||kind==="garment"&&!/パンツ\s*[:：]/.test(text))return null;
  return dim;
}
function estimatedReviewed(row){
  const d=reviewedExteriorDimensions(row);
  return d?{liters:d.widthMm*d.heightMm*d.depthMm/1e6,label:"公表3辺の収納容量概算",method:"reviewed_exterior_3d"}:null;
}
// A clearly labelled whole box or stored size can be recovered from the
// saved text without inventing an axis. Bare numeric axes are accepted only
// after an explicit BOX label (volume is independent of axis order).
export function explicitStorageDimensions(row){
  if(row?.packageDims||row?.storageDims)return null;
  const text=String(row?.sizeText||"").normalize("NFKC").replace(/<br\s*\/?>/gi,"\n");
  const hits=[...text.matchAll(/(?:^|[\s、,。・;()])(?:外箱(?:サイズ)?|化粧箱(?:サイズ)?|梱包(?:サイズ)?|パッケージ(?:サイズ)?|ボックスサイズ|BOXサイズ|箱サイズ|収納時(?:の?サイズ)?|折りたたみ時(?:の?サイズ)?|折り畳み時(?:の?サイズ)?)\s*:\s*/gi)];
  if(hits.length!==1)return null;
  const h=hits[0],tail=text.slice(h.index+h[0].length);
  let m=tail.match(/^W\s*(\d+(?:\.\d+)?)\s*[×xX]\s*D\s*(\d+(?:\.\d+)?)\s*[×xX]\s*H\s*(\d+(?:\.\d+)?)\s*(mm|cm)(?=$|[\s、,。・;()])/i);
  if(!m&&/外箱|化粧箱|梱包|パッケージ|ボックスサイズ|BOXサイズ|箱サイズ/i.test(h[0]))
    m=tail.match(/^(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*(mm|cm)(?=$|[\s、,。・;()])/i);
  if(!m)return null;
  const scale=m[4].toLowerCase()==="cm"?10:1,[w,d,height]=m.slice(1,4).map(n=>Number(n)*scale);
  if(![w,d,height].every(v=>Number.isFinite(v)&&v>0&&v<=1000))return null;
  return {widthMm:w,depthMm:d,heightMm:height,sourceDepthMm:d};
}
function estimatedExplicit(row){
  const d=explicitStorageDimensions(row);
  return d?{liters:d.widthMm*d.heightMm*d.depthMm/1e6,label:"公表梱包・収納寸法の概算",method:"archive_exact_geometry"}:null;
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
  let response;
  try{response=await request("./map-sizes-20261222.json",{
    credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",signal:AbortSignal.timeout(8000),referrerPolicy:"no-referrer"
  })}catch{}
  if(!response?.ok)response=await browserSizeCache("./map-sizes-20261222.json");
  if(!response?.ok) throw Error("Catalog unavailable");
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
    if(methods.has(r.method)&&r.confidence!=="estimated"){
      const row={...r,status:"calculated",freshness:"current"};
      const normalized=parseCatalog({version:1,targetCount:1,rows:[row]}).get(r.pos);
      if(!reason(row)&&normalized){safe.set(r.pos,{...normalized,method:r.method});continue;}
    }
    const estimate=estimatedExplicit(r)??estimatedBag(r)??estimatedShape(r)??estimatedReviewed(r);
    if(estimate)safe.set(r.pos,estimate);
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
// Treat only a final separated color code or a suffix directly after Japanese text as a variant; retain every model,
// season, size, number, and product-specific token. Never fuzzy-match names.
export function masterColorModel(pos,name){
  if(!validPos(pos)||typeof name!=="string")return null;
  const title=name.normalize("NFKC").replace(/^[■●◆★]+/,"").trim();
  // Explicit color codes used by the product master. Keep model/season/size
  // tokens intact and unify only known aliases (not arbitrary word endings).
  const codes="BK|WH|IV|PK|LPK|DPK|BL|LBL|DBL|GR|LGR|DGR|GY|LGY|DGY|BE|LBE|DBE|BR|LBR|DBR|PU|LPU|DPU|YE|LYE|DYE|OR|LOR|DOR|RD|DRD|LRD|NV|SV|GD|RGD|CL|MT|MINT|MNT|KH|NA|MULTI|MLT|LV|GYBE|PKBE|BLGY";
  const part="(?:"+codes+")";
  const colors="("+part+"(?:[×xX*]"+part+")?)";
  const model=title.match(new RegExp("^(.+?)\\s+"+colors+"$","i"))??title.match(new RegExp("^(.+?[ぁ-んァ-ヶ一-龯ー々])"+colors+"$","i"));
  if(!model||model[1].replace(/\s/g,"").length<5||/セット|詰合|詰め合わせ|[0-9]+(?:点|枚|個|組)|アソート/.test(model[1]))return null;
  const aliases={MINT:"MT",MNT:"MT",MULTI:"MLT",LV:"LPU",GYBE:"GY×BE",PKBE:"PK×BE",BLGY:"BL×GY"};
  const color=model[2].toUpperCase().split(/[×X*]/).map(x=>aliases[x]||x).join("×");
  return {key:pos.slice(0,6)+":"+model[1].replace(/\s/g,"").toUpperCase(),color};
}
// Separate exact-POS estimates. Real individual measurements win. A color-only
// variant can use a verified same-model reference, labelled as an estimate.
// Exact-POS evidence from the brand's own published Rakuten Fashion listings
// and Francfranc Hong Kong. No general external URL allowance and no variant inference.
const reviewedBrandDimensions = {
  "1101080067484": ["https://brandavenue.rakuten.co.jp/item/SN1957/?s-id=brn_ranking_list", 109, 79, 109, "brand_exact_exterior"],
  "1101080067477": ["https://brandavenue.rakuten.co.jp/item/SN2016/?s-id=brn_ranking_list", 109, 79, 109, "brand_exact_exterior"],
  "1101090082484": ["https://hk.francfranc.net/collections/kitchen-tableware/products/1101090082484", 108, 162, 83, "brand_exact_package"],
  "1104050014570": ["https://hk.francfranc.net/products/1104050014570", 460, 10, 230, "brand_exact_exterior"],
  "1105060145001": ["https://hk.francfranc.net/collections/beauty-fragrance/products/1105060145001", 39, 165, 39, "brand_exact_exterior"],

  "1101090076490": ["https://zozo.jp/shop/francfranc/goods/91769092/", 158, 82, 158, "brand_exact_exterior"],
  "1101020051870": ["https://hk.francfranc.net/collections/cookware-tools/products/1101020051870", 8, 300, 8, "brand_exact_exterior"],
  "1101020051948": ["https://hk.francfranc.net/products/1101020051948", 205, 115, 220, "brand_exact_exterior"],
  "1101020044148": ["https://francfranc.com/products/1101020044148", 205, 118, 205, "brand_exact_exterior"],
  "1101090073918": [
    "https://brandavenue.rakuten.co.jp/item/MC6473/",
    270,
    25,
    270,
    "brand_exact_exterior"
  ],
  "1101090073932": [
    "https://brandavenue.rakuten.co.jp/item/MC6478/",
    220,
    40,
    220,
    "brand_exact_exterior"
  ],
  "1101090080299": [
    "https://brandavenue.rakuten.co.jp/item/RD1087/",
    130,
    226,
    226,
    "brand_exact_package"
  ],
  "1101090080312": [
    "https://brandavenue.rakuten.co.jp/item/RD1042/",
    130,
    226,
    226,
    "brand_exact_package"
  ],
  "1101110019193": [
    "https://hk.francfranc.net/collections/gift-ideas/products/1101110019193",
    75,
    235,
    75,
    "brand_exact_package"
  ],
  "1101110104134": [
    "https://brandavenue.rakuten.co.jp/item/QZ6462/",
    55,
    210,
    55,
    "brand_exact_package"
  ],
  "1101110104158": [
    "https://brandavenue.rakuten.co.jp/item/QZ6351/",
    55,
    210,
    55,
    "brand_exact_package"
  ],
  "1101110104226": [
    "https://brandavenue.rakuten.co.jp/item/QZ6368/",
    75,
    235,
    75,
    "brand_exact_package"
  ],
  "1101110104233": [
    "https://hk.francfranc.net/collections/selected-ceramic-surprise/products/1101110104233",
    75,
    235,
    75,
    "brand_exact_package"
  ],
  "1101120108467": [
    "https://hk.francfranc.net/collections/focus-items/products/1101120108467",
    85,
    94,
    85,
    "brand_exact_exterior"
  ]
};
export function parseStorageEstimates(data){
  if(!exactKeys(data,["version","rows"])||data.version!==1||!Array.isArray(data.rows)||data.rows.length>5000)throw Error("Invalid storage estimates");
  const out=new Map();
  for(const r of data.rows){
    if(!exactKeys(r,["pos","sourcePos","sourceUrl","sourceTitle","checkedAt","kind","widthMm","heightMm","depthMm","sourceDepthMm"])||
      !validPos(r.pos)||!validPos(r.sourcePos)||out.has(r.pos)||
      r.sourceUrl!==(["brand_exact_package","brand_exact_exterior"].includes(r.kind)?reviewedBrandDimensions[r.pos]?.[0]:"https://francfranc.com/products/"+r.sourcePos)||
      typeof r.sourceTitle!=="string"||!r.sourceTitle.trim()||r.sourceTitle.length>250||
      !Number.isFinite(Date.parse(r.checkedAt))||Date.parse(r.checkedAt)<=0||Date.parse(r.checkedAt)>Date.now()+60000||
      ![r.widthMm,r.heightMm,r.depthMm].every(v=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=(r.kind==="reviewed_exterior_3d"?3000:1000)))throw Error("Invalid exact estimate row");
    const bag=["flat_bag_20mm","flat_bag_30mm"].includes(r.kind);
    if(bag){
      if(r.depthMm!==(r.kind==="flat_bag_20mm"?20:30)||r.widthMm<80||r.heightMm<80||r.widthMm>800||r.heightMm>800||
         r.sourceDepthMm!==null&&(!Number.isFinite(r.sourceDepthMm)||r.sourceDepthMm<0||r.sourceDepthMm>150))throw Error("Invalid bag estimate");
    }else if(["brand_exact_package","brand_exact_exterior"].includes(r.kind)){
      const ref=reviewedBrandDimensions[r.pos];
      if(!ref||r.pos!==r.sourcePos||r.kind!==ref[4]||r.sourceDepthMm!==r.depthMm||
         r.widthMm!==ref[1]||r.heightMm!==ref[2]||r.depthMm!==ref[3])throw Error("Invalid reviewed brand dimensions");
    }else if(r.kind==="archive_exact_geometry"){
      if(r.pos!==r.sourcePos||r.sourceDepthMm!==r.depthMm)throw Error("Invalid archived geometry");
    }else if(r.kind==="barrot_cotton_thickness"){
      if(r.pos===r.sourcePos||!r.pos.startsWith("110517")||!r.sourcePos.startsWith("110517")||
         !/バロット.*ハンカチ/.test(r.sourceTitle)||r.widthMm!==250||r.depthMm!==250||r.heightMm!==3||r.sourceDepthMm!==250)throw Error("Invalid handkerchief reference");
    }else if(r.kind==="master_model_initial"){
      // One reviewed rigid initial mug model; no general letter inference.
      if(r.sourcePos!=="1101090044871"||!["1101090044888","1101090044895","1101090044918","1101090044925","1101090044932","1101090044949","1101090044956","1101090044963","1101090044970"].includes(r.pos)||
         r.sourceTitle.normalize("NFKC").replace(/\s/g,"")!=="イニシャルマグフラワー"||
         r.widthMm!==115||r.depthMm!==87||r.heightMm!==107||r.sourceDepthMm!==87)throw Error("Invalid initial mug reference");
    }else if(r.kind==="master_model_color"){
      if(r.pos===r.sourcePos||r.pos.slice(0,6)!==r.sourcePos.slice(0,6)||r.sourceDepthMm!==r.depthMm)throw Error("Invalid master color reference");
    }else if(["reference_flat_bag","reference_flat_bag_20mm"].includes(r.kind)){
      const ref=r.sourcePos==="1106010030545"?[370,410,3]:r.sourcePos==="1106010032167"?[330,400,120]:null;
      if(!ref||r.pos===r.sourcePos||!r.pos.startsWith("110601")||!/ロゴトート/.test(r.sourceTitle)||
          r.widthMm!==ref[0]||r.heightMm!==ref[1]||r.sourceDepthMm!==ref[2]||r.depthMm!==(r.kind==="reference_flat_bag_20mm"?20:30))throw Error("Invalid reference bag");
    }else if(r.kind==="user_measured_storage"){
      // Measured packed/ folded dimensions for explicitly approved exact POS.
      // The link identifies the product; it is not the source of these measurements.
      const ref={"1105120035341":[60,280,60],"1105120035365":[60,280,60],"1105170039061":[200,200,80],"1105170081312":[150,200,20],"1105170081886":[150,200,20],"1106030113303":[70,70,10],"1106030113310":[70,70,10],"1106030113358":[70,70,10],"1106040048824":[140,220,50],"1106040048831":[140,220,50],"1106040048893":[300,350,100],"1106040048916":[300,350,100],"1106040048930":[200,300,40],"1106040048954":[200,300,40],"1106040049050":[140,200,100],"1106040049067":[140,200,100],"1106040049197":[130,270,60],"1106080064037":[130,160,20],"1101080067453":[110,110,80],"1104090021361":[180,120,50],"1104090021422":[180,120,50],"1104090021439":[180,120,50],"1104090021453":[180,120,50],"1104090021460":[180,120,50],"1104090021392":[180,120,50],"1102130129695":[300,300,150],"1102050078363":[150,280,150],"1102050078370":[200,300,200],"1102050078509":[120,250,120],"1102050078516":[180,280,180],"1102130129015":[300,200,200],"1101110103564":[90,30,30],"1106080063993":[150,150,15]}[r.pos];
      if(!ref||r.pos!==r.sourcePos||r.sourceDepthMm!==r.depthMm||
         r.widthMm!==ref[0]||r.heightMm!==ref[1]||r.depthMm!==ref[2])throw Error("Invalid measured storage dimensions");
    }else if(r.kind==="user_approved_flat_thickness"){
      // Exact public face dimensions, approved per-piece thickness only.
      // Set rows use total thickness for the whole sellable pack (2/4 pcs).
      const ref={"1104020001951":[380,380,1],"1104020001968":[380,380,1],"1104020001975":[380,380,1],"1104020004419":[450,300,4],"1104020004822":[480,340,1],"1104020006765":[450,300,2],"1104020006772":[450,300,2],"1104020006819":[450,300,2],"1104020145402":[480,340,1],"1104020145501":[480,340,1],"1104020145600":[480,340,1],"1104030142606":[100,100,2],"1104030142705":[100,100,2]}[r.pos];
      const mat=r.pos.startsWith("110402");
      if(!ref||r.pos!==r.sourcePos||r.sourceDepthMm!==null||
         !r.sourceTitle.includes(mat?"ランチマット":"コースター")||
         r.widthMm!==ref[0]||r.heightMm!==ref[1]||r.depthMm!==ref[2])throw Error("Invalid approved flat storage dimensions");
    }else if(r.kind==="contained_ecobag_dimensions"){
      // The official listing explicitly states the bag is contained in the
      // charm. Use the charm bounding dimensions, not the unfolded bag.
      if(r.pos!=="1106010032242"||r.sourcePos!==r.pos||
         r.sourceTitle!=="ディズニー ミニーリボン バッグチャームエコバッグ アイボリー"||
         r.widthMm!==60||r.heightMm!==60||r.depthMm!==30||r.sourceDepthMm!==30)throw Error("Invalid contained eco bag dimensions");
    }else if(r.kind==="user_approved_mirror_thickness"){
      // Exact Bell L POS only: official W215 × D170 mm is face geometry;
      // the user approved 10 mm closed storage thickness, not a measured dimension.
      if(!["1105060159602","1105060159701"].includes(r.pos)||r.pos!==r.sourcePos||
         !/^ベル 折り畳みミラー L(?: グレー)?$/.test(r.sourceTitle)||
         r.widthMm!==215||r.heightMm!==170||r.depthMm!==10||r.sourceDepthMm!==null)throw Error("Invalid Bell mirror storage reference");
    }else if(r.kind==="reviewed_exterior_3d"){
      if(r.sourceDepthMm!==r.depthMm||!reviewedExteriorKind(r.sourceTitle,r))throw Error("Invalid reviewed exterior");
    }else if(r.kind==="shape_exterior_3d"){
      if(r.sourceDepthMm!==r.depthMm||![r.widthMm,r.heightMm,r.depthMm].every(n=>n>=20&&n<=800)||!/ポーチ|メイクバッグ|スクエアバッグ/.test(r.sourceTitle))throw Error("Invalid exterior estimate");
    }else if(r.kind!=="same_model_color"||r.pos===r.sourcePos||r.sourceDepthMm!==r.depthMm)throw Error("Invalid color estimate");
    out.set(r.pos,{liters:r.widthMm*r.heightMm*r.depthMm/1e6,
      label:bag?(r.kind==="flat_bag_20mm"?"バッグ収納厚2cm概算":"バッグ収納厚3cm概算")+(r.pos!==r.sourcePos?"（同型）":""):
       r.kind==="archive_exact_geometry"?"取得済み公表寸法の概算":
       r.kind==="brand_exact_package"?"ブランド公表梱包寸法の概算":
       r.kind==="brand_exact_exterior"?"ブランド公表外寸の概算":
       r.kind==="barrot_cotton_thickness"?"同シリーズ公表布厚参考概算":
       r.kind==="master_model_initial"?"同型イニシャル違いの参考概算":
       r.kind==="master_model_color"?"商品名同型・色違いの参考概算":
       r.kind==="reference_flat_bag"?"ロゴトート同サイズ参考概算（収納厚3cm）":
       r.kind==="reference_flat_bag_20mm"?"ロゴトート同サイズ参考概算（収納厚2cm）":
       r.kind==="user_measured_storage"?"店頭実測・収納寸法概算":
       r.kind==="user_approved_flat_thickness"?(r.pos.startsWith("110402")?"ランチマット1枚1mm指定概算":"コースター厚2mm指定概算"):
       r.kind==="contained_ecobag_dimensions"?"チャーム収納時の外寸概算":
       r.kind==="user_approved_mirror_thickness"?"ミラー収納厚1cm指定概算":
       r.kind==="reviewed_exterior_3d"?"公表3辺の収納容量概算"+(r.pos!==r.sourcePos?"（同型）":""):
       r.kind==="shape_exterior_3d"?"形状を保つ商品の外寸概算"+(r.pos!==r.sourcePos?"（同型）":""):"同型・色違いの外寸概算",method:r.kind});
  }
  return out;
}
// Stable compact wire contract. New internal estimate methods do not require
// a schema change or invalidate an older open screen. The deploy step creates
// this only after parsing the full evidence table.
export function parseStorageSnapshot(data){
  if(!exactKeys(data,["version","count","rows"])||data.version!==2||!Array.isArray(data.rows)||
     data.count!==data.rows.length||data.count<1||data.count>5000)throw Error("Invalid capacity snapshot");
  const out=new Map();
  for(const row of data.rows){
    if(!Array.isArray(row)||row.length!==4)throw Error("Invalid capacity snapshot row");
    const [pos,liters,label,method]=row;
    if(!validPos(pos)||out.has(pos)||!Number.isFinite(liters)||liters<=0||liters>27000||
       typeof label!=="string"||label.length>80||!label.includes("概算")||
       typeof method!=="string"||! /^[a-z][a-z0-9_]{0,63}$/.test(method))throw Error("Invalid capacity snapshot value");
    out.set(pos,{liters,label,method});
  }
  return out;
}
const PUBLIC_SIZE_CACHE_PREFIX="tanashita-public-capacity-v2:";
const feeds={
  verified:{path:"/francfranc-product-finder/data/verified-size-observations.json",max:10000000,parse:parseVerifiedUpdates},
  patterns:{path:"./data/storage-patterns.json",max:100000,parse:parseMeasuredPatterns},
  estimates:{path:"./data/storage-estimates-v2.json",max:1200000,parse:parseStorageSnapshot}
};
function browserPublicCache(){try{return globalThis.localStorage}catch{return null}}
function parsePublicBody(body,feed){
  if(typeof body!=="string"||body.length>feed.max)throw Error("Public size feed too large");
  return feed.parse(JSON.parse(body));
}
function cachedPublicFeed(storage,key,feed,fallback){
  try{const body=storage?.getItem(PUBLIC_SIZE_CACHE_PREFIX+key);return body?parsePublicBody(body,feed):fallback}catch{return fallback}
}
async function browserSizeCache(path){
  // Only explicitly listed public file paths; not an inventory or auth cache.
  if(!["./map-sizes-20261222.json",...Object.values(feeds).map(f=>f.path)].includes(path))return null;
  try{return await globalThis.caches?.match(new URL(path,globalThis.location.href))}catch{return null}
}
async function loadPublicFeed(request,feed){
  try{
    const r=await request(feed.path,{credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error("Public size feed unavailable");
    const body=await r.text(),value=parsePublicBody(body,feed);
    return {value,body,ok:r.headers?.get("X-Tanashita-Size-Fallback")!=="1"};
  }catch{
    // Even if the caller's fetch aborts, the install-time public data remains
    // available directly from the browser cache. Validate again before use.
    const r=await browserSizeCache(feed.path);
    if(!r?.ok)throw Error("Public size feed unavailable");
    const body=await r.text(),value=parsePublicBody(body,feed);
    return {value,body,ok:false};
  }
}
function savePublicFeed(storage,key,result){
  if(!result.ok)return;
  try{storage?.setItem(PUBLIC_SIZE_CACHE_PREFIX+key,result.body)}catch{}
}
export function mergeStorageEstimates(index,estimates){
  const result=new Map(index);
  for(const [pos,size] of estimates)if(!result.has(pos))result.set(pos,size);
  return result;
}
// Public product dimensions only, no inventory, user name, auth or store list.
// Retain validated feeds across both a temporary network failure and reload.
export function createSizeRefresh(request=fetch,now=Date.now,interval=60000,storage=browserPublicCache()){
  let baseline,previous=cachedPublicFeed(storage,"verified",feeds.verified,new Map()),
      lastPatterns=cachedPublicFeed(storage,"patterns",feeds.patterns,[]),
      lastEstimates=cachedPublicFeed(storage,"estimates",feeds.estimates,new Map()),
      pending,last,attemptAt=-Infinity;
  const refreshFeed=key=>loadPublicFeed(request,feeds[key]).then(result=>{savePublicFeed(storage,key,result);return result},()=>({ok:false}));
  return function refresh(){
    if(pending)return pending;
    if(last&&now()-attemptAt<interval)return Promise.resolve(last);
    attemptAt=now();
    if(!baseline)baseline=loadBaseline(request).catch(error=>{baseline=null;throw error});
    pending=Promise.all([baseline,refreshFeed("verified"),refreshFeed("patterns"),refreshFeed("estimates")])
      .then(([base,feed,patternFeed,estimateFeed])=>{
        if(feed.ok||(!previous.size&&feed.value))previous=feed.value;
        if(patternFeed.ok||(!lastPatterns.length&&patternFeed.value))lastPatterns=patternFeed.value;
        if(estimateFeed.ok||(!lastEstimates.size&&estimateFeed.value))lastEstimates=estimateFeed.value;
        last={index:mergeStorageEstimates(mergeVerifiedSizes(base,previous),lastEstimates),patterns:lastPatterns,
          latest:feed.ok,patternsLatest:patternFeed.ok,estimatesLatest:estimateFeed.ok,checkedAt:now()};
        return last;
      }).finally(()=>{pending=null});
    return pending;
  };
}

// Intake check is read-only and uses the same public dimension tables as MAP.
 // Cache one snapshot per hour per app session; many scans share it. Only a
 // fully validated fresh table can declare something missing.
export function createEntrySizeCheck(load,now=Date.now,ttl=3600000,retry=300000){
 let result,pending,at=-Infinity;
 return async function check(pos,name){
  if(!validPos(pos)||pos.startsWith("1108"))return "excluded";
  if(!pending&&(!result||now()-at>=(result.index&&result.latest&&result.patternsLatest&&result.estimatesLatest?ttl:retry))){
   at=now();
   pending=Promise.resolve().then(load).then(value=>{result=value;return result},()=>{result={index:null};return result}).finally(()=>pending=null);
  }
  const current=pending?await pending:result;
  if(!current?.index)return "unavailable";
  if(sizeForItem(current.index,pos,current.patterns,()=>name))return "known";
  return current.latest&&current.patternsLatest&&current.estimatesLatest?"missing":"unavailable";
 };
}

export async function loadSizes(request=fetch){
  return (await createSizeRefresh(request)()).index;
}

// The independent, small data file contains category estimates, not exact-POS
// official package measurements. Validate each reload as a unit; do not evaluate
// code or regular expressions from the table.
const normalizedTitle = s => s.normalize("NFKC").toLocaleLowerCase("ja").replace(/\s+/g,"");
const exactKeys=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&
  Object.keys(o).sort().join(",")===[...keys].sort().join(",");
const terms=(v,allowEmpty=false)=>Array.isArray(v)&&(allowEmpty||v.length>0)&&v.length<=100&&
  v.every(t=>typeof t==="string"&&t.length<=100&&normalizedTitle(t).length>0)&&
  new Set(v.map(normalizedTitle)).size===v.length;
export function parseMeasuredPatterns(data){
  if(!exactKeys(data,["version","patterns"])||data.version!==1||!Array.isArray(data.patterns)||data.patterns.length<1||data.patterns.length>100)throw Error("Invalid pattern table");
  const seen=new Set();
  return data.patterns.map(row=>{
    if(!exactKeys(row,["key","label","names","posPrefixes","excludeTerms","dimensionsCm","source","measuredOn"])||
       typeof row.key!=="string"||!(/^[a-z][a-z0-9_-]{0,39}$/).test(row.key)||seen.has(row.key)||
       typeof row.label!=="string"||row.label.length>60||!row.label.trim()||
       !terms(row.names)||!terms(row.excludeTerms,true)||!Array.isArray(row.posPrefixes)||
       row.posPrefixes.length<1||row.posPrefixes.length>20||row.posPrefixes.some(p=>typeof p!=="string"||!/^\d{6,10}$/.test(p))||
       new Set(row.posPrefixes).size!==row.posPrefixes.length||
       row.source!=="store_measured_category_pattern"||typeof row.measuredOn!=="string"||
       !/^\d{4}-\d{2}-\d{2}$/.test(row.measuredOn)||!Number.isFinite(Date.parse(row.measuredOn))||
       new Date(row.measuredOn).toISOString().slice(0,10)!==row.measuredOn||
       !exactKeys(row.dimensionsCm,["width","height","depth"]))throw Error("Invalid measured pattern");
    const d=row.dimensionsCm, axes=[d.width,d.height,d.depth];
    if(!axes.every(n=>typeof n==="number"&&Number.isFinite(n)&&n>0&&n<=300))throw Error("Invalid measured dimensions");
    const liters=d.width*d.height*d.depth/1000;
    if(!Number.isFinite(liters)||liters<=0||liters>1000)throw Error("Invalid measured volume");
    seen.add(row.key);
    return {key:row.key,label:row.label,names:row.names.map(normalizedTitle),
      prefixes:[...row.posPrefixes],exclusions:row.excludeTerms.map(normalizedTitle),liters};
  });
}

export function measuredPattern(pos,name,patterns=[]){
  if(!validPos(pos)||typeof name!=="string")return null;
  const title=normalizedTitle(name);
  // Multi-item products need their own measured dimensions.
  if(/セット|詰合|詰め合わせ|[0-9]+(?:枚|点|組|個|pack)/.test(title))return null;
  const matches=patterns.filter(p=>p.prefixes.some(prefix=>pos.startsWith(prefix))&&
    p.names.some(n=>title.includes(n))&&!p.exclusions.some(n=>title.includes(n)));
  // Never guess when two category patterns apply to one POS.
  if(matches.length!==1)return null;
  const p=matches[0];
  return {liters:p.liters,label:"店頭実測パターン概算（"+p.label+"）",method:"store_measured_category_pattern",pattern:p.key};
}

// Use the canonical product master by exact POS, not a free-text inventory name.
// Individually verified sizes always take precedence.
export function sizeForItem(sizes,pos,patterns=[],lookup=globalThis.stockCatalogLookup){
  if(!sizes)return undefined;
  return sizes.get(pos)??(typeof lookup==="function"?measuredPattern(pos,lookup(pos),patterns):null)??undefined;
}



export function missingReason(sizes,pos){
  return sizes ? "収納寸法が不明、または外寸のみでは判定困難" : "サイズ表を確認できません";
}

export function measure(id,items,sizes,patterns=[]){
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
    const size=sizeForItem(sizes,pos,patterns);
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
