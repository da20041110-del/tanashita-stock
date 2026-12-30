import * as sdk from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { applyStockMovement } from "./stock-service.js";
import { normalizePos, normalizeShelf, normalizeQuantity } from "./stock-core.js";

export function installStockUi(db,checkEntrySize=(pos,name)=>import("./capacity-ui.js?v=capacity-release").then(ui=>ui.checkEntrySize(pos,name))){
 const $=id=>document.getElementById(id);
 const {collection,query,where,orderBy,limit,onSnapshot}=sdk;
 const form=$("entryForm"),message=$("entryMessage"),pendingPanel=$("pendingStockPanel");
 const pendingKey="tanashita-stock-pending-v1";
 let signedIn=false, busy=false, unsubscribe=null, productSelection=null, entrySizeRevision=0;
 const pending=()=>{const v=localStorage.getItem(pendingKey);return v?JSON.parse(v):null};
 const renderPending=()=>{
  if(!signedIn){pendingPanel.hidden=true;return}
  try{
   const p=pending();pendingPanel.hidden=!p;
   $("retryStockButton").disabled=busy;
   if(p)$("pendingStockInfo").textContent=(p.type==="IN"?"入庫":"出庫")+" No."+p.shelfNo+" / "+p.name+" / "+p.quantity+"個 / "+p.staffName;
  }catch{pendingPanel.hidden=false;$("pendingStockInfo").textContent="登録の復元情報を読み込めません。管理者に確認してください。";$("retryStockButton").disabled=true}
 };
 // Match the complete active-stock query used by the all-shelf list.
 // A deliberate button press reads one confirmed snapshot; no polling or listener.
 let mapActive=false, capacityRequested=false, revision=0, retryAfter=0;
 const mapButton=$("loadMapCapacity");
 function clearMap(message,markUnknown=false){
  revision++;
  $("mapAsOf").textContent="";
  $("mapRetry").textContent="";
  mapButton.disabled=false;
  $("capacityMap").textContent=message;
  $("mapReading").replaceChildren();
  $("map").querySelector(".capacity-key")?.remove();

  for(const b of document.querySelectorAll(".map-shelf")){
   if(markUnknown)b.dataset.capacity="unknown";
   else delete b.dataset.capacity;
   delete b.dataset.condition;
   b.style.removeProperty("--fill");
   b.setAttribute("aria-label","棚下 No."+b.textContent+(markUnknown?" 未計測":""));
   b.removeAttribute("title");
  }
 }
 mapButton.addEventListener("click",async()=>{
  if(!signedIn||!mapActive||!$("map").classList.contains("active")||mapButton.disabled)return;
  const coolingDown=performance.now()<retryAfter;
  if(coolingDown){
   $("mapRetry").textContent="再取得は前回の操作から60秒後にできます。";
   return;
  }
  retryAfter=performance.now()+60000;capacityRequested=true;
  clearMap("在庫を確認中…");
  mapButton.disabled=true;
  const token=revision;
  const current=()=>signedIn&&mapActive&&token===revision;
  try{
   const snap=await sdk.getDocsFromServer(query(collection(db,"stock"),where("quantity",">",0)));
   if(!current())return;
   if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)throw Error("Unconfirmed snapshot");
   const items=snap.docs.map(d=>d.data());
   if(items.some(x=>!x||typeof x.shelfNo!=="string"||!/^(0[1-9]|[1-7][0-9])$/.test(x.shelfNo)||
      !Number.isSafeInteger(x.quantity)||x.quantity<=0))throw Error("Invalid inventory");
   const time=new Date().toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"});
   const ui=await import("./capacity-ui.js?v=capacity-release");
   if(!current())return;
   await ui.renderMap(items,current);
   if(current())$("mapAsOf").textContent=time+" 在庫取得時点（"+items.length+"件・在庫の自動再取得なし）";
  }catch{
   if(current())clearMap("在庫・容量を確認できず未計測です。通信状態と利用許可を確認してください。",true);
  }finally{
   if(current())mapButton.disabled=false;
  }
 });
 let liveRevision=0;
 const stop=()=>{liveRevision++;if(unsubscribe){unsubscribe();unsubscribe=null}};
 const para=(value,cls="muted")=>{const p=document.createElement("p");p.className=cls;p.textContent=value;return p};
 const row=(title,details)=>{const el=document.createElement("div");el.className="stock-row";const b=document.createElement("b");b.textContent=title;const small=document.createElement("small");small.textContent=details;el.append(b,small);return el};
 function live(q,target,render){
  stop();target.replaceChildren(para("在庫データを確認しています…"));
  if(!signedIn)return;
  const token=liveRevision;
  unsubscribe=onSnapshot(q,{includeMetadataChanges:true},snap=>{
   if(!signedIn||token!==liveRevision)return;
   if(mapActive&&capacityRequested&&snap.metadata.hasPendingWrites){target.replaceChildren(para("在庫の確定待ちです。"));return}
   if(snap.metadata.fromCache){target.replaceChildren(para("通信確認中です。最新のデータが取得できるまでお待ちください。"));return}
   render(snap.docs.map(d=>d.data()));
  },err=>{if(!signedIn||token!==liveRevision)return;target.replaceChildren(para(err.code==="permission-denied"?"在庫の利用許可が未設定です。管理者へ確認してください。":"在庫データを取得できません。通信状態を確認してください。"));});
 }
 function showShelf(){
  const target=$("shelfStock"),shelf=$("shelfQuery").value;
  stop();if(!shelf){target.replaceChildren(para("棚番号を選択してください。"));return}
  const render=items=>{
   const active=items.filter(x=>x.quantity>0).sort((a,b)=>a.name.localeCompare(b.name,"ja"));
   target.replaceChildren(para("商品 "+active.length+"種類 / 合計 "+active.reduce((n,x)=>n+x.quantity,0)+"個","stock-total"));
   if(!active.length)target.append(para("登録されている在庫はありません。"));
   for(const x of active)target.append(row(x.name+"　"+x.quantity+"個","POS "+x.pos));
   if(mapActive&&capacityRequested){
    const first=target.firstChild;
    import("./capacity-ui.js?v=capacity-release").then(ui=>{
     if(signedIn&&first===target.firstChild&&mapActive)return ui.renderShelf(target,shelf,active,()=>signedIn&&first===target.firstChild&&mapActive&&capacityRequested);
    }).catch(()=>{if(first===target.firstChild)target.append(para("容量を確認できません。"))});
   }
  };
  live(query(collection(db,"stock"),where("shelfNo","==",shelf)),target,render);
 }
 function showProduct(){
  const t=$("productStock");stop();
  if(!productSelection){t.replaceChildren();return}
  const {pos,name}=productSelection;
  live(query(collection(db,"stock"),where("pos","==",pos)),t,items=>{
   const active=items.filter(x=>x.quantity>0).sort((a,b)=>a.shelfNo.localeCompare(b.shelfNo));
   t.replaceChildren(para(name),para("合計 "+active.reduce((n,x)=>n+x.quantity,0)+"個","stock-total"));
   if(!active.length)t.append(para("棚下在庫はありません。"));
   for(const x of active){
    const el=row("No."+x.shelfNo+"　"+x.quantity+"個","棚番号から在庫を確認");
    const b=document.createElement("button");b.type="button";b.className="secondary-button";b.textContent="棚を見る";b.onclick=()=>{$("shelfQuery").value=x.shelfNo;window.openStockShelf?.()};
    const map=document.createElement("button");map.type="button";map.className="secondary-button";map.textContent="棚下マップを見る";map.onclick=()=>window.openStockMap?.(x.shelfNo);
    el.append(b,map);t.append(el)
   }
  });
 }
 function showAll(){
  stop();const list=$("shelfList"),status=$("allStockStatus"),capacity=$("allCapacityStatus");
  list.replaceChildren();capacity.textContent="";$("all").querySelector(".capacity-key")?.remove();
  status.textContent="在庫を確認しています…";
  if(!signedIn)return;
  const token=liveRevision;let snapshot=0;
  const current=()=>signedIn&&token===liveRevision&&$("all").classList.contains("active");
  unsubscribe=onSnapshot(query(collection(db,"stock"),where("quantity",">",0)),{includeMetadataChanges:true},snap=>{
   if(!current())return;
   const revision=++snapshot;
   if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){
    list.replaceChildren();capacity.textContent="";status.textContent="最新の在庫を取得しています…";return
   }
   const items=snap.docs.map(d=>d.data());
   if(items.some(x=>!x||typeof x.shelfNo!=="string"||!/^(0[1-9]|[1-7][0-9])$/.test(x.shelfNo)||!Number.isSafeInteger(x.quantity)||x.quantity<=0)){
    list.replaceChildren();capacity.textContent="";status.textContent="在庫データを確認できません。";return
   }
   const totals=new Map();for(const x of items){const v=totals.get(x.shelfNo)||[0,0];v[0]++;v[1]+=x.quantity;totals.set(x.shelfNo,v)}
   list.replaceChildren();status.textContent="最新の在庫を表示中";
   for(let i=1;i<=79;i++){
    const shelf=String(i).padStart(2,"0"),v=totals.get(shelf)||[0,0],b=document.createElement("button");
    b.className="shelf-item";b.type="button";b.dataset.shelf=shelf;
    b.textContent="No."+shelf+" ・ "+v[0]+"種類 / "+v[1]+"個";
    b.onclick=()=>{$("shelfQuery").value=shelf;window.openStockShelf?.()};list.append(b)
   }
   const fresh=()=>current()&&revision===snapshot;
   capacity.textContent="容量を確認中…";
   import("./capacity-ui.js?v=capacity-release").then(ui=>{if(fresh())return ui.renderAll(items,fresh)}).catch(()=>{if(fresh())capacity.textContent="容量を確認できません。"});
  },()=>{if(!current())return;snapshot++;list.replaceChildren();capacity.textContent="";status.textContent="在庫データを取得できません。利用許可・通信状態を確認してください。"});
 }
 function showHistory(){
  live(query(collection(db,"movements"),orderBy("createdAt","desc"),limit(50)),$("movementHistory"),items=>{
   const t=$("movementHistory");t.replaceChildren();
   if(!items.length)t.append(para("履歴はまだありません。"));
   for(const x of items){const date=x.createdAt?.toDate?.();const time=date?date.toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"}):"日時確認中";t.append(row((x.type==="CORRECTION"?"在庫訂正":x.type==="IN"?"入庫":"出庫")+"　No."+x.shelfNo+"　"+x.name+" × "+x.quantity,time+" / "+x.staffName+" / "+x.beforeQuantity+" → "+x.afterQuantity+"個 / POS "+x.pos))}
  });
 }
 function leaveMap(){
  mapActive=false;capacityRequested=false;
  $("shelf").querySelector(".capacity-key")?.remove();
  clearMap("");
 }
 window.onStockScreen=id=>{
  stop();renderPending();
  if(!signedIn)return;
  if(mapActive&&id!=="map"&&id!=="shelf")leaveMap();
  if(id==="map"){
   if(!mapActive)clearMap("容量はボタンで取得します。棚番号から個別に確認できます。");
   mapActive=true;
  }else if(id==="shelf")showShelf();else if(id==="product")showProduct();else if(id==="all")showAll();else if(id==="history")showHistory();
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
 // Only return to the scanner after a confirmed save. Keep the same shelf
 // and mode, and leave opening the camera to the next explicit tap.
 function returnToEntryBarcode(success){
  if(document.querySelector(".screen.active")?.id!=="entry")return;
  if(form.contains(document.activeElement))document.activeElement.blur();
  $("entryBarcodeMessage").textContent=success+" 次の商品のバーコードをスキャンしてください。";
  const button=$("startEntryBarcodeButton");
  const current=()=>signedIn&&!busy&&document.querySelector(".screen.active")?.id==="entry"&&
   !$("entryPos").value&&!form.elements.qty.value&&$("entryBarcodeCamera").hidden;
  requestAnimationFrame(()=>{
   if(!current())return;
   button.scrollIntoView({block:"center",behavior:"auto"});
   // Mobile keyboards can finish closing after the first scroll. Correct the
   // position once if that resize hides the button, unless a new entry starts.
   const viewport=window.visualViewport;
   if(!viewport)return;
   const cleanup=()=>viewport.removeEventListener("resize",adjust);
   const adjust=()=>{
    if(!current()||document.activeElement===$("entryPos")||document.activeElement===form.elements.qty){cleanup();return}
    const rect=button.getBoundingClientRect();
    const top=Math.max(viewport.offsetTop,document.querySelector(".topbar")?.getBoundingClientRect().bottom||0);
    if(rect.top<top||rect.bottom>viewport.offsetTop+viewport.height){
     button.scrollIntoView({block:"center",behavior:"auto"});
     cleanup();
    }
   };
   viewport.addEventListener("resize",adjust);
   setTimeout(cleanup,700);
  });
 }
 async function submit(p,quiet=false){
  if(busy||!signedIn)return;
  let confirmedMessage=null,outcome={ok:false,pending:false,message:"処理できませんでした。"};
  setBusy(true);message.textContent="登録内容を保存しています…";$("pendingStockStatus").textContent="保存結果を確認しています…";
  try{
   const result=await applyStockMovement(db,p,sdk);
   localStorage.removeItem(pendingKey);
   const success=(result.duplicate?"登録済みを確認しました。":"登録しました。")+" No."+p.shelfNo+" "+p.name+" / "+result.beforeQuantity+" → "+result.afterQuantity+"個";
   message.textContent=success;$("pendingStockStatus").textContent=success;
   outcome={ok:true,pending:false,message:success};
   if(p.origin==="picking"){
    if(!quiet)alert(success);
   }else{
    $("entryPos").value="";$("entryProductName").value="";form.elements.qty.value="";$("entryBarcodeMessage").textContent="";
    if(document.querySelector(".screen.active")?.id!=="entry")alert(success);
    else confirmedMessage=success;
   }
  }catch(e){
   if(e.code==="stock/rejected"){localStorage.removeItem(pendingKey);message.textContent=e.message;$("pendingStockStatus").textContent=e.message;outcome={ok:false,pending:false,message:e.message};if(!quiet&&document.querySelector(".screen.active")?.id!=="entry")alert(e.message)}
   else{const msg=e.code==="permission-denied"?"保存権限がありません。管理者に確認してください。":"保存結果を確認できません。通信を確認して同じ登録を再送信してください。";message.textContent=msg;$("pendingStockStatus").textContent=msg;outcome={ok:false,pending:true,message:msg}}
  }finally{setBusy(false);renderPending()}
  if(confirmedMessage){
   returnToEntryBarcode(confirmedMessage);
   const revision=++entrySizeRevision;
   const displayed=$("entryBarcodeMessage").textContent;
   if(p.type==="IN")void Promise.resolve().then(()=>checkEntrySize(p.pos,p.name)).then(status=>{
    if(!signedIn||revision!==entrySizeRevision||busy||document.querySelector(".screen.active")?.id!=="entry"||
       $("entryPos").value||form.elements.qty.value||!$("entryBarcodeCamera").hidden||
       $("entryBarcodeMessage").textContent!==displayed)return;
    const note=status==="known"?"サイズ登録済み。":status==="missing"?"サイズ未登録・優先確認対象。":"";
    if(note)$("entryBarcodeMessage").textContent=displayed+" "+note;
   }).catch(()=>{});
  }
  return outcome;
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
 // The memo dialog uses the identical transaction and persistent pending
 // operation as the QR entry screen. No memo status or stock write is inferred.
 window.submitPickingStockOut=async(input)=>{
  if(!signedIn||busy||document.querySelector(".screen.active")?.id!=="picking")return {ok:false,message:"出庫登録画面を確認してください。"};
  try{
   if(pending()){renderPending();return {ok:false,pending:true,message:"未確認の登録を先に再確認してください。"}}
   const pos=normalizePos(input.pos),shelfNo=normalizeShelf(input.shelfNo),quantity=normalizeQuantity(input.quantity);
   const name=window.stockCatalogLookup?.(pos);
   if(!name)throw Error("商品マスタに一致しません。読み込み状況を確認してください。");
   const staffName=(sessionStorage.getItem("tanashitaOperator")||"").trim();
   if(!staffName||staffName.length>30)throw Error("利用者名を確認してください。");
   if(!confirm("出庫登録\n棚下 No."+shelfNo+"\n"+name+"\n"+quantity+"個\n登録してよいですか？"))return {ok:false,cancelled:true};
   const p={type:"OUT",pos,name,shelfNo,quantity,staffName,operationId:crypto.randomUUID(),origin:"picking"};
   localStorage.setItem(pendingKey,JSON.stringify(p));renderPending();
   return await submit(p,true);
  }catch(e){return {ok:false,message:e.message||"登録内容を確認してください。"}}
 };
 $("retryStockButton").addEventListener("click",async()=>{
  if(!signedIn||busy)return;
  try{const p=pending();if(p&&confirm("未確認の登録を同じ操作IDで再確認しますか？"))await submit(p)}
  catch(e){$("pendingStockStatus").textContent="登録の復元に失敗しました。管理者に確認してください。"}
 });
 return {signIn(){signedIn=true;renderPending()},signOut(){signedIn=false;stop();leaveMap();retryAfter=0;productSelection=null;pendingPanel.hidden=true;$("productStock").replaceChildren();$("shelfStock").replaceChildren();$("shelfList").replaceChildren();$("movementHistory").replaceChildren()}};
}
