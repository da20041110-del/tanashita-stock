import * as sdk from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { applyStockMovement } from "./stock-service.js";
import { normalizePos, normalizeShelf, normalizeQuantity } from "./stock-core.js";

export function installStockUi(db){
 const $=id=>document.getElementById(id);
 const {collection,query,where,orderBy,limit,onSnapshot}=sdk;
 const form=$("entryForm"),message=$("entryMessage"),pendingPanel=$("pendingStockPanel");
 const pendingKey="tanashita-stock-pending-v1";
 let signedIn=false, busy=false, unsubscribe=null, productSelection=null;
 const pending=()=>{const v=localStorage.getItem(pendingKey);return v?JSON.parse(v):null};
 const renderPending=()=>{
  if(!signedIn){pendingPanel.hidden=true;return}
  try{
   const p=pending();pendingPanel.hidden=!p;
   $("retryStockButton").disabled=busy;
   if(p)$("pendingStockInfo").textContent=(p.type==="IN"?"入庫":"出庫")+" No."+p.shelfNo+" / "+p.name+" / "+p.quantity+"個 / "+p.staffName;
  }catch{pendingPanel.hidden=false;$("pendingStockInfo").textContent="登録の復元情報を読み込めません。管理者に確認してください。";$("retryStockButton").disabled=true}
 };
 const stop=()=>{if(unsubscribe){unsubscribe();unsubscribe=null}};
 const para=(value,cls="muted")=>{const p=document.createElement("p");p.className=cls;p.textContent=value;return p};
 const row=(title,details)=>{const el=document.createElement("div");el.className="stock-row";const b=document.createElement("b");b.textContent=title;const small=document.createElement("small");small.textContent=details;el.append(b,small);return el};
 function live(q,target,render){
  stop();target.replaceChildren(para("在庫データを確認しています…"));
  if(!signedIn)return;
  unsubscribe=onSnapshot(q,{includeMetadataChanges:true},snap=>{
   if(snap.metadata.fromCache){target.replaceChildren(para("通信確認中です。最新のデータが取得できるまでお待ちください。"));return}
   render(snap.docs.map(d=>d.data()));
  },err=>{target.replaceChildren(para(err.code==="permission-denied"?"在庫の利用許可が未設定です。管理者へ確認してください。":"在庫データを取得できません。通信状態を確認してください。"));});
 }
 function showShelf(){
  const target=$("shelfStock"),shelf=$("shelfQuery").value;
  stop();if(!shelf){target.replaceChildren(para("棚番号を選択してください。"));return}
  live(query(collection(db,"stock"),where("shelfNo","==",shelf)),target,items=>{
   const active=items.filter(x=>x.quantity>0).sort((a,b)=>a.name.localeCompare(b.name,"ja"));
   target.replaceChildren(para("商品 "+active.length+"種類 / 合計 "+active.reduce((n,x)=>n+x.quantity,0)+"個","stock-total"));
   if(!active.length)target.append(para("登録されている在庫はありません。"));
   for(const x of active)target.append(row(x.name+"　"+x.quantity+"個","POS "+x.pos));
  });
 }
 function showProduct(){
  const t=$("productStock");stop();
  if(!productSelection){t.replaceChildren();return}
  const {pos,name}=productSelection;
  live(query(collection(db,"stock"),where("pos","==",pos)),t,items=>{
   const active=items.filter(x=>x.quantity>0).sort((a,b)=>a.shelfNo.localeCompare(b.shelfNo));
   t.replaceChildren(para(name),para("合計 "+active.reduce((n,x)=>n+x.quantity,0)+"個","stock-total"));
   if(!active.length)t.append(para("棚下在庫はありません。"));
   for(const x of active){const el=row("No."+x.shelfNo+"　"+x.quantity+"個","棚番号から在庫を確認");const b=document.createElement("button");b.type="button";b.className="secondary-button";b.textContent="棚を見る";b.onclick=()=>{$("shelfQuery").value=x.shelfNo;window.openStockShelf?.()};el.append(b);t.append(el)}
  });
 }
 function showAll(){
  stop();const list=$("shelfList"),status=$("allStockStatus");list.replaceChildren();status.textContent="在庫を確認しています…";
  if(!signedIn)return;
  unsubscribe=onSnapshot(query(collection(db,"stock"),where("quantity",">",0)),{includeMetadataChanges:true},snap=>{
   if(snap.metadata.fromCache){list.replaceChildren();status.textContent="最新の在庫を取得しています…";return}
   const totals=new Map();for(const d of snap.docs){const x=d.data(),v=totals.get(x.shelfNo)||[0,0];v[0]++;v[1]+=x.quantity;totals.set(x.shelfNo,v)}
   list.replaceChildren();status.textContent="最新の在庫を表示中";
   for(let i=1;i<=79;i++){const shelf=String(i).padStart(2,"0"),v=totals.get(shelf)||[0,0],b=document.createElement("button");b.className="shelf-item";b.type="button";b.textContent="No."+shelf+" ・ "+v[0]+"種類 / "+v[1]+"個";b.onclick=()=>{$("shelfQuery").value=shelf;window.openStockShelf?.()};list.append(b)}
  },()=>{list.replaceChildren();status.textContent="在庫データを取得できません。利用許可・通信状態を確認してください。"});
 }
 function showHistory(){
  live(query(collection(db,"movements"),orderBy("createdAt","desc"),limit(50)),$("movementHistory"),items=>{
   const t=$("movementHistory");t.replaceChildren();
   if(!items.length)t.append(para("履歴はまだありません。"));
   for(const x of items){const date=x.createdAt?.toDate?.();const time=date?date.toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"}):"日時確認中";t.append(row((x.type==="CORRECTION"?"在庫訂正":x.type==="IN"?"入庫":"出庫")+"　No."+x.shelfNo+"　"+x.name+" × "+x.quantity,time+" / "+x.staffName+" / "+x.beforeQuantity+" → "+x.afterQuantity+"個 / POS "+x.pos))}
  });
 }
 window.onStockScreen=id=>{
  stop();renderPending();
  if(!signedIn)return;
  if(id==="shelf")showShelf();else if(id==="product")showProduct();else if(id==="all")showAll();else if(id==="history")showHistory();
 };
 window.showProductStock=(pos,name)=>{productSelection={pos,name};showProduct()};
 window.clearProductStock=()=>{productSelection=null;stop();$("productStock").replaceChildren()};
 $("shelfQuery").addEventListener("change",showShelf);
 window.addEventListener("storage",e=>{if(e.key===pendingKey)renderPending()});
 window.hasPendingStockEntry=()=>{try{return !!pending()}catch{return true}};
 function setBusy(v){
  busy=v;window.stockBusy=v;
  $("logoutButton").disabled=v;
  $("entryBackButton").disabled=v;
  $("retryStockButton").disabled=v;
  for(const field of form.querySelectorAll("button,input"))field.disabled=v;
 }
 async function submit(p){
  if(busy||!signedIn)return;
  setBusy(true);message.textContent="登録内容を保存しています…";$("pendingStockStatus").textContent="保存結果を確認しています…";
  try{
   const result=await applyStockMovement(db,p,sdk);
   localStorage.removeItem(pendingKey);
   const success=(result.duplicate?"登録済みを確認しました。":"登録しました。")+" No."+p.shelfNo+" "+p.name+" / "+result.beforeQuantity+" → "+result.afterQuantity+"個";
   message.textContent=success;$("pendingStockStatus").textContent=success;
   $("entryPos").value="";$("entryProductName").value="";form.elements.qty.value="";$("entryBarcodeMessage").textContent="";
   if(document.querySelector(".screen.active")?.id!=="entry")alert(success);
  }catch(e){
   if(e.code==="stock/rejected"){localStorage.removeItem(pendingKey);message.textContent=e.message;$("pendingStockStatus").textContent=e.message;if(document.querySelector(".screen.active")?.id!=="entry")alert(e.message)}
   else{const msg=e.code==="permission-denied"?"保存権限がありません。管理者に確認してください。":"保存結果を確認できません。通信を確認して同じ登録を再送信してください。";message.textContent=msg;$("pendingStockStatus").textContent=msg}
  }finally{setBusy(false);renderPending()}
 }
 window.submitStockEntry=async f=>{
  if(!signedIn||busy)return;
  try{
   if(pending()){message.textContent="未確認の登録を先に再確認してください。";renderPending();return}
   const pos=normalizePos($("entryPos").value),shelfNo=normalizeShelf($("entryShelf").value),quantity=normalizeQuantity(f.elements.qty.value);
   const name=window.stockCatalogLookup?.(pos);
   if(!name)throw Error("商品マスタに一致しません。POSまたは読み込み状況を確認してください。");
   const staffName=(sessionStorage.getItem("tanashitaOperator")||"").trim(),mode=f.dataset.mode;
   if(!staffName||staffName.length>30||!["in","out"].includes(mode))throw Error("利用者名または入出庫QRを確認してください。");
   const type=mode==="in"?"IN":"OUT";
   if(!confirm((type==="IN"?"入庫":"出庫")+"登録\n棚下 No."+shelfNo+"\n"+name+"\n"+quantity+"個\n登録してよいですか？"))return;
   const p={type,pos,name,shelfNo,quantity,staffName,operationId:crypto.randomUUID()};
   localStorage.setItem(pendingKey,JSON.stringify(p));renderPending();
   await submit(p);
  }catch(e){message.textContent=e.message||"登録内容を確認してください。"}
 };
 $("retryStockButton").addEventListener("click",async()=>{
  if(!signedIn||busy)return;
  try{const p=pending();if(p&&confirm("未確認の登録を同じ操作IDで再確認しますか？"))await submit(p)}
  catch(e){$("pendingStockStatus").textContent="登録の復元に失敗しました。管理者に確認してください。"}
 });
 return {signIn(){signedIn=true;renderPending()},signOut(){signedIn=false;stop();productSelection=null;pendingPanel.hidden=true;$("productStock").replaceChildren();$("shelfStock").replaceChildren();$("shelfList").replaceChildren();$("movementHistory").replaceChildren()}};
}
