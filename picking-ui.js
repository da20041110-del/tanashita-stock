import * as sdk from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {groupStock,parseCurrentCatalog,pickingCandidates,changeItem,parseNeeded,addPickingItem,singlePickingCandidate,pickingQuantityKey,previewPickingCheck,visiblePickingCheck,acceptPickingCommit,reconcilePickingSnapshot} from "./picking-core.js?v=shared-list2";
import {loadPickingCatalog} from "./picking-feed.js?v=shared-list2";
const {collection,doc,query,where,limit,onSnapshot,runTransaction,serverTimestamp}=sdk;
export function installPickingUi(db){
 const $=id=>document.getElementById(id),screen=$("picking"),status=$("pickStatus");
 const list=$("pickList"),detail=$("pickDetail"),itemsEl=$("pickItems"),results=$("pickResults");
 const searchInputs={pop:$("popText"),name:$("pickQuery"),pos:$("pickPosQuery"),barcode:$("pickBarcodeQuery")};
 let search=searchInputs.name;
 let active=false,authenticated=false,generation=0,selected=null,memo=null,items=[],stock=new Map(),stockReady=false,itemsReady=false,memoReady=false,listReady=false,busy=false,mode="name",unsubs=[],detailUnsubs=[],stockUnsub=null;
 let adding=null,stockConfirmed=false,outSaving=false;
 const outDialog=$("pickOutDialog"),outForm=$("pickOutForm"),outProduct=$("pickOutProduct"),outShelf=$("pickOutShelf"),outQty=$("pickOutQty"),outMessage=$("pickOutMessage"),outSubmit=$("pickOutSubmit");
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
 let popSession=0,stream=null,worker=null;
 const video=$("popVideo"),capture=$("popCapture"),message=$("popStatus");
 function releaseCamera(){
  stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;
  video.parentElement.hidden=true;capture.hidden=true;
 }
 function cancelPop(){
  popSession++;releaseCamera();worker?.terminate();worker=null;message.textContent="";
 }
 function positionShutter(){
  if(mode!=="pop"||capture.hidden)return;
  const top=capture.getBoundingClientRect().top;
  window.scrollBy({top:top-window.innerHeight*.68,behavior:"instant"});
 }
 window.addEventListener("resize",()=>{if(!capture.hidden)requestAnimationFrame(positionShutter)});
 async function startPop(){
  const id=popSession;
  video.parentElement.hidden=false;capture.hidden=false;capture.disabled=true;positionShutter();
  message.textContent="少し離れて、明るい場所で中央の枠に商品名を合わせてください。枠いっぱいに写す必要はありません。";$("popRetry").hidden=true;
  try{
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
   if(id!==popSession){media.getTracks().forEach(track=>track.stop());return}
   stream=media;video.srcObject=media;video.parentElement.hidden=false;
   await video.play();if(id===popSession){capture.disabled=false;positionShutter()}
  }catch{if(id===popSession){releaseCamera();$("popRetry").hidden=false;message.textContent="カメラを利用できません。商品名を入力して検索できます。"}}
 }
 let initializingWorker=Promise.resolve();
 async function recognize(canvas){
  const id=popSession;releaseCamera();$("popRetry").hidden=false;search.value="";renderSearch();message.textContent="商品名を読み取り中…";
  try{
   const {default:ocr}=await import("./vendor/pop/tesseract.esm.min.js");
   if(id!==popSession)return;
   const base=new URL("./vendor/pop/",document.baseURI).href;
   await initializingWorker;
   if(id!==popSession)return;
   const loading=ocr.createWorker(["jpn","eng"],1,{workerPath:base+"worker.min.js",corePath:base+"tesseract-core-lstm.wasm.js",langPath:base,workerBlobURL:false,cacheMethod:"none"});
   initializingWorker=loading.then(()=>{},()=>{});
   const instance=await loading;
   if(id!==popSession){instance.terminate();return}
   worker=instance;
   await instance.setParameters({tessedit_pageseg_mode:"6"});
   if(id!==popSession)return;
   const {textColumn,printImage}=await import("./pop-region.js?v=pick14");
   if(id!==popSession)return;
   let read=(await instance.recognize(canvas)).data;
   if(id!==popSession)return;
   const rank=text=>pickingCandidates({stock,current,query:text.slice(0,800),mode:"pop"})[0]?.score||0;
   const firstScore=rank(read.text);
   const region=firstScore<80?textColumn(canvas):null;
   if(region){
    const print=printImage(canvas,region);
    try{
     const second=(await instance.recognize(print)).data;
     if(id!==popSession)return;
     const secondScore=rank(second.text);
     if(secondScore>firstScore||(secondScore===firstScore&&second.confidence>read.confidence))read=second;
    }catch{
     if(id!==popSession)return; // Keep the editable first reading if refinement fails.
    }finally{print.width=print.height=0}
   }
   search.value=read.text.slice(0,800).trim();
   renderSearch();message.textContent=results.childElementCount?"商品名を確認し、候補を選んでください。":"候補が見つかりません。撮り直すか商品名を修正してください。";
  }catch{if(id===popSession)message.textContent="読み取れませんでした。商品名を入力してください。"}
  finally{canvas.width=canvas.height=0;if(id===popSession){worker?.terminate();worker=null}}
 }
 capture.onclick=()=>{
  const box=video.getBoundingClientRect();
  if(!video.videoWidth||!video.videoHeight||!box.width||!box.height)return;
  // Map the visible guide back through the centered object-fit:cover transform.
  const guide=$("popGuide").getBoundingClientRect();
  const cover=Math.max(box.width/video.videoWidth,box.height/video.videoHeight);
  const originX=(video.videoWidth-box.width/cover)/2;
  const originY=(video.videoHeight-box.height/cover)/2;
  const x=Math.max(0,originX+(guide.left-box.left)/cover);
  const y=Math.max(0,originY+(guide.top-box.top)/cover);
  const w=Math.min(video.videoWidth-x,guide.width/cover);
  const h=Math.min(video.videoHeight-y,guide.height/cover);
  if(w<=0||h<=0)return;
  const scale=Math.min(3,1600/w,850/h);
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
  const pad=12,canvas=document.createElement("canvas");
  canvas.width=width+2*pad;canvas.height=height+2*pad;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingQuality="high";
  // Browsers without Canvas filters still get the bounded, padded crop.
  ctx.filter="grayscale(1) contrast(1.15)";
  ctx.drawImage(video,x,y,w,h,pad,pad,width,height);
  void recognize(canvas);
 };
 $("popRetry").onclick=()=>screen.querySelector('[data-pick-mode="pop"]').click();
 $("popCancel").onclick=()=>screen.querySelector('[data-pick-mode="name"]').click();
 searchInputs.pop.addEventListener("input",cancelPop);
 function updateMode(){
  $("popPanel").hidden=mode!=="pop";
  $("pickScanPanel").hidden=mode!=="barcode";
  for(const [key,input] of Object.entries(searchInputs)){
   input.parentElement.hidden=key!==mode;
  }
  $("pickNameRow").hidden=mode!=="name";
  search=searchInputs[mode];
  for(const x of screen.querySelectorAll("[data-pick-mode]"))x.classList.toggle("active",x.dataset.pickMode===mode);
 }
 const actor=()=>String(sessionStorage.getItem("tanashitaOperator")||"").trim();
 let current=new Map(),currentStatus="idle",currentPromise=null;
 const owner=crypto.randomUUID();
 function loadCurrent(){
  if(currentPromise)return currentPromise;
  currentStatus="loading";
  currentPromise=loadPickingCatalog({parse:parseCurrentCatalog}).then(data=>{current=data;currentStatus="ready"}).catch(()=>{current=new Map();currentStatus="error"}).finally(()=>{currentPromise=null;if(live())renderSearch()});return currentPromise;
 }
 const live=()=>active&&authenticated&&!!actor();
 const text=(tag,value,cls)=>{const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el};
 const button=(label,fn,disabled=false)=>{const el=text("button",label,"secondary-button");el.type="button";el.disabled=disabled;el.onclick=fn;return el};
 const fail=err=>{status.textContent=err?.code==="permission-denied"?"品出しメモの利用許可を管理者に確認してください。":err?.code?"通信を確認し、保存結果を再確認してください。":err?.message||"処理できませんでした。"};
 const checkWritable=()=>live()&&memoReady&&itemsReady&&memo&&!memo.archived&&!busy;
 const writable=()=>checkWritable()&&!hasSavingChecks();
 const setStatus=s=>status.textContent=s;
 function stopDetail(){
  cancelPop();
  detailUnsubs.forEach(fn=>fn());detailUnsubs=[];stockUnsub?.();stockUnsub=null;
  $("pickMemoLocation").hidden=true;$("pickMemoLocation").textContent="";
  if(outDialog.open)outDialog.close();
  $("pickOutFeedback").textContent="";
  selected=null;memo=null;items=[];adding=null;checks.clear();checkErrors.clear();committedChecks.clear();syncBusy();stock=new Map();stockReady=false;stockConfirmed=false;itemsReady=false;memoReady=false;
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
   if(!valid())return;itemsReady=!snap.metadata.fromCache&&snap.size<=200;items=reconcilePickingSnapshot(snap.docs.map(d=>d.data()),committedChecks,snap.metadata.fromCache);if(adding&&items.some(i=>i.pos===adding.pos))adding.seen=true;
   if(snap.size>200)setStatus("商品数が上限を超えています。管理者へ確認してください。");renderItems();renderSearch();
  },err=>{itemsReady=false;fail(err);renderItems();renderSearch()}));
  stockUnsub=onSnapshot(query(collection(db,"stock"),where("quantity",">",0),limit(3001)),{includeMetadataChanges:true},snap=>{
   if(!valid())return;stockReady=!snap.metadata.fromCache&&snap.size<=3000;stockConfirmed=stockReady&&!snap.metadata.hasPendingWrites;stock=stockReady?groupStock(snap.docs.map(d=>d.data())):new Map();
   $("pickStockStatus").textContent=snap.size>3000?"在庫検索上限を超えています。管理者に確認してください。":stockReady?"最新の棚下在庫を表示中":"在庫の通信確認中…";
   renderItems();renderSearch();
  },err=>{stockReady=false;stockConfirmed=false;fail(err);renderItems();renderSearch()});
 }
 function renderSearch(){
  if(outDialog.open){cancelAuto();return}
  results.replaceChildren();
  $("pickMatches").textContent="";
  const canAdd=!!pendingProduct&&writable()&&stockReady&&items.length<200&&!items.some(i=>i.pos===pendingProduct.pos);
  $("pickAddSubmit").disabled=!canAdd;quantity.disabled=busy;for(const key of quantityDialog.querySelectorAll("[data-pick-digit]"))key.disabled=busy;$("pickAddCancel").disabled=busy;for(const input of Object.values(searchInputs))input.disabled=busy;
  $("clearPickNameButton").disabled=busy;
  for(const b of screen.querySelectorAll("[data-pick-mode]"))b.disabled=busy||(b.dataset.pickMode==="barcode"&&(!writable()||!stockReady));
  if(pendingProduct&&!busy&&items.some(i=>i.pos===pendingProduct.pos))addMessage.textContent="この商品は登録済みです。リストから必要個数を変更してください。";
  if(!selected||!stockReady||!writable()){cancelAuto();return;}
  $("pickCatalogStatus").textContent=(mode==="name"||mode==="pop")?(currentStatus==="ready"?"公式掲載商品＋棚下在庫を検索":"公式掲載リスト"+(currentStatus==="loading"?"確認中":"取得不可")+"。棚下在庫のみ表示中。POS検索も利用できます。"):"13桁のPOSで商品マスタを検索します。";
  const matches=pickingCandidates({stock,current,lookup:pos=>window.stockCatalogLookup?.(pos),query:search.value,mode});
  $("pickMatches").textContent=search.value.trim()?matches.length+"件":"";
  const only=mode!=="pop"&&singlePickingCandidate(matches,items,search.value,mode),key=searchKey();
  if(only&&!pendingProduct&&!composing&&suppressedKey!==key&&(mode!=="name"||currentStatus!=="loading")){
   if(autoKey!==key){cancelAuto();autoKey=key;autoTimer=setTimeout(()=>{autoTimer=0;autoKey="";if(!writable()||!stockReady||pendingProduct||composing||searchKey()!==key||suppressedKey===key)return;const fresh=pickingCandidates({stock,current,lookup:pos=>window.stockCatalogLookup?.(pos),query:search.value,mode});const p=singlePickingCandidate(fresh,items,search.value,mode);if(p)selectForAdd(p)},mode==="name"?450:0)}
  }else cancelAuto();
  for(const p of matches.slice(0,50)){
   const el=button((mode==="pop"?"選ぶ　":"")+p.name+(mode==="pop"&&p.places.length?" / 棚下 "+p.places.map(x=>x.shelf).join("・"):"")+" / "+(p.total>0?"棚下在庫 "+p.total+"個":"棚下在庫なし"),()=>selectForAdd(p),items.some(i=>i.pos===p.pos)||busy||items.length>=200);results.append(el);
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
  const attempt={pos:p.pos,name:p.name,needed,seen:false};
  adding=attempt;
  quantityDialog.close();
  let committed;
  const saving=work(async()=>{committed=await addPickingItem(db,sdk,id,p,needed)});
  itemsEl.firstElementChild?.scrollIntoView({block:"nearest",behavior:"instant"});
  const ok=await saving;
  if(!live()||selected!==id||adding!==attempt)return;
  adding=null;
  if(!ok){
   renderItems();renderSearch();addMessage.textContent=status.textContent;
   quantityDialog.showModal();return;
  }
  if(!attempt.seen&&!items.some(i=>i.pos===p.pos))items=[...items,committed];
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
 // The single footer button operates on a selected memo item. Current
 // confirmed stock is offered by shelf; input is revalidated at submit and
 // the shared stock transaction checks the server balance again.
 function outItems(){
  return items.filter(i=>!(i.state==="working"&&i.owner!==owner)&&stock.get(i.pos)?.places.some(p=>p.quantity>0));
 }
 function choice(select,label,rows,value,auto){
  const options=[["",label],...rows];
  select.replaceChildren(...options.map(([v,name])=>{const o=document.createElement("option");o.value=v;o.textContent=name;return o}));
  select.value=rows.some(([v])=>v===value)?value:auto&&rows.length===1?rows[0][0]:"";
 }
 function updateOutSubmit(){
  const item=outItems().find(i=>i.pos===outProduct.value),place=stock.get(item?.pos)?.places.find(p=>p.shelf===outShelf.value);
  const qty=Number(outQty.value);
  outSubmit.disabled=outSaving||!writable()||!stockConfirmed||!place||!Number.isSafeInteger(qty)||qty<1||qty>Math.min(place?.quantity||0,9999);
 }
 function renderOutChoices(reset=false,initial=false){
  if(!outDialog.open||outSaving)return;
  if(!stockConfirmed){$("pickOutAvailable").textContent="最新の在庫を確認中です。";updateOutSubmit();return}
  const oldProduct=outProduct.value,oldShelf=outShelf.value;
  const candidates=outItems();
  choice(outProduct,"商品を選択",candidates.map(i=>[i.pos,i.name+"（必要 "+i.needed+"個）"]),oldProduct,initial);
  const item=candidates.find(i=>i.pos===outProduct.value),places=stock.get(item?.pos)?.places||[];
  const single=items.length===1&&!!item;
  $("pickOutSingle").hidden=!single;$("pickOutSingleName").textContent=single?item.name:"";
  $("pickOutProductChoice").hidden=single;
  choice(outShelf,"棚番号を選択",places.map(p=>[p.shelf,"No."+p.shelf+"（在庫 "+p.quantity+"個）"]),oldShelf,reset||initial);
  const place=places.find(p=>p.shelf===outShelf.value);
  outQty.max=String(Math.min(place?.quantity||9999,9999));
  if(reset||oldProduct!==outProduct.value||oldShelf!==outShelf.value)
   outQty.value=place?String(Math.min(item.needed,place.quantity,9999)):"";
  $("pickOutAvailable").textContent=stockConfirmed?(place?"現在庫 "+place.quantity+"個 ／ 必要 "+item.needed+"個":item?"出庫する棚を選択してください。":"商品を選択してください。"):"最新の在庫を確認中です。";
  updateOutSubmit();
 }
 $("pickOutOpen").onclick=()=>{
  if(!writable()||!stockConfirmed||!outItems().length||outSaving)return;
  if(window.hasPendingStockEntry?.()){setStatus("未確認の登録を先に再確認してください。");$("pendingStockPanel").scrollIntoView({block:"center",behavior:"auto"});return}
  window.stopPickingBarcode?.();clearSelection();
  outProduct.value="";outShelf.value="";outQty.value="";outMessage.textContent="";$("pickOutFeedback").textContent="";
  outDialog.showModal();renderOutChoices(true,true);
 };
 outProduct.onchange=()=>{outShelf.value="";outQty.value="";outMessage.textContent="";renderOutChoices(true)};
 outShelf.onchange=()=>{outMessage.textContent="";renderOutChoices(true)};
 outQty.addEventListener("input",()=>{outMessage.textContent="";updateOutSubmit()});
 $("pickOutCancel").onclick=()=>{if(!outSaving)outDialog.close()};
 outDialog.addEventListener("cancel",e=>{if(outSaving)e.preventDefault()});
 outDialog.addEventListener("close",()=>{if(live()&&selected)renderSearch()});
 outForm.addEventListener("submit",async e=>{
  e.preventDefault();
  if(outSaving||!outDialog.open)return;
  const item=outItems().find(i=>i.pos===outProduct.value),place=stock.get(item?.pos)?.places.find(p=>p.shelf===outShelf.value),quantity=Number(outQty.value);
  if(!writable()||!stockConfirmed||!item||!place||!Number.isSafeInteger(quantity)||quantity<1||quantity>Math.min(place.quantity,9999)){
   outMessage.textContent="最新の在庫・数量を確認してください。";renderOutChoices();return
  }
  if(typeof window.submitPickingStockOut!=="function"){outMessage.textContent="出庫登録機能を読み込めません。再読み込みしてください。";return}
  const id=selected,g=generation;
  outSaving=true;outMessage.textContent="出庫登録を確認中…";
  for(const el of outForm.querySelectorAll("select,input,button"))el.disabled=true;
  let result;
  try{result=await window.submitPickingStockOut({pos:item.pos,shelfNo:place.shelf,quantity})}
  catch{result={ok:false,message:"出庫登録を確認できません。未確認の登録がないかご確認ください。"}}
  finally{outSaving=false;for(const el of outForm.querySelectorAll("select,input,button"))el.disabled=false}
  if(!live()||g!==generation||selected!==id){if(result?.ok||result?.pending)alert(result.message);return}
  if(result?.ok||result?.pending){
   outDialog.close();setStatus(result.message);$("pickOutFeedback").textContent=result.message;
   if(result.pending)$("pendingStockPanel").scrollIntoView({block:"center",behavior:"auto"});
  }else{
   outMessage.textContent=result?.cancelled?"":result?.message||"出庫登録を確認できません。";
   renderOutChoices();
  }
  renderItems();
 });
 function renderItems(){
  if(!selected)return;
  const enabled=writable(),checkEnabled=checkWritable();
  for(const b of screen.querySelectorAll("[data-pick-mode]"))if(b.dataset.pickMode==="barcode")b.disabled=!enabled||!stockReady;
  $("pickTitleSave").disabled=!enabled;$("pickArchive").disabled=!enabled;
  $("pickOutOpen").disabled=!enabled||!stockConfirmed||!outItems().length||outSaving;
  renderOutChoices();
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
  if(adding){
   const row=text("div","","stock-row pick-item");
   row.dataset.pos=adding.pos;
   row.append(text("b",adding.name),text("p","必要 "+adding.needed+"個"),text("small","保存中…"));
   wanted.push(row);
  }
  for(const i of visible){
   if(i.pos===adding?.pos)continue;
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
 for(const input of [searchInputs.name,searchInputs.pos,searchInputs.pop]){
  input.addEventListener("input",()=>{if(input!==search)return;suppressedKey="";clearSelection();$("pickAddFeedback").textContent="";renderSearch()});
  input.addEventListener("compositionstart",()=>{if(input===search){composing=true;cancelAuto()}});
  input.addEventListener("compositionend",()=>{if(input===search){composing=false;renderSearch()}});
 }
 $("clearPickNameButton").onclick=()=>{
  if(busy||mode!=="name")return;
  search.value="";composing=false;
  search.dispatchEvent(new Event("input",{bubbles:true}));
  search.focus({preventScroll:true});
 };
 $("pickSort").onchange=renderItems;$("pickUnfinished").onchange=renderItems;
 for(const b of screen.querySelectorAll("[data-pick-mode]"))b.onclick=()=>{
  if(busy)return;
  // iOS retains the keyboard layout while the same input stays focused.
  // Blur the previous field, reveal a different input with a fixed inputmode,
  // then focus it synchronously within the tap gesture.
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
  cancelPop();mode=b.dataset.pickMode;suppressedKey="";composing=false;window.stopPickingBarcode?.();clearSelection();
  $("pickAddFeedback").textContent="";$("pickScanMessage").textContent="";
  updateMode();search.value="";renderSearch();
  if(mode==="pop")startPop();else if(mode!=="barcode")search.focus();else window.startPickingBarcode?.();
 };
 window.pickingBarcodeResult=code=>{if(!writable()||mode!=="barcode")return;suppressedKey="";clearSelection();search.value=code;renderSearch()};
 updateMode();
 $("pickScanClose").onclick=()=>window.stopPickingBarcode?.();
 window.onPickingScreen=id=>{if(id!=="picking"){stop();return}if(!authenticated||active)return;active=true;generation++;listenList();loadCurrent()};
 window.addEventListener("pagehide",stop);
 window.addEventListener("pageshow",()=>{if(screen.classList.contains("active")&&!active)window.onPickingScreen("picking")});
 return {signIn(){authenticated=true},signOut(){authenticated=false;stop()}};
}
