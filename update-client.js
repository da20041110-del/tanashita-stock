import {createUpdateChecker} from "./update-core.js";
const current=document.querySelector('meta[name="app-release"]')?.content;
const status=document.getElementById("updateStatus");
const readState=()=>({
 visible:document.visibilityState==="visible",
 home:!document.getElementById("app").hidden&&document.querySelector(".screen.active")?.id==="home",
 busy:!!window.stockBusy,
 pending:(()=>{try{return !!localStorage.getItem("tanashita-stock-pending-v1")}catch{return true}})(),
 dialog:!document.getElementById("shareDialog").hidden,
 editing:!!window.adminEditing||!!document.querySelector("dialog[open]"),
 camera:!!document.querySelector("#scan.active")
});
const load=async path=>{const r=await fetch(new URL(path,location.href),{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw Error("update unavailable");return r};
const attemptKey="tanashita-stock-update-attempt";
const check=createUpdateChecker({
 current,readRelease:async()=> (await load("./release.json")).json(),
 verifyPage:async id=>{const r=await load("./index.html");const doc=new DOMParser().parseFromString(await r.text(),"text/html");return doc.querySelector('meta[name="app-release"]')?.content===id},
 readState,readAttempt:()=>{try{return JSON.parse(sessionStorage.getItem(attemptKey)||"null")}catch{return null}},
 writeAttempt:v=>{try{sessionStorage.setItem(attemptKey,JSON.stringify(v));return true}catch{return false}},
 reload:()=>location.reload(),now:()=>Date.now(),notify:t=>{status.textContent=t}
});
const refresh=()=>{if(document.visibilityState==="visible")void check()};
window.addEventListener("pageshow",refresh);
document.addEventListener("visibilitychange",refresh);
window.addEventListener("stock-home",refresh);
window.addEventListener("online",refresh);
setInterval(refresh,15000);
refresh();
if("serviceWorker" in navigator){navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(r=>{const update=()=>{if(document.visibilityState==="visible")r.update().catch(()=>{})};window.addEventListener("pageshow",update);document.addEventListener("visibilitychange",update);update()}).catch(()=>{})}
