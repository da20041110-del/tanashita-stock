import {applyStockCorrection} from "./stock-service.js";
import {initializeApp} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {initializeAuth,inMemoryPersistence,signInWithEmailAndPassword,signOut} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {getFirestore,doc,getDocFromServer,collection,query,where,getDocsFromServer,runTransaction,serverTimestamp} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {installCatalogPreview} from "./catalog-preview.js?v=paste1";
import {createAdminGate} from "./admin-core.js?v=admin1";
export function installAdminMenu({config,staffAuth,staffUid,staffDb}){
 const $=id=>document.getElementById(id),dialog=$("adminDialog"),form=$("adminUnlockForm"),password=$("adminPassword"),message=$("adminMessage"),open=$("adminMenuButton"),submit=$("adminUnlockButton"),panel=$("adminFunctions");
 const staffAllowed=()=>staffAuth.currentUser?.uid===staffUid&&!$("app").hidden;
 let adminAuth=null,adminDb=null,openedUi=false,preview=null;
 const getSession=()=>{
  if(!adminAuth){const app=initializeApp(config,"stock-admin");adminAuth=initializeAuth(app,{persistence:inMemoryPersistence});adminDb=getFirestore(app)}
 };
 const configRef=db=>doc(db,"settings","adminAccess");
 const gate=createAdminGate({
  staffAllowed,signOut:async()=>{if(adminAuth)await signOut(adminAuth)},
  authenticate:async secret=>{
   let settings;
   try{settings=await getDocFromServer(configRef(staffDb))}catch{throw Error("管理者認証が未設定、または通信できません。")}
   const data=settings.data();
   if(!settings.exists()||typeof data?.email!=="string"||!data.email||typeof data?.uid!=="string"||!data.uid||data.uid===staffUid)throw Error("管理者認証が未設定です。");
   getSession();
   let result;
   try{result=await signInWithEmailAndPassword(adminAuth,data.email,secret)}catch{throw Error("認証できませんでした。パスワードまたは通信状態を確認してください。")}
   if(result.user.uid!==data.uid)throw Error("管理者権限を確認できませんでした。");
   const check=await getDocFromServer(configRef(adminDb));
   if(!check.exists()||check.data().uid!==result.user.uid||check.data().email!==data.email)throw Error("管理者権限を確認できませんでした。");
  },
  onState:({opened,authorized,busy})=>{
   openedUi=opened;window.adminEditing=opened||busy;open.disabled=busy||opened;submit.disabled=busy;password.disabled=busy;
   form.hidden=authorized;panel.hidden=!authorized;
   if(!authorized){preview?.reset();resetCorrection();}
   if(!opened&&dialog.open)dialog.close();
  }
 });

 const correctionButton=document.createElement("button");
 correctionButton.type="button";correctionButton.textContent="在庫数訂正";
 const placeholder=[...panel.querySelectorAll("button")].find(b=>b.textContent.includes("在庫数訂正"));
 placeholder.replaceWith(correctionButton);
 const correction=document.createElement("section");correction.hidden=true;correction.id="correctionPanel";
 correction.innerHTML='<h3>在庫数訂正</h3><p class="muted">棚下番号とPOSを指定し、実際に数えた数量を登録します。</p><div class="login-form"><label>棚下番号<select id="correctShelf"></select></label><button type="button" class="secondary-button" id="correctListButton" aria-controls="correctRegisteredList" aria-expanded="false">登録済み一覧を表示</button><div id="correctRegisteredList" class="product-results" hidden></div><div class="entry-barcode-block"><button type="button" class="entry-barcode-button" id="startCorrectBarcode">▣　バーコードをスキャン</button><div class="barcode-camera" id="correctBarcodeCamera" hidden><video id="correctBarcodeVideo" playsinline muted autoplay></video><div class="barcode-guide"></div><div class="barcode-line"></div><div class="barcode-focus-hint">画面をタップしてピント調整</div></div><div class="barcode-actions" id="correctBarcodeActions" hidden><button type="button" class="barcode-action barcode-clear" id="clearCorrectBarcode">クリア</button><button type="button" class="barcode-action barcode-capture" id="captureCorrectBarcode">撮影</button><button type="button" class="secondary-button" id="stopCorrectBarcode">カメラを閉じる</button></div><p id="correctBarcodeMessage" class="muted" role="status"></p></div><label>POS<input id="correctPos" inputmode="numeric" maxlength="13" autocomplete="off" placeholder="スキャンまたは13桁を手入力"></label><button type="button" class="submit" id="correctRead">現在庫を確認</button><p id="correctCurrent" role="status"></p><label>訂正後の数量<input id="correctTarget" type="number" inputmode="numeric" min="0" max="999999999" step="1" disabled></label><button id="correctSave" type="button" class="submit" disabled>訂正を登録</button><button id="correctClose" class="secondary-button" type="button">戻る</button><p id="correctStatus" role="status"></p></div>';
 panel.append(correction);
 const shelf=$("correctShelf"),pos=$("correctPos"),target=$("correctTarget"),read=$("correctRead"),save=$("correctSave"),status=$("correctStatus"),current=$("correctCurrent");
 for(let i=1;i<=79;i++){const opt=document.createElement("option");opt.value=String(i).padStart(2,"0");opt.textContent="No."+opt.value;shelf.append(opt)}
 let selected=null,requestVersion=0,correctionBusy=false;
 const listButton=$("correctListButton"),registeredList=$("correctRegisteredList");
 const scanButton=$("startCorrectBarcode"),scanMessage=$("correctBarcodeMessage");
 const stopScan=window.installCorrectionBarcodeScanner?.({start:"startCorrectBarcode",video:"correctBarcodeVideo",camera:"correctBarcodeCamera",actions:"correctBarcodeActions",message:"correctBarcodeMessage",capture:"captureCorrectBarcode",clear:"clearCorrectBarcode"},code=>{
  if(!gate.isAuthorized()||correction.hidden||correctionBusy)return;
  pos.value=code;invalidate();clearRegisteredList();status.textContent="POSを読み取りました。現在庫を確認してください。";
 })||(()=>{});
 if(!window.installCorrectionBarcodeScanner){scanButton.disabled=true;scanMessage.textContent="カメラを利用できません。POSを手入力してください。"}
 $("stopCorrectBarcode").onclick=()=>stopScan();
 function invalidate(){requestVersion++;selected=null;target.value="";target.disabled=true;save.disabled=true;current.textContent=""}
 function clearRegisteredList(){registeredList.replaceChildren();registeredList.hidden=true;listButton.setAttribute("aria-expanded","false");listButton.textContent="登録済み一覧を表示"}
 function resetCorrection(){stopScan();scanMessage.textContent="";invalidate();clearRegisteredList();correction.hidden=true;pos.value="";status.textContent=""}
 function setBusy(value){correctionBusy=value;scanButton.disabled=value||!window.installCorrectionBarcodeScanner;read.disabled=value;listButton.disabled=value;for(const b of registeredList.querySelectorAll("button"))b.disabled=value;pos.disabled=value;shelf.disabled=value;target.disabled=value||!selected;save.disabled=value||!selected}
 shelf.addEventListener("change",()=>{invalidate();clearRegisteredList();status.textContent=""});pos.addEventListener("input",()=>{invalidate();clearRegisteredList()});
 correctionButton.onclick=()=>{if(!gate.isAuthorized()||correctionBusy)return;resetCorrection();preview?.reset();correction.hidden=false;shelf.focus()};
 $("correctClose").onclick=()=>{if(!correctionBusy)resetCorrection()};
 listButton.onclick=async()=>{
  if(!gate.isAuthorized()||correction.hidden||correctionBusy)return;
  stopScan();invalidate();clearRegisteredList();
  const v=requestVersion,s=shelf.value;
  if(!/^(0[1-9]|[1-7][0-9])$/.test(s))return;
  const live=()=>v===requestVersion&&gate.isAuthorized()&&!correction.hidden&&shelf.value===s;
  const para=text=>{const el=document.createElement("p");el.className="muted";el.textContent=text;return el};
  registeredList.hidden=false;listButton.setAttribute("aria-expanded","true");
  registeredList.replaceChildren(para("登録済み在庫を確認中…"));setBusy(true);status.textContent="";
  try{
   const snap=await getDocsFromServer(query(collection(adminDb,"stock"),where("shelfNo","==",s)));
   if(!live())return;
   if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)throw Error("Unconfirmed stock");
   const rows=snap.docs.map(r=>({...r.data(),id:r.id}));
   if(rows.some(r=>r.shelfNo!==s||!/^\d{13}$/.test(r.pos)||r.id!==r.pos+"_"+s||
       typeof r.name!=="string"||!r.name.trim()||!Number.isSafeInteger(r.quantity)||r.quantity<0))throw Error("Invalid stock");
   rows.sort((a,b)=>Number(b.quantity>0)-Number(a.quantity>0)||a.name.localeCompare(b.name,"ja")||a.pos.localeCompare(b.pos));
   registeredList.replaceChildren(para("No."+s+"　登録済み "+rows.length+"種類（商品を選択）"));
   if(!rows.length)registeredList.append(para("登録済みの商品はありません。"));
   for(const r of rows){
    const b=document.createElement("button"),name=document.createElement("b"),detail=document.createElement("small");
    b.type="button";b.className="product-result";name.textContent=r.name+"　"+r.quantity+"個";detail.textContent="POS "+r.pos;b.append(name,detail);
    b.onclick=async()=>{
     if(!live()||correctionBusy)return;
     pos.value=r.pos;clearRegisteredList();
     await read.onclick();
     if(gate.isAuthorized()&&!correction.hidden&&selected?.pos===r.pos&&selected.shelfNo===s)target.scrollIntoView({block:"center",behavior:"auto"});
    };
    registeredList.append(b);
   }
   listButton.textContent="登録済み一覧を再表示";
  }catch{if(live())registeredList.replaceChildren(para("一覧を取得できません。通信状態を確認して再度お試しください。"))}
  finally{setBusy(false)}
 };
 read.onclick=async()=>{
  if(!gate.isAuthorized()||correctionBusy)return;
  stopScan();invalidate();clearRegisteredList();const v=requestVersion, p=pos.value.trim(),s=shelf.value;
  if(!/^\d{13}$/.test(p)){status.textContent="POSは半角13桁で入力してください。";return}
  setBusy(true);status.textContent="確認中…";
  try{
   const snap=await getDocFromServer(doc(adminDb,"stock",p+"_"+s));
   if(v!==requestVersion||!gate.isAuthorized())return;
   if(!snap.exists()){status.textContent="この棚の登録在庫がありません。初回は入庫登録してください。";return}
   const d=snap.data();selected={pos:p,shelfNo:s,expectedQuantity:d.quantity,expectedLastMovementId:d.lastMovementId};
   current.textContent=d.name+" / 現在庫 "+d.quantity+"個";target.value=String(d.quantity);status.textContent="";
  }catch{if(v===requestVersion)status.textContent="現在庫を取得できません。管理者権限と通信を確認してください。"}
  finally{setBusy(false)}
 };
 save.onclick=async()=>{
  if(!gate.isAuthorized()||correctionBusy||!selected)return;
  const quantity=Number(target.value),staffName=(sessionStorage.getItem("tanashitaOperator")||"").trim();
  if(!target.value.trim()||!Number.isSafeInteger(quantity)||quantity<0||quantity>999999999||quantity===selected.expectedQuantity||Math.abs(quantity-selected.expectedQuantity)>9999||!staffName){status.textContent="訂正後の数量と利用者名を確認してください。";return}
  if(!confirm("棚下 No."+selected.shelfNo+" / POS "+selected.pos+"\n"+selected.expectedQuantity+"個 → "+quantity+"個に訂正しますか？"))return;
  const input={...selected,targetQuantity:quantity,staffName,operationId:crypto.randomUUID()},v=requestVersion;
  setBusy(true);status.textContent="登録中…";
  try{await applyStockCorrection(adminDb,input,{doc,runTransaction,serverTimestamp});if(v===requestVersion&&gate.isAuthorized()){invalidate();status.textContent="訂正しました。入出庫履歴に記録済みです。"}}
  catch{if(v===requestVersion){invalidate();status.textContent="登録結果を確認できません。現在庫と履歴を再確認してください。"}}
  finally{setBusy(false)}
 };
 $("adminCatalogPreviewButton").addEventListener("click",()=>{if(!correctionBusy)resetCorrection()});
 preview=installCatalogPreview({authorized:()=>gate.isAuthorized()});
 const close=()=>{password.value="";message.textContent="";void gate.close().catch(()=>{})};
 open.addEventListener("click",()=>{if(!gate.open())return;password.value="";message.textContent="";try{dialog.showModal();password.focus()}catch{close()}});
 form.addEventListener("submit",async e=>{
  e.preventDefault();const secret=password.value;password.value="";message.textContent="認証しています…";
  try{if(await gate.unlock(secret)){message.textContent="";$("adminCloseButton").focus()}}
  catch(error){if(openedUi){message.textContent=error.message||"管理者認証に失敗しました。";password.focus()}}
 });
 $("adminCloseButton").addEventListener("click",close);
 dialog.addEventListener("cancel",e=>{e.preventDefault();close()});
 dialog.addEventListener("close",()=>{if(openedUi&&!dialog.open)close()});
 $("adminQrButton").addEventListener("click",()=>{if(gate.isAuthorized())window.open("./print-qr.html","_blank","noopener,noreferrer")});
 return {close};
}
