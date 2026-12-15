import * as sdk from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {groupStock,parseCurrentCatalog,pickingCandidates,changeItem,parseNeeded,addPickingItem,singlePickingCandidate,pickingQuantityKey,previewPickingCheck,visiblePickingCheck,acceptPickingCommit,reconcilePickingSnapshot} from "./picking-core.js?v=pick11";
const {collection,doc,query,where,limit,onSnapshot,runTransaction,serverTimestamp}=sdk;
export function installPickingUi(db){
 const $=id=>document.getElementById(id),screen=$("picking"),status=$("pickStatus");
 const list=$("pickList"),detail=$("pickDetail"),itemsEl=$("pickItems"),results=$("pickResults");
 const searchInputs={name:$("pickQuery"),pos:$("pickPosQuery"),barcode:$("pickBarcodeQuery")};
 let search=searchInputs.name;
 let active=false,authenticated=false,generation=0,selected=null,memo=null,items=[],stock=new Map(),stockReady=false,itemsReady=false,memoReady=false,listReady=false,busy=false,mode="name",unsubs=[],detailUnsubs=[],stockUnsub=null;
 const checks=new Map(),checkErrors=new Map(),committedChecks=new Map();
 const hasSavingChecks=()=>checks.size>0;
 const syncBusy=()=>{window.pickingBusy=busy||hasSavingChecks()};
 let pendingProduct=null,autoTimer=0,autoKey="",suppressedKey="",composing=false,replaceQuantity=true;
 const searchKey=()=>mode+"|"+search.value;
 function cancelAuto(){clearTimeout(autoTimer);autoTimer=0;autoKey=""}
 const addForm=$("pickAddForm"),quantity=$("pickAddQty"),addMessage=$("pickAddMessage"),quantityDialog=$("pickQtyDialog");
 function clearSelection(){
  cancelAuto();pendingProduct=null;addForm.hidden=true;quantity.value="1";replaceQuantity=true;addMessage.textContent="";
  if(quantityDialog.open)quantityDialog.close();
 }
 function applyQuantityKey(key){
  if(busy||!pendingProduct||!quantityDialog.open)return;
  quantity.value=pickingQuantityKey(quantity.value,key,replaceQuantity);
  replaceQuantity=false;addMessage.textContent="";
 }
 for(const key of quantityDialog.querySelectorAll("[data-pick-digit]"))key.onclick=()=>applyQuantityKey(key.dataset.pickDigit);
 quantityDialog.addEventListener("cancel",event=>{event.preventDefault();if(!busy){suppressedKey=searchKey();clearSelection();renderSearch()}});
 quantityDialog.addEventListener("keydown",event=>{
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  if(/^\d$/.test(event.key)||event.key==="Backspace"||event.key==="Delete"){
   event.preventDefault();applyQuantityKey(event.key==="Backspace"?"backspace":event.key==="Delete"?"clear":event.key);
  }
 });
 function updateMode(){
  $("pickScanPanel").hidden=mode!=="barcode";
  for(const [key,input] of Object.entries(searchInputs)){
   input.parentElement.hidden=key!==mode;
  }
  search=searchInputs[mode];
  for(const x of screen.querySelectorAll("[data-pick-mode]"))x.classList.toggle("active",x.dataset.pickMode===mode);
 }
 const actor=()=>String(sessionStorage.getItem("tanashitaOperator")||"").trim();
 let current=new Map(),currentStatus="idle",currentPromise=null;
 const owner=crypto.randomUUID();
 function loadCurrent(){
  if(currentPromise)return currentPromise;
  currentStatus="loading";
  currentPromise=fetch("./picking-current.json",{cache:"no-store",signal:AbortSignal.timeout(15000)}).then(r=>{if(!r.ok)throw Error("Catalog unavailable");return r.json()}).then(data=>{current=parseCurrentCatalog(data);currentStatus="ready"}).catch(()=>{current=new Map();currentStatus="error"}).finally(()=>{currentPromise=null;if(live())renderSearch()});return currentPromise;
 }
 const live=()=>active&&authenticated&&!!actor();
 const text=(tag,value,cls)=>{const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el};
 const button=(label,fn,disabled=false)=>{const el=text("button",label,"secondary-button");el.type="button";el.disabled=disabled;el.onclick=fn;return el};
 const fail=err=>{status.textContent=err?.code==="permission-denied"?"品出しメモの利用許可を管理者に確認してください。":err?.code?"通信を確認し、保存結果を再確認してください。":err?.message||"処理できませんでした。"};
 const checkWritable=()=>live()&&memoReady&&itemsReady&&memo&&!memo.archived&&!busy;
 const writable=()=>checkWritable()&&!hasSavingChecks();
 const setStatus=s=>status.textContent=s;
 function stopDetail(){
  detailUnsubs.forEach(fn=>fn());detailUnsubs=[];stockUnsub?.();stockUnsub=null;
  $("pickMemoLocation").hidden=true;$("pickMemoLocation").textContent="";
  selected=null;memo=null;items=[];checks.clear();checkErrors.clear();committedChecks.clear();syncBusy();stock=new Map();stockReady=false;itemsReady=false;memoReady=false;
  window.stopPickingBarcode?.();clearSelection();$("pickAddFeedback").textContent="";detail.hidden=true;list.hidden=false;
 }
 function stop(){generation++;active=false;unsubs.forEach(fn=>fn());unsubs=[];stopDetail();listReady=false;results.replaceChildren();itemsEl.replaceChildren();}
 async function work(fn){
  if(!live()||busy||hasSavingChecks())return false;const g=generation;busy=true;syncBusy();renderItems();renderSearch();setStatus("保存中…");
  try{await fn();if(g===generation&&live())setStatus("保存しました");return true}
  catch(err){if(g===generation&&live())fail(err);return false}
  finally{busy=false;syncBusy();if(g===generation&&live()){renderItems();renderSearch()}}
 }
 function listenList(){
  unsubs.forEach(fn=>fn());unsubs=[];listReady=false;$("pickSaved").replaceChildren(text("p","共有メモを確認中…","muted"));
  const g=generation;
  unsubs.push(onSnapshot(query(collection(db,"pickingMemos"),where("archived","==",false),limit(101)),{includeMetadataChanges:true},snap=>{
   if(g!==generation||!live())return;
   const out=$("pickSaved");out.replaceChildren();listReady=!snap.metadata.fromCache;
   if(!listReady){out.append(text("p","通信確認中…","muted"));return}
   const docs=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0));
   if(!docs.length)out.append(text("p","保存済みメモはありません。","muted"));
   for(const m of docs.slice(0,100)){
    const entry=button(m.title+"　（"+m.createdBy+"）",()=>openMemo(m.id),busy);
    if(m.pickingLocation)entry.append(text("span","品出し場所："+m.pickingLocation,"pick-list-location"));
    out.append(entry);
   }
   if(docs.length>100)out.append(text("p","100件まで表示しています。不要なメモを整理してください。","muted"));
  },err=>{listReady=false;fail(err)}));
 }
 function openMemo(id){
  if(!live()||busy)return;stopDetail();selected=id;list.hidden=true;detail.hidden=false;suppressedKey="";composing=false;mode="name";updateMode();search.value="";$("pickTitleEdit").value="";$("pickMemoHeading").textContent="読み込み中…";itemsEl.replaceChildren();results.replaceChildren();setStatus("");
  const g=generation,valid=()=>live()&&g===generation&&selected===id;
  detailUnsubs.push(onSnapshot(doc(db,"pickingMemos",id),{includeMetadataChanges:true},snap=>{
   if(!valid())return;memoReady=!snap.metadata.fromCache&&snap.exists();memo=snap.exists()?snap.data():null;
   if(memoReady&&memo.archived){stopDetail();listenList();setStatus("このメモは削除されました。");return}
   $("pickMemoHeading").textContent=memo?.title||"メモを確認できません";
   const location=$("pickMemoLocation");
   location.hidden=!memo?.pickingLocation;
   location.textContent=memo?.pickingLocation?"品出し場所："+memo.pickingLocation:"";
   if(document.activeElement!==$("pickTitleEdit"))$("pickTitleEdit").value=memo?.title||"";
   renderItems();renderSearch();
  },err=>{memoReady=false;fail(err);renderItems();renderSearch()}));
  detailUnsubs.push(onSnapshot(query(collection(db,"pickingMemos",id,"items"),limit(201)),{includeMetadataChanges:true},snap=>{
   if(!valid())return;itemsReady=!snap.metadata.fromCache&&snap.size<=200;items=reconcilePickingSnapshot(snap.docs.map(d=>d.data()),committedChecks,snap.metadata.fromCache);if(snap.size>200)setStatus("商品数が上限を超えています。管理者へ確認してください。");renderItems();renderSearch();
  },err=>{itemsReady=false;fail(err);renderItems();renderSearch()}));
  stockUnsub=onSnapshot(query(collection(db,"stock"),where("quantity",">",0),limit(3001)),{includeMetadataChanges:true},snap=>{
   if(!valid())return;stockReady=!snap.metadata.fromCache&&snap.size<=3000;stock=stockReady?groupStock(snap.docs.map(d=>d.data())):new Map();
   $("pickStockStatus").textContent=snap.size>3000?"在庫検索上限を超えています。管理者に確認してください。":stockReady?"最新の棚下在庫を表示中":"在庫の通信確認中…";
   renderItems();renderSearch();
  },err=>{stockReady=false;fail(err);renderItems();renderSearch()});
 }
 function renderSearch(){
  results.replaceChildren();
  $("pickMatches").textContent="";
  const canAdd=!!pendingProduct&&writable()&&stockReady&&items.length<200&&!items.some(i=>i.pos===pendingProduct.pos);
  $("pickAddSubmit").disabled=!canAdd;quantity.disabled=busy;for(const key of quantityDialog.querySelectorAll("[data-pick-digit]"))key.disabled=busy;$("pickAddCancel").disabled=busy;for(const input of Object.values(searchInputs))input.disabled=busy;
  for(const b of screen.querySelectorAll("[data-pick-mode]"))b.disabled=busy||(b.dataset.pickMode==="barcode"&&(!writable()||!stockReady));
  if(pendingProduct&&!busy&&items.some(i=>i.pos===pendingProduct.pos))addMessage.textContent="この商品は登録済みです。リストから必要個数を変更してください。";
  if(!selected||!stockReady||!writable()){cancelAuto();return;}
  $("pickCatalogStatus").textContent=mode==="name"?(currentStatus==="ready"?"公式掲載商品＋棚下在庫を検索":"公式掲載リスト"+(currentStatus==="loading"?"確認中":"取得不可")+"。棚下在庫のみ表示中。POS検索も利用できます。"):"13桁のPOSで商品マスタを検索します。";
  const matches=pickingCandidates({stock,current,lookup:pos=>window.stockCatalogLookup?.(pos),query:search.value,mode});
  $("pickMatches").textContent=search.value.trim()?matches.length+"件":"";
  const only=singlePickingCandidate(matches,items,search.value,mode),key=searchKey();
  if(only&&!pendingProduct&&!composing&&suppressedKey!==key&&(mode!=="name"||currentStatus!=="loading")){
   if(autoKey!==key){cancelAuto();autoKey=key;autoTimer=setTimeout(()=>{autoTimer=0;autoKey="";if(!writable()||!stockReady||pendingProduct||composing||searchKey()!==key||suppressedKey===key)return;const fresh=pickingCandidates({stock,current,lookup:pos=>window.stockCatalogLookup?.(pos),query:search.value,mode});const p=singlePickingCandidate(fresh,items,search.value,mode);if(p)selectForAdd(p)},mode==="name"?450:0)}
  }else cancelAuto();
  for(const p of matches.slice(0,50)){
   const el=button(p.name+" / "+(p.total>0?"棚下在庫 "+p.total+"個":"棚下在庫なし"),()=>selectForAdd(p),items.some(i=>i.pos===p.pos)||busy||items.length>=200);results.append(el);
  }
 }
 function selectForAdd(p){
  if(!writable()||!stockReady||items.length>=200||items.some(i=>i.pos===p.pos))return;
  cancelAuto();pendingProduct=p;$("pickAddName").textContent=p.name;$("pickAddPos").textContent="POS "+p.pos;
  quantity.value="1";replaceQuantity=true;addMessage.textContent="";$("pickAddFeedback").textContent="";addForm.hidden=false;
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  renderSearch();if(!quantityDialog.open)quantityDialog.showModal();
 }
 addForm.addEventListener("submit",async event=>{
  event.preventDefault();
  if(!pendingProduct||!writable()||!stockReady||items.length>=200)return;
  const p=pendingProduct,id=selected;let needed;
  try{needed=parseNeeded(quantity.value)}catch(e){addMessage.textContent=e.message;return}
  addMessage.textContent="保存中…";
  const ok=await work(()=>addPickingItem(db,sdk,id,p,needed));
  if(!live()||selected!==id)return;
  if(!ok){addMessage.textContent=status.textContent;return}
  suppressedKey=searchKey();clearSelection();
  $("pickAddFeedback").textContent=p.name+" × "+needed+"個を追加しました。次の商品を選んでください。";
  if(mode!=="name")search.value="";
  renderSearch();renderItems();
 });
 $("pickAddCancel").onclick=()=>{suppressedKey=searchKey();clearSelection();renderSearch()};
 function change(i,a,n){if(!writable()||checks.has(i.pos))return;const id=selected;void work(()=>changeItem(db,sdk,id,i,a,actor(),owner,n))}
 async function toggleCheck(pos,checked){
  if(!checkWritable()||checks.has(pos)){renderItems();return}
  const i=items.find(row=>row.pos===pos);
  if(!i)return;
  let preview;try{preview=previewPickingCheck(i,checked,actor(),owner)}catch(e){checkErrors.set(pos,e.message);renderItems();return}
  const id=selected,g=generation,entry={preview};
  checks.set(pos,entry);checkErrors.delete(pos);syncBusy();renderItems();renderSearch();
  try{
   const committed=await changeItem(db,sdk,id,i,checked?"done":"undo",actor(),owner);
   if(g!==generation||selected!==id||checks.get(pos)!==entry)return;
   items=acceptPickingCommit(items,committedChecks,committed);
   checks.delete(pos);
   if(!checkErrors.size&&!hasSavingChecks())setStatus("保存しました");
  }catch(e){
   if(g!==generation||selected!==id||checks.get(pos)!==entry)return;
   checks.delete(pos);
   const message=e?.code?"保存できませんでした。通信を確認して再度チェックしてください。":e?.message||"保存できませんでした。";
   checkErrors.set(pos,message);setStatus(message);
  }finally{
   syncBusy();
   if(g===generation&&selected===id&&live()){renderItems();renderSearch()}
  }
 }
 function renderItems(){
  if(!selected)return;
  const enabled=writable(),checkEnabled=checkWritable();
  for(const b of screen.querySelectorAll("[data-pick-mode]"))if(b.dataset.pickMode==="barcode")b.disabled=!enabled||!stockReady;
  $("pickTitleSave").disabled=!enabled;$("pickArchive").disabled=!enabled;
  $("pickArchive").textContent="メモを削除";
  $("pickSearchBlock").hidden=!!memo?.archived;
  const shown=items.map(i=>visiblePickingCheck(i,checks.get(i.pos)));
  const total=shown.length,done=shown.filter(i=>i.state==="done").length;
  $("pickProgress").textContent=done+" / "+total+"商品 完了"+(hasSavingChecks()?"（保存中）":"");
  $("pickProgressBar").value=total?done/total:0;
  if(!itemsReady){itemsEl.replaceChildren(text("p","共有データの通信確認中…","muted"));return}
  const order=$("pickSort").value,visible=shown.filter(i=>!$("pickUnfinished").checked||i.state!=="done"||checks.has(i.pos));
  visible.sort((a,b)=>order==="shelf"?(stock.get(a.pos)?.places[0]?.shelf||"99").localeCompare(stock.get(b.pos)?.places[0]?.shelf||"99")||a.name.localeCompare(b.name,"ja"):a.name.localeCompare(b.name,"ja"));
  const oldCards=new Map([...itemsEl.children].filter(el=>el.dataset.pos).map(el=>[el.dataset.pos,el]));
  const wanted=[];
  for(const i of visible){
   const pending=checks.get(i.pos),g=stock.get(i.pos),error=checkErrors.get(i.pos)||"";
   const disabled=!checkEnabled||!!pending||(i.state==="working"&&i.owner!==owner);
   const rowEnabled=enabled&&!pending;
   const signature=JSON.stringify([i,g,stockReady,disabled,!!pending,error]);
   const existing=oldCards.get(i.pos);
   if(existing?.dataset.signature===signature){for(const b of existing.querySelectorAll("button"))b.disabled=!rowEnabled;wanted.push(existing);continue}
   const card=text("div","","stock-row pick-item"),label=text("label","","pick-check pick-item-check"),cb=document.createElement("input");
   card.dataset.pos=i.pos;card.dataset.signature=signature;card.classList.toggle("pick-done",i.state==="done");
   cb.type="checkbox";cb.checked=i.state==="done";cb.disabled=disabled;cb.onchange=()=>void toggleCheck(i.pos,cb.checked);
   label.append(cb,text("b",i.name));card.append(label,text("p","必要 "+i.needed+"個","pick-needed"),text("small","POS "+i.pos));
   if(pending)card.append(text("p","保存中…","pick-check-saving"));
   if(error)card.append(text("p",error,"pick-short"));
   if(stockReady){
    if(g)for(const p of g.places)card.append(text("div","棚下 No."+p.shelf+"　"+p.quantity+"個"));
    else card.append(text("div","現在の棚下在庫なし"));
    if(i.state!=="done"&&(g?.total||0)<i.needed)card.append(text("p","在庫不足： "+(i.needed-(g?.total||0))+"個","pick-short"));
   }else card.append(text("small","最新在庫を確認できません"));
   if(i.state!=="todo")card.append(text("p",(i.state==="done"?"完了：":"品出し中：")+i.worker,"pick-state"));
   if(i.state==="todo"){
    card.append(button("品出しを開始する",()=>change(i,"claim"),!rowEnabled),button("必要個数を変更",()=>{const s=prompt("必要個数",String(i.needed));if(s!==null&&/^[0-9]+$/.test(s.trim()))change(i,"quantity",Number(s));},!rowEnabled),button("商品を削除",()=>{if(confirm(i.name+" を削除しますか？"))change(i,"delete")},!rowEnabled));
   }else if(i.state==="working")card.append(button("担当を解除",()=>{if(confirm("品出し中の担当を解除しますか？"))change(i,"release")},!rowEnabled));
   wanted.push(card);
  }
  if(!wanted.length){itemsEl.replaceChildren(text("p","表示する商品はありません。","muted"));return}
  const keep=new Set(wanted);
  for(const el of [...itemsEl.children])if(!keep.has(el))el.remove();
  wanted.forEach((el,index)=>{if(itemsEl.children[index]!==el)itemsEl.insertBefore(el,itemsEl.children[index]||null)});
 }
 $("pickNewTitle").addEventListener("keydown",event=>{
  if(event.key==="Enter"&&!event.isComposing&&event.keyCode!==229){
   event.preventDefault();$("pickNewLocation").focus();
  }
 });
 $("pickNew").onclick=()=>{
  if(!listReady||busy)return;
  const title=$("pickNewTitle").value.trim(),pickingLocation=$("pickNewLocation").value.trim();
  if(!title||title.length>80){setStatus("タイトルを1〜80文字で入力してください。");return}
  if(pickingLocation.length>500){setStatus("品出し場所は500文字以内で入力してください。");return}
  const id=crypto.randomUUID();
  void work(()=>runTransaction(db,async tx=>{
   const data={title,createdBy:actor(),createdAt:serverTimestamp(),updatedAt:serverTimestamp(),archived:false,rev:0};
   if(pickingLocation)data.pickingLocation=pickingLocation;
   tx.set(doc(db,"pickingMemos",id),data);
  })).then(ok=>{
   if(ok&&live()){$("pickNewTitle").value="";$("pickNewLocation").value="";openMemo(id)}
  });
 };
 $("pickBackList").onclick=()=>{if(!busy&&!hasSavingChecks()){stopDetail();listenList()}};
 function updateMemo(patch){if(!memoReady||!itemsReady||!memo||memo.archived||busy)return;const id=selected,rev=memo.rev;return work(()=>runTransaction(db,async tx=>{const ref=doc(db,"pickingMemos",id),s=await tx.get(ref);if(!s.exists()||s.data().archived||s.data().rev!==rev)throw Error("別のスタッフが更新しました。再確認してください。");tx.update(ref,{...patch,rev:rev+1,updatedAt:serverTimestamp()})}))}
 $("pickTitleSave").onclick=()=>{const title=$("pickTitleEdit").value.trim();if(writable()&&title&&title.length<=80)updateMemo({title})};
 $("pickArchive").onclick=async()=>{if(!writable())return;if(!confirm("「"+memo.title+"」を削除しますか？ 全スタッフの一覧から消えます。棚下在庫・入出庫履歴は変わりません。"))return;const ok=await updateMemo({archived:true});if(ok&&live()){if(selected){stopDetail();listenList()}setStatus("メモを削除しました。")}};
 window.addEventListener("stock-catalog-ready",()=>{if(live())renderSearch()});
 for(const input of [searchInputs.name,searchInputs.pos]){
  input.addEventListener("input",()=>{if(input!==search)return;suppressedKey="";clearSelection();$("pickAddFeedback").textContent="";renderSearch()});
  input.addEventListener("compositionstart",()=>{if(input===search){composing=true;cancelAuto()}});
  input.addEventListener("compositionend",()=>{if(input===search){composing=false;renderSearch()}});
 }
 $("pickSort").onchange=renderItems;$("pickUnfinished").onchange=renderItems;
 for(const b of screen.querySelectorAll("[data-pick-mode]"))b.onclick=()=>{
  if(busy)return;
  // iOS retains the keyboard layout while the same input stays focused.
  // Blur the previous field, reveal a different input with a fixed inputmode,
  // then focus it synchronously within the tap gesture.
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  mode=b.dataset.pickMode;suppressedKey="";composing=false;window.stopPickingBarcode?.();clearSelection();
  $("pickAddFeedback").textContent="";$("pickScanMessage").textContent="";
  updateMode();search.value="";renderSearch();
  if(mode!=="barcode")search.focus();else window.startPickingBarcode?.();
 };
 window.pickingBarcodeResult=code=>{if(!writable()||mode!=="barcode")return;suppressedKey="";clearSelection();search.value=code;renderSearch()};
 updateMode();
 $("pickScanClose").onclick=()=>window.stopPickingBarcode?.();
 window.onPickingScreen=id=>{if(id!=="picking"){stop();return}if(!authenticated||active)return;active=true;generation++;listenList();loadCurrent()};
 window.addEventListener("pagehide",stop);
 window.addEventListener("pageshow",()=>{if(screen.classList.contains("active")&&!active)window.onPickingScreen("picking")});
 return {signIn(){authenticated=true},signOut(){authenticated=false;stop()}};
}
