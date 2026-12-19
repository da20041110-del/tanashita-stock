import {shelves} from "./date-shelves.js";

const methods=new Map([
  ["official_package_dimensions",["published","梱包"]],
  ["official_folded_dimensions",["published","折り畳み（公表）"]],
  ["official_product_bounding_box",["approximate","外寸概算"]],
  ["estimated_folded_thickness",["estimated","折り畳み推定"]],
  ["estimated_flat_textile_thickness",["estimated","布厚推定"]]
]);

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

export async function loadSizes(request=fetch){
  const response=await request("./map-sizes-20261219.json",{
    credentials:"omit",cache:"no-store",mode:"same-origin",redirect:"error",signal:AbortSignal.timeout(8000)
  });
  if(!response.ok) throw Error("Catalog unavailable");
  const bytes=await response.arrayBuffer();
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
  if(hash!=="770b24d35b27445ff2fc1c0a94586e1cddfb3db5e8c56d72bf89d044c722f86f") throw Error("Unexpected size snapshot");
  const rows=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(rows)||rows.length!==691||rows.some(row=>!Array.isArray(row)||row.length!==3))throw Error("Invalid snapshot rows");
  const sizes=new Map();
  for(const [pos,liters,method] of rows){
    const info=methods.get(method);
    if(!validPos(pos)||sizes.has(pos)||!Number.isFinite(liters)||liters<=0||
       !info||info[0]==="estimated") throw Error("Invalid MAP size");
    sizes.set(pos,{liters,label:info[1]});
  }
  return sizes;
}

export function missingReason(sizes,pos){
  return sizes ? "収納寸法が不明、または外寸のみでは判定困難" : "サイズ表を確認できません";
}

export function measure(id,items,sizes){
  const shelf=shelves.get(id);
  if(!shelf||!Array.isArray(items)) return null;
  let total=0, known=0, used=0;
  const missing=new Set(), labels=new Set();
  for(const {pos,quantity} of items){
    if(!Number.isSafeInteger(quantity)||quantity<0) return null;
    if(!quantity) continue;
    total+=quantity;
    const size=sizes?.get(pos);
    if(!size){missing.add(pos);labels.add(missingReason(sizes,pos));continue}
    known+=quantity;
    used+=quantity*size.liters;
    labels.add(size.label);
  }
  if(!Number.isSafeInteger(total)) return null;
  if(total&&!known) used=null;
  return {shelf,total,known,used,labels:[...labels],missing:missing.size,
    percent:used===null?null:used/shelf.liters*100};
}
