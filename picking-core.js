// Pure helpers shared with Emulator and unit tests.
export const fold=s=>String(s??"").normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/\s+/g,"");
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
 const q=fold(text);if(!q)return [];
 return [...map.values()].filter(g=>mode==="name"?fold(g.name).includes(q):g.pos.includes(q)).sort((a,b)=>a.name.localeCompare(b.name,"ja"));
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
  tx.update(ref,{...itemPatch(old,action,actor,owner,needed),rev:old.rev+1,updatedAt:serverTimestamp()});
 });
}
