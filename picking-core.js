// Pure helpers shared with Emulator and unit tests.
export const fold=s=>String(s??"").normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/\s+/g,"");
export function nameTerms(value){
 return String(value??"").normalize("NFKC").trim().split(/\s+/u).map(fold).filter(Boolean);
}
function matchesName(name,terms){
 const normalized=fold(name);
 return terms.length>0&&terms.every(term=>normalized.includes(term));
}
export function groupStock(rows){
 const map=new Map();
 for(const row of rows){
  if(!/^[0-9]{13}$/.test(row.pos)||! /^(0[1-9]|[1-7][0-9])$/.test(row.shelfNo)||!Number.isSafeInteger(row.quantity)||row.quantity<=0)continue;
  let g=map.get(row.pos);
  if(!g){g={pos:row.pos,name:row.name,places:[],total:0};map.set(row.pos,g)}
  g.places.push({shelf:row.shelfNo,quantity:row.quantity});g.total+=row.quantity;
 }
 for(const g of map.values())g.places.sort((a,b)=>a.shelf.localeCompare(b.shelf));
 return map;
}
export function findProducts(map,text,mode){
 const q=fold(text),terms=nameTerms(text);if(!q)return [];
 return [...map.values()].filter(g=>mode==="name"?matchesName(g.name,terms):g.pos.includes(q)).sort((a,b)=>a.name.localeCompare(b.name,"ja"));
}
export function itemPatch(item,action,actor,owner,needed){
 const clear={state:"todo",worker:"",owner:""};
 if(action==="claim"&&item.state==="todo")return {state:"working",worker:actor,owner};
 if(action==="done"&&(item.state==="todo"||item.state==="working"&&item.owner===owner))return {state:"done",worker:actor,owner};
 if(action==="release"&&item.state==="working")return clear;
 if(action==="undo"&&item.state==="done")return clear;
 if(action==="quantity"&&item.state==="todo"&&Number.isInteger(needed)&&needed>=1&&needed<=9999)return {needed};
 throw Error("作業状態が変更されました。最新の表示を確認してください。");
}
export async function changeItem(db,sdk,memoId,item,action,actor,owner,needed){
 const {doc,runTransaction,serverTimestamp}=sdk;
 return runTransaction(db,async tx=>{
  const m=doc(db,"pickingMemos",memoId),ref=doc(db,"pickingMemos",memoId,"items",item.pos);
  const [ms,is]=await Promise.all([tx.get(m),tx.get(ref)]);
  if(!ms.exists()||ms.data().archived||!is.exists()||is.data().rev!==item.rev)throw Error("他のスタッフが更新しました。最新の表示を確認してください。");
  const old=is.data();
  if(action==="delete"){if(old.state!=="todo")throw Error("未着手の商品だけ削除できます。");tx.delete(ref);return}
  const patch=itemPatch(old,action,actor,owner,needed);
  const changed={...old,...patch,rev:old.rev+1};
  tx.update(ref,{...patch,rev:changed.rev,updatedAt:serverTimestamp()});
  return changed;
 });
}

export function parseCurrentCatalog(data,now=Date.now()){
 const checked=Date.parse(data?.checkedAt),source=Date.parse(data?.catalogGeneratedAt);
 const listing=Date.parse(data?.listingCheckedAt);
 const freshSource=data?.version===1?now-source<=96*3600000:
  data?.version===2&&Number.isFinite(listing)&&listing<=checked+300000&&now-listing<=72*3600000;
 if(!freshSource||!Number.isFinite(checked)||!Number.isFinite(source)||checked>now+300000||source>checked+300000||now-checked>72*3600000||!data.products||typeof data.products!=="object"||Array.isArray(data.products))throw Error("Current catalog unavailable");
 const map=new Map();
 for(const [pos,name] of Object.entries(data.products)){
  if(!/^[0-9]{13}$/.test(pos)||typeof name!=="string"||!name.trim()||name.length>120)throw Error("Invalid catalog row");
  map.set(pos,name);
 }
 if(!map.size)throw Error("Empty catalog");
 return map;
}
// Search within the sign, so unrelated prices and prose do not dilute a name match.
const popVariant=/\s+(?:ピンク|ブルー|ホワイト|ブラック|グレー|グリーン|ベージュ|イエロー|レッド|アイボリー|ネイビー|パープル|ブラウン|pink|blue|white|black|gray|green|beige|red|navy|[sml]|xl)$/iu;
function popText(value){
 return fold(value).replace(/[^\p{L}\p{N}ー]/gu,"");
}
const popColors=new Set("ピンク ブルー ホワイト ブラック グレー グリーン ベージュ イエロー レッド アイボリー ネイビー パープル ブラウン ピンクゴールド シャイニー pink blue white black gray green beige red navy".split(" ").map(popText));
function almostContains(text,name){
 // With one substitution, insertion or deletion, one of the two halves is exact.
 const middle=Math.floor(name.length/2);
 for(const [anchor,offset] of [[name.slice(0,middle),0],[name.slice(middle),middle]]){
  for(let at=text.indexOf(anchor);at>=0;at=text.indexOf(anchor,at+1)){
   for(let start=Math.max(0,at-offset-1);start<=at-offset+1;start++){
    let i=0;
    while(i<name.length&&name[i]===text[start+i])i++;
    if(i===name.length)return true;
    const rest=name.slice(i+1);
    if(text.startsWith(rest,start+i)||text.startsWith(rest,start+i+1)||text.startsWith(name.slice(i),start+i+1))return true;
   }
  }
 }
 return false;
}
export function pickingCandidates({stock,current,lookup,query,mode}){
 const q=fold(query);
 if(!q)return [];
 if(mode==="pop"){
  const lines=String(query).slice(0,800).normalize("NFKC").replace(/(?:[¥￥]\s*[\d,]+|[\d,]+\s*円|税込|税抜|\bSALE\b)/gi," ").split(/\n/).map(line=>popText(line.replace(/(?:^|\s)[ー―－_]{2,}(?=\s|$)/gu," "))).filter(Boolean);
  const text=lines.join("");
  if(!text)return [];
  const fragments=[...new Set(lines.filter(line=>line.length>=2&&line.length<=80&&!/^\d+$/.test(line)))].slice(0,16);
  const names=new Map(current);
  for(const [pos,row] of stock)if(!names.has(pos))names.set(pos,row.name);
  const matches=[];
  for(const [pos,name] of names){
   const full=popText(name),base=popText(name.replace(popVariant,""));
   if(base.length<2||/^\d+$/.test(base))continue;
   const words=name.replace(popVariant,"").normalize("NFKC").trim().split(/\s+/u).map(popText);
   let score=0;
   // A short standalone name must account for the entire cleaned query.
   // A lone category line beside another label cannot establish that label's series.
   const isolatedCategory=words.length===1&&fragments.includes(base)&&lines.some(f=>f!==base&&f.length<=3&&!popColors.has(f));
   const identifiable=base.length>=4&&!isolatedCategory||text===base||text===full;
   if(identifiable&&text.includes(full))score=100+Math.min(20,full.length);
   else if(identifiable&&text.includes(base))score=80+Math.min(18,base.length);
   else if(words.length===1&&base.length>=8&&!/\d/.test(base)&&text.includes(base.slice(0,3))&&almostContains(text,base))score=60;
   else if(words.length>=2&&words[0].length>=2&&(fragments.includes(words[0])||text.startsWith(words[0]))){
    const series=words[0],types=words.slice(1).filter(w=>!popColors.has(w)&&!/^([a-z]{1,3}|[0-9]+)$/i.test(w));
    const possible=fragments.includes(series)?fragments:[text.slice(series.length)];
    const labels=possible.filter(f=>f!==series&&f.length>=3&&!/\d/.test(f)&&!popColors.has(f));
    if(labels.some(label=>types.some(type=>(type===label||label.length>=4&&type.endsWith(label)))))score=72;
    // Permit one extra OCR glyph in a type only after an exact, separate series line.
    else if(labels.some(label=>{
     if(label.length<5||label.length>24)return false;
     for(let i=0;i<label.length;i++){
      const repaired=label.slice(0,i)+label.slice(i+1);
      if(types.some(type=>type.endsWith(repaired)))return true;
     }
     return false;
    }))score=62;
   }
   if(score){const row=stock.get(pos);matches.push({pos,name,score,total:row?.total||0,places:row?.places||[]})}
  }
  return matches.sort((a,b)=>b.score-a.score||b.total-a.total||a.pos.localeCompare(b.pos));
 }
 if(mode!=="name"){
  if(!/^[0-9]{13}$/.test(q))return [];
  const s=stock.get(q),name=lookup(q)||s?.name;
  return name?[{pos:q,name,places:s?.places||[],total:s?.total||0}]:[];
 }
 const terms=nameTerms(query);
 const found=new Map();
 for(const g of stock.values())if(matchesName(g.name,terms))found.set(g.pos,g);
 for(const [pos,name] of current){
  if(found.has(pos)||!matchesName(name,terms))continue;
  const s=stock.get(pos);
  found.set(pos,{pos,name,places:s?.places||[],total:s?.total||0});
 }
 return [...found.values()].sort((a,b)=>Number(b.total>0)-Number(a.total>0)||a.name.localeCompare(b.name,"ja")||a.pos.localeCompare(b.pos));
}

export function parseNeeded(value){
 const s=String(value??"").normalize("NFKC").trim();
 const n=Number(s);
 if(!/^\d+$/.test(s)||!Number.isSafeInteger(n)||n<1||n>9999)throw Error("必要個数は1〜9999個で入力してください。");
 return n;
}
export async function addPickingItem(db,sdk,memoId,product,quantity){
 const needed=parseNeeded(quantity);
 const pos=product?.pos,name=String(product?.name??"").trim();
 if(!/^\d{13}$/.test(pos||"")||!name||name.length>120)throw Error("商品情報を確認してください。");
 const {doc,runTransaction,serverTimestamp}=sdk;
 return runTransaction(db,async tx=>{
  const parent=doc(db,"pickingMemos",memoId),ref=doc(db,"pickingMemos",memoId,"items",pos);
  const [m,i]=await Promise.all([tx.get(parent),tx.get(ref)]);
  if(!m.exists()||m.data().archived)throw Error("メモが削除されました。");
  if(i.exists())throw Error("この商品は登録済みです。リストから必要個数を変更してください。");
  tx.set(ref,{pos,name,needed,state:"todo",worker:"",owner:"",rev:0,updatedAt:serverTimestamp()});
  tx.update(parent,{rev:m.data().rev+1,updatedAt:serverTimestamp()});
  return {pos,name,needed,state:"todo",worker:"",owner:"",rev:0};
 });
}

export function singlePickingCandidate(matches,registered,query,mode){
 if(!fold(query)||matches.length!==1||registered.some(i=>i.pos===matches[0].pos)||registered.length>=200)return null;
 if(mode!=="name"&&!/^\d{13}$/.test(fold(query)))return null;
 return matches[0];
}

/** Position the quantity form in the visible area, not behind the keyboard or header. */
export function quantityScrollDelta(form,viewport,headerBottom=0){
 const top=Math.max(viewport.top,headerBottom),bottom=viewport.top+viewport.height;
 if(!Number.isFinite(top)||!Number.isFinite(bottom)||bottom<=top)return 0;
 return form.top+form.height/2-(top+bottom)/2;
}

/** Keypad starts at 1; the first digit replaces that default. */
export function pickingQuantityKey(value,key,replace=false){
 const s=String(value??"");
 if(key==="clear")return "";
 if(key==="backspace")return replace?"":s.slice(0,-1);
 if(!/^\d$/.test(key))return s;
 const next=(replace?"":s)+key;
 return next.replace(/^0+(?=\d)/,"").slice(0,4);
}

/** A check is immediately previewed locally, but only server confirmation commits it. */
export function previewPickingCheck(item,checked,actor,owner){
 const patch=itemPatch(item,checked?"done":"undo",actor,owner);
 return {...item,...patch,rev:item.rev+1};
}
export function visiblePickingCheck(item,pending){
 return pending&&item.rev<pending.preview.rev?{...item,...pending.preview}:item;
}
export function pickingCheckAcknowledged(item,pending){
 return pending?.confirmed===true&&(!item||item.rev>=pending.preview.rev);
}

/** Transaction completion is enough to unlock the row. Never regress to a
 * stale listener revision while awaiting the next shared snapshot. */
export function acceptPickingCommit(items,commits,changed){
 const current=items.find(i=>i.pos===changed.pos);
 if(!current||current.rev>=changed.rev)return items;
 commits.set(changed.pos,changed);
 return items.map(i=>i.pos===changed.pos?changed:i);
}
export function reconcilePickingSnapshot(rows,commits,fromCache=false){
 const seen=new Set();
 const result=rows.map(row=>{
  seen.add(row.pos);
  const committed=commits.get(row.pos);
  if(!committed)return row;
  if(row.rev<committed.rev)return committed;
  if(!fromCache)commits.delete(row.pos);
  return row;
 });
 // A server snapshot that omits a row may mean another user deleted it.
 if(!fromCache)for(const pos of commits.keys())if(!seen.has(pos))commits.delete(pos);
 return result;
}
