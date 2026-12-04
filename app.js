const shelfNumbers=Array.from({length:79},(_,i)=>String(i+1).padStart(2,"0"));
function fillShelfSelect(select){shelfNumbers.forEach(n=>{const option=document.createElement("option");option.value=n;option.textContent="No."+n;select.append(option)})}
document.querySelectorAll('select[name="shelf"]').forEach(fillShelfSelect);
fillShelfSelect(document.getElementById("shelfQuery"));
const shelfList=document.getElementById("shelfList");
shelfNumbers.forEach(n=>{const item=document.createElement("div");item.className="shelf-item";item.textContent="No."+n+" · --";shelfList.append(item)});
function showScreen(id){document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===id));window.scrollTo({top:0,behavior:"smooth"})}
document.querySelectorAll("[data-screen]").forEach(button=>button.addEventListener("click",()=>showScreen(button.dataset.screen)));
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}


// アプリ共有: 認証情報やQRの操作パラメータを含めず、基本URLだけを共有する。
const shareButton=document.getElementById("shareButton");
const shareDialog=document.getElementById("shareDialog");
const closeShareButton=document.getElementById("closeShareButton");
const copyLinkButton=document.getElementById("copyLinkButton");
const nativeShareButton=document.getElementById("nativeShareButton");
const showQrButton=document.getElementById("showQrButton");
const shareUrlText=document.getElementById("shareUrlText");
const shareQrPanel=document.getElementById("shareQrPanel");
const shareQrCode=document.getElementById("shareQrCode");
const shareMessage=document.getElementById("shareMessage");
function getShareUrl(){
  const url=new URL(window.location.href);
  url.searchParams.delete("mode");
  url.searchParams.delete("shelf");
  url.hash="";
  return url.toString();
}
function openShareDialog(){
  const url=getShareUrl();
  shareUrlText.textContent=url;
  shareMessage.textContent="";
  shareQrPanel.hidden=true;
  shareQrCode.replaceChildren();
  shareDialog.hidden=false;
  closeShareButton.focus();
}
function closeShareDialog(){
  shareDialog.hidden=true;
  shareButton.focus();
}
shareButton.addEventListener("click",openShareDialog);
closeShareButton.addEventListener("click",closeShareDialog);
shareDialog.addEventListener("click",event=>{if(event.target===shareDialog)closeShareDialog()});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!shareDialog.hidden)closeShareDialog()});
async function copyShareUrl(){
  const url=getShareUrl();
  try{
    await navigator.clipboard.writeText(url);
  }catch{
    const field=document.createElement("textarea");
    field.value=url;
    field.style.position="fixed";
    field.style.opacity="0";
    document.body.append(field);
    field.select();
    const copied=document.execCommand("copy");
    field.remove();
    if(!copied)throw new Error("copy failed");
  }
  shareMessage.textContent="リンクをコピーしました。";
}
copyLinkButton.addEventListener("click",async()=>{
  try{await copyShareUrl()}catch{shareMessage.textContent="コピーできませんでした。URLを長押ししてコピーしてください。"}
});
nativeShareButton.addEventListener("click",async()=>{
  const url=getShareUrl();
  if(!navigator.share){try{await copyShareUrl()}catch{shareMessage.textContent="共有機能が使えません。リンクをコピーしてください。"};return}
  try{await navigator.share({title:"棚下在庫管理｜伊達店",text:"棚下在庫管理アプリ",url});shareMessage.textContent="共有メニューを開きました。"}
  catch(error){if(error.name!=="AbortError")shareMessage.textContent="共有できませんでした。リンクをコピーしてください。"}
});
showQrButton.addEventListener("click",()=>{
  shareQrPanel.hidden=false;
  shareQrCode.replaceChildren();
  if(typeof QRCode==="undefined"){
    shareMessage.textContent="QRコードを読み込めませんでした。通信状態を確認して再度お試しください。";
    return;
  }
  new QRCode(shareQrCode,{text:getShareUrl(),width:220,height:220,colorDark:"#172b4d",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
  shareMessage.textContent="";
});
