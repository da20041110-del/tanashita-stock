// Offline supplementation from verified public snapshots only.
// No store-specific input, no fetching, no assumed or fabricated axis.
import fs from "node:fs";
import assert from "node:assert/strict";
import {loadBaseline,parseVerifiedUpdates,mergeVerifiedSizes,parseStorageEstimates,mergeStorageEstimates,parseMeasuredPatterns,sizeForItem,masterColorModel,reason,flatBagDimensions,shapeExteriorDimensions,reviewedExteriorDimensions,explicitStorageDimensions,parseCatalog} from "../capacity-core.js";
const j=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const [old,latest,increment]=process.argv.slice(2).map(j);
const master=j("products.json"),oldTable=j("data/storage-estimates.json"),patterns=parseMeasuredPatterns(j("data/storage-patterns.json"));
const current=mergeStorageEstimates(mergeVerifiedSizes(await loadBaseline(async()=>new Response(fs.readFileSync("map-sizes-20261222.json"))),parseVerifiedUpdates(increment)),parseStorageEstimates(oldTable));
const observed=new Map(),table=new Map(oldTable.rows.map(x=>[x.pos,x]));
const exact=p=>typeof p==="string"&&/^\d{13}$/.test(p)&&[...p].reduce((a,n,i)=>a+Number(n)*(i%2?3:1),0)%10===0;
for(const r of [...old.rows,...latest.rows,...increment.rows]){
 if(!exact(r.pos)||!master[r.pos]||r.sourceType!=="live_page_verified_pos"||r.sourceUrl!=="https://francfranc.com/products/"+r.pos||
 typeof r.title!=="string"||!r.title.trim()||!Number.isFinite(Date.parse(r.checkedAt))||Date.parse(r.checkedAt)>Date.now())continue;
 if(!observed.has(r.pos)||Date.parse(r.checkedAt)>=Date.parse(observed.get(r.pos).checkedAt))observed.set(r.pos,r);
}
const norm=v=>String(v||"").normalize("NFKC");
function geometry(r){
 const title=norm(r.title),text=norm(r.sizeText);
 if(r.packageDims||r.method==="official_package_dimensions"||r.method==="official_folded_dimensions")return null;
 // Explicit storage case, e.g. a lunch chopstick case. No bare product-length guesses.
 if(/ランチ箸/.test(title)){
  const m=text.match(/(?:^|[\s、,])ケースサイズ\s*:\s*約?\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*mm/);
  if(m){const [w,d,h]=m.slice(1).map(Number);if([w,d,h].every(v=>v>0&&v<=500))return {kind:"case",widthMm:w,depthMm:d,heightMm:h,sourceDepthMm:d};}
 }
 // Three explicitly published axes and the original parsed dimensions must agree.
 const m=text.match(/^\s*(?:約\s*)?W\s*(\d+(?:\.\d+)?)\s*[×xX]\s*D\s*(\d+(?:\.\d+)?)\s*[×xX]\s*H\s*(\d+(?:\.\d+)?)\s*mm(?=$|[\s、,。(（])/i);
 if(!m)return null;
 const [w,d,h]=m.slice(1).map(Number),axes=[w,d,h],p=r.productDims;
 if(!axes.every(v=>v>0&&v<=600)||p?.widthMm!==w||p?.depthMm!==d||p?.heightMm!==h)return null;
 let kind=null;
 // Shape-holding decorative products. These can be named after a bag
 // or have a textile decorative component without being a foldable bag.
 if(/フラワーベース|ガラスオーナメント|セラミックオーナメント|ファブリックオーナメント|ファブリック ミニダストボックス/.test(title)&&!/セット|詰合|詰め合わせ/.test(title))kind="decor";
 // A thin folding mirror's published three-axis exterior is useful for storage.
 if(/折り(?:畳み|たたみ|畳)ミラー/.test(title)&&!/セット/.test(title)&&d<=70&&w<=350&&h<=350)kind="mirror";
 // Distinct garment body measurements establish that the leading compact
 // dimensions are not the open garment itself.
 if(/フルエプロン/.test(title)&&!/セット/.test(title)&&Math.max(...axes)<=350&&Math.min(...axes)<=50&&/着丈/.test(text)&&/身幅|身頃|幅/.test(text)&&/\d{2,3}\s*cm|\d{3,4}\s*mm/.test(text.slice(m[0].length)))kind="apron";
 // Set dimensions are accepted only where the separate component/contents
 // description identifies the first three axes as the overall exterior.
 if(/ホームカフェセット/.test(title)&&/プレート\s*:W/.test(text)&&/マグ\s*:W/.test(text)&&/フォーク\s*:W/.test(text))kind="cafe_set";
 if(/ハンドケアギフトセット|ハンドクリームギフトセット|リトルブルーム\s*ギフトセット|プチミニョン.*セット|ドゥイエ.*ハンドケア\s*セット|ホリデーシュシュ.*バスフィズ|デュオレディ.*フレグランス\s*セット/.test(title)&&/内容量|容量/.test(text)&&axes.every(v=>v>=10&&v<=400))kind="gift";
 if(/クリーニングクロス/.test(title)&&/\d+枚入り/.test(text)&&/クロス1枚のサイズ/.test(text))kind="cloth_pack";
 // Use the explicit flat geometry of a slim PC tote, never an assumed 3rd axis.
 if(/PCトート/.test(title)&&!/セット|キャリー|トラベル/.test(title)&&d<=30)kind="slim_tote";
 // Outer dimensions of the bag organizer, not contents.
 if(/バッグインバッグ/.test(title)&&!/セット|拡張|チャーム/.test(title)&&d<=120)kind="organizer";
 return kind?{kind,widthMm:w,depthMm:d,heightMm:h,sourceDepthMm:d}:null;
}
const covered=p=>sizeForItem(current,p,patterns,k=>master[k]?.name);
function knownGeometry(r){
 let d=geometry(r)??explicitStorageDimensions(r)??flatBagDimensions(r)??shapeExteriorDimensions(r)??reviewedExteriorDimensions(r);
 if(d)return d;
 const row={...r,status:"calculated",freshness:"current"};
 if(reason(row)!==null)return null;
 try{parseCatalog({version:1,targetCount:1,rows:[row]})}catch{return null}
 const a=row.storageDimensionsMm;
 if(!a||![a.widthMm,a.depthMm,a.heightMm].every(v=>Number.isFinite(v)&&v>0&&v<=1000))return null;
 return {widthMm:a.widthMm,depthMm:a.depthMm,heightMm:a.heightMm,sourceDepthMm:a.depthMm};
}
const refs=new Map(),blocked=new Set(),counts={};
function pack(pos,r,d,kind){const {kind:_,...axes}=d;return {pos,sourcePos:r.pos,sourceUrl:r.sourceUrl,sourceTitle:r.title,checkedAt:r.checkedAt,kind,...axes};}
for(const [pos,r] of observed){
 const direct=geometry(r),d=knownGeometry(r),model=masterColorModel(pos,master[pos].name);
 if(!d){if(model&&(r.productDims||r.packageDims||r.storageVolumeLiters>0))blocked.add(model.key);continue;}
 if(direct&&!covered(pos)&&!table.has(pos)){table.set(pos,pack(pos,r,direct,"archive_exact_geometry"));counts[direct.kind]=(counts[direct.kind]||0)+1;}
 if(model&&!pos.startsWith("11080")&&!/ソファ|パーソナルチェア|スツール|マットレス|シェルフ|キャビネット|ドレッサー/.test(norm(master[pos].name))&&[d.widthMm,d.heightMm,d.depthMm].every(v=>v>0&&v<=1000)){
  if(!refs.has(model.key))refs.set(model.key,[]);
  refs.get(model.key).push({r,d,color:model.color});
 }
}
let colorCount=0;
for(const [pos,p] of Object.entries(master)){
 if(covered(pos)||table.has(pos)||!exact(pos))continue;
 const model=masterColorModel(pos,p.name);if(!model||blocked.has(model.key))continue;
 const candidates=refs.get(model.key);if(!candidates?.length)continue;
 const own=observed.get(pos);if(own&&(own.productDims||own.packageDims||own.storageVolumeLiters>0))continue;
 if(new Set(candidates.map(({d})=>[d.widthMm,d.depthMm,d.heightMm].join("/"))).size!==1)continue;
 const ref=candidates.find(x=>x.r.pos!==pos&&x.color!==model.color);if(!ref)continue;
 table.set(pos,pack(pos,ref.r,{...ref.d,sourceDepthMm:ref.d.depthMm},"master_model_color"));colorCount++;
}
// A named rigid initial mug uses one mold; the exact letter suffix is the
// only variation. Require the documented A model geometry and no conflicting
// observed geometry for the target. Do not generalize to other initial goods.
const initialRef=observed.get("1101090044871");
const initialName="イニシャルマグフラワー";
const letter=name=>norm(name).replace(/\s/g,"").match(new RegExp("^"+initialName+"([A-Z])$"))?.[1];
let initialCount=0;
if(initialRef&&letter(master[initialRef.pos]?.name)==="A"&&norm(initialRef.title).replace(/\s/g,"")===initialName&&
 initialRef.method==="official_product_bounding_box"&&initialRef.productDims?.widthMm===115&&initialRef.productDims?.depthMm===87&&initialRef.productDims?.heightMm===107){
 for(const [pos,p] of Object.entries(master)){
  if(!pos.startsWith("110109")||!exact(pos)||covered(pos)||table.has(pos)||!letter(p.name)||letter(p.name)==="A")continue;
  const own=observed.get(pos);if(own&&(own.productDims||own.packageDims||own.storageVolumeLiters>0))continue;
  table.set(pos,pack(pos,initialRef,{widthMm:115,depthMm:87,heightMm:107,sourceDepthMm:87},"master_model_initial"));initialCount++;
 }
}
for(const row of oldTable.rows)assert.deepEqual(table.get(row.pos),row);
const rows=[...table.values()].sort((a,b)=>a.pos.localeCompare(b.pos));parseStorageEstimates({version:1,rows});
fs.writeFileSync("data/storage-estimates.json",'{\n  "version": 1,\n  "rows": [\n'+rows.map(x=>"    "+JSON.stringify(x)).join(",\n")+"\n  ]\n}\n");
console.log({previous:oldTable.rows.length,counts,colorCount,initialCount,total:rows.length});
