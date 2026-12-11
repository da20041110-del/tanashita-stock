import {initializeApp} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {initializeAuth,inMemoryPersistence,signInWithEmailAndPassword,signOut} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {getFirestore,doc,getDocFromServer} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {installCatalogPreview} from "./catalog-preview.js?v=preview1";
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
   if(!authorized)preview?.reset();
   if(!opened&&dialog.open)dialog.close();
  }
 });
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
