const shelfNumbers=Array.from({length:79},(_,i)=>String(i+1).padStart(2,"0"));
function fillShelfSelect(select){shelfNumbers.forEach(n=>{const option=document.createElement("option");option.value=n;option.textContent="No."+n;select.append(option)})}
fillShelfSelect(document.getElementById("entryShelf"));
fillShelfSelect(document.getElementById("shelfQuery"));
const shelfList=document.getElementById("shelfList");
shelfNumbers.forEach(n=>{const item=document.createElement("div");item.className="shelf-item";item.textContent="No."+n+" · --";shelfList.append(item)});

const shelfMap=document.getElementById("shelfMap");
// Original PDF label centers, normalized to the cropped 710×494 map image.
const mapPositions={
  "10": [
    55.655,
    4.951
  ],
  "11": [
    51.819,
    4.951
  ],
  "12": [
    48.033,
    4.951
  ],
  "13": [
    44.196,
    4.951
  ],
  "14": [
    40.509,
    4.951
  ],
  "15": [
    34.672,
    7.451
  ],
  "16": [
    30.994,
    7.451
  ],
  "17": [
    27.208,
    7.451
  ],
  "18": [
    18.917,
    44.034
  ],
  "19": [
    18.917,
    48.896
  ],
  "20": [
    18.917,
    53.745
  ],
  "21": [
    18.917,
    58.977
  ],
  "22": [
    18.917,
    66.483
  ],
  "23": [
    18.917,
    71.419
  ],
  "24": [
    18.917,
    76.35
  ],
  "25": [
    18.917,
    81.36
  ],
  "26": [
    40.462,
    95.041
  ],
  "27": [
    44.197,
    95.041
  ],
  "28": [
    47.927,
    95.041
  ],
  "29": [
    51.769,
    95.041
  ],
  "30": [
    55.559,
    95.041
  ],
  "31": [
    59.345,
    95.041
  ],
  "32": [
    63.181,
    95.041
  ],
  "33": [
    66.917,
    95.041
  ],
  "34": [
    74.641,
    95.041
  ],
  "35": [
    78.325,
    95.041
  ],
  "36": [
    82.114,
    95.041
  ],
  "37": [
    85.9,
    95.041
  ],
  "38": [
    89.635,
    95.041
  ],
  "39": [
    93.363,
    95.041
  ],
  "40": [
    97.494,
    81.694
  ],
  "41": [
    97.538,
    77.103
  ],
  "42": [
    91.072,
    77.168
  ],
  "43": [
    91.072,
    81.676
  ],
  "44": [
    97.545,
    66.979
  ],
  "45": [
    97.494,
    62.004
  ],
  "46": [
    91.19,
    62.077
  ],
  "47": [
    91.12,
    66.862
  ],
  "48": [
    82.179,
    61.573
  ],
  "49": [
    78.369,
    61.645
  ],
  "50": [
    78.369,
    64.967
  ],
  "51": [
    82.155,
    64.957
  ],
  "52": [
    81.962,
    78.668
  ],
  "53": [
    78.217,
    78.668
  ],
  "54": [
    78.253,
    82.079
  ],
  "55": [
    81.983,
    82.006
  ],
  "56": [
    68.343,
    81.996
  ],
  "57": [
    68.415,
    77.362
  ],
  "58": [
    61.803,
    77.279
  ],
  "59": [
    61.803,
    82.058
  ],
  "60": [
    68.36,
    66.931
  ],
  "61": [
    68.329,
    62.437
  ],
  "62": [
    61.796,
    62.382
  ],
  "63": [
    61.789,
    66.941
  ],
  "64": [
    97.981,
    35.856
  ],
  "65": [
    97.948,
    31.479
  ],
  "66": [
    91.579,
    31.581
  ],
  "67": [
    91.559,
    35.929
  ],
  "68": [
    97.931,
    21.156
  ],
  "69": [
    97.974,
    16.929
  ],
  "70": [
    91.579,
    16.9
  ],
  "71": [
    91.521,
    21.117
  ],
  "72": [
    82.162,
    16.957
  ],
  "73": [
    78.438,
    16.983
  ],
  "74": [
    82.198,
    20.315
  ],
  "75": [
    78.461,
    20.253
  ],
  "76": [
    82.043,
    34.127
  ],
  "77": [
    78.348,
    34.119
  ],
  "78": [
    78.325,
    37.257
  ],
  "79": [
    82.003,
    37.257
  ],
  "01": [
    93.461,
    4.951
  ],
  "02": [
    89.777,
    4.951
  ],
  "03": [
    86.037,
    4.951
  ],
  "04": [
    82.103,
    4.951
  ],
  "05": [
    78.415,
    4.951
  ],
  "06": [
    74.578,
    4.951
  ],
  "07": [
    67.054,
    4.951
  ],
  "08": [
    63.268,
    4.951
  ],
  "09": [
    59.185,
    4.951
  ]
};
Object.entries(mapPositions).forEach(([number,[x,y]])=>{
 const button=document.createElement("button");button.type="button";button.className="map-shelf";button.textContent=number;button.style.left=x+"%";button.style.top=y+"%";button.setAttribute("aria-label","棚下 No."+number);
 button.addEventListener("click",()=>{document.getElementById("shelfQuery").value=number;showScreen("shelf");document.querySelector("#shelf h2").textContent="棚下 No."+number;});
 shelfMap.append(button);
});

const mapViewport=document.getElementById("mapViewport");
let mapWidth=1440;
let mapViewSaved=null;
function setMapWidth(width,keepCenter=true){
 const oldWidth=shelfMap.clientWidth||mapWidth;
 const oldHeight=shelfMap.clientHeight||oldWidth*494/710;
 const centerX=(mapViewport.scrollLeft+mapViewport.clientWidth/2)/oldWidth;
 const centerY=(mapViewport.scrollTop+mapViewport.clientHeight/2)/oldHeight;
 mapWidth=Math.max(300,Math.min(2400,Math.round(width)));
 shelfMap.style.width=mapWidth+"px";
 shelfMap.style.setProperty("--map-font",Math.max(6,Math.round(mapWidth/100))+"px");
 document.getElementById("mapZoomLevel").textContent=Math.round(mapWidth/1440*100)+"%";
 if(keepCenter){
  mapViewport.scrollLeft=Math.max(0,centerX*mapWidth-mapViewport.clientWidth/2);
  mapViewport.scrollTop=Math.max(0,centerY*mapWidth*494/710-mapViewport.clientHeight/2);
 }
}
document.getElementById("mapZoomIn").addEventListener("click",()=>setMapWidth(Math.max(900,mapWidth*1.35)));
document.getElementById("mapZoomOut").addEventListener("click",()=>setMapWidth(Math.max(mapViewport.clientWidth,mapWidth/1.35)));
document.getElementById("mapFit").addEventListener("click",()=>{setMapWidth(mapViewport.clientWidth,false);mapViewport.scrollTo(0,0)});
document.getElementById("mapReadable").addEventListener("click",()=>setMapWidth(1440));

const screenHistory=[];
function showScreen(id,{remember=true}={}){
 const current=document.querySelector(".screen.active")?.id;
 if(current==="map"&&id!=="map")mapViewSaved={left:mapViewport.scrollLeft,top:mapViewport.scrollTop};
 if(remember&&current&&current!==id)screenHistory.push(current);
 if(id!=="product")stopBarcodeScanner("product");
 if(id!=="entry")stopBarcodeScanner("entry");
 document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===id));
 if(id==="map"&&mapViewSaved){mapViewport.scrollLeft=mapViewSaved.left;mapViewport.scrollTop=mapViewSaved.top;}
 if(id==="shelf"){const n=document.getElementById("shelfQuery").value;document.querySelector("#shelf h2").textContent=n?"棚下 No."+n+" の在庫":"棚番号から探す"}
 window.scrollTo({top:0,behavior:"smooth"});
}
function goBack(){
 const previous=screenHistory.pop()||"home";
 if(previous!=="scan")stopQrCamera();
 showScreen(previous,{remember:false});
}
document.querySelectorAll("[data-screen]").forEach(button=>button.addEventListener("click",()=>{
 if(button.classList.contains("back")){goBack();return}
 if(button.dataset.screen!=="scan")stopQrCamera();
 showScreen(button.dataset.screen);
}));
const operatorName=()=>sessionStorage.getItem("tanashitaOperator")||"";

function setOperatorName(name){sessionStorage.setItem("tanashitaOperator",name);document.getElementById("activeUserName").textContent=name;document.getElementById("entryOperator").textContent=name}
function openEntryFromUrl(){
 const params=new URLSearchParams(window.location.search);
 const mode=params.get("mode"),shelf=params.get("shelf");
 if(!["in","out"].includes(mode)||!/^0[1-9]$|^[1-7][0-9]$/.test(shelf||""))return false;
 document.getElementById("entryTitle").textContent=mode==="in"?"入庫登録":"出庫登録";
 document.getElementById("entryShelf").value=shelf;
 document.getElementById("entryMessage").textContent="QRコードを読み取りました。POS・商品名・数量を入力してください。";
 document.getElementById("entryForm").dataset.mode=mode;
 document.getElementById("entryOperator").textContent=operatorName();
 showScreen("entry");
 return true;
}

window.clearOperatorName=()=>sessionStorage.removeItem("tanashitaOperator");
document.getElementById("nameForm").addEventListener("submit",event=>{event.preventDefault();const name=document.getElementById("userName").value.trim();if(!name)return;setOperatorName(name);document.getElementById("nameScreen").hidden=true;document.getElementById("app").hidden=false;if(!openEntryFromUrl())showScreen("home")});
window.showOperatorGate=()=>{if(operatorName()){setOperatorName(operatorName());document.getElementById("nameScreen").hidden=true;document.getElementById("app").hidden=false;if(!openEntryFromUrl())showScreen("home")}else{document.getElementById("app").hidden=true;document.getElementById("nameScreen").hidden=false}};
let qrStream=null,qrFrame=null,qrCanvas=document.createElement("canvas"),qrContext=qrCanvas.getContext("2d",{willReadFrequently:true});
async function startQrCamera(){showScreen("scan");const video=document.getElementById("qrVideo");const message=document.getElementById("cameraMessage");try{if(!navigator.mediaDevices?.getUserMedia)throw new Error("このブラウザではカメラを利用できません。");qrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});video.srcObject=qrStream;await video.play();message.textContent="QRコードを枠内に合わせてください。";scanQrFrame()}catch(error){message.textContent="カメラを起動できませんでした。Safari/Chromeのカメラ許可とHTTPS接続を確認してください。"}}
function scanQrFrame(){const video=document.getElementById("qrVideo");if(!qrStream||video.readyState!==video.HAVE_ENOUGH_DATA){qrFrame=requestAnimationFrame(scanQrFrame);return}qrCanvas.width=video.videoWidth;qrCanvas.height=video.videoHeight;qrContext.drawImage(video,0,0,qrCanvas.width,qrCanvas.height);if(window.jsQR){const result=jsQR(qrContext.getImageData(0,0,qrCanvas.width,qrCanvas.height).data,qrCanvas.width,qrCanvas.height,{inversionAttempts:"attemptBoth"});if(result){handleEntryQr(result.data);return}}qrFrame=requestAnimationFrame(scanQrFrame)}
function stopQrCamera(){if(qrFrame)cancelAnimationFrame(qrFrame);qrFrame=null;if(qrStream){qrStream.getTracks().forEach(track=>track.stop());qrStream=null}const video=document.getElementById("qrVideo");if(video)video.srcObject=null}
function handleEntryQr(value){stopQrCamera();try{const url=new URL(value);const mode=url.searchParams.get("mode"),shelf=url.searchParams.get("shelf");if(!["in","out"].includes(mode)||!/^0[1-9]$|^[1-7][0-9]$/.test(shelf||""))throw new Error("QR内容が不正");document.getElementById("entryTitle").textContent=mode==="in"?"入庫登録":"出庫登録";document.getElementById("entryShelf").value=shelf;document.getElementById("entryMessage").textContent="QRを読み取りました。POS・商品名・数量を入力してください。";document.getElementById("entryForm").dataset.mode=mode;document.getElementById("entryOperator").textContent=operatorName();showScreen("entry")}catch{document.getElementById("cameraMessage").textContent="このQRコードは入出庫用ではありません。入庫または出庫QRを読み取ってください。";showScreen("scan");startQrCamera()}}
document.getElementById("startQrButton").addEventListener("click",startQrCamera);
document.getElementById("stopCameraButton").addEventListener("click",()=>{stopQrCamera();showScreen("home")});
const barcodeScanners={};
const barcodeHints=new Map();
if(window.ZXing)barcodeHints.set(ZXing.DecodeHintType.TRY_HARDER,true);
function stopBarcodeScanner(kind){
 const s=barcodeScanners[kind];if(!s)return;
 s.active=false;s.busy=false;
 if(s.stream)s.stream.getTracks().forEach(track=>track.stop());
 s.stream=null;s.video.pause();s.video.srcObject=null;
 s.camera.hidden=true;s.actions.hidden=true;
}
async function startBarcodeScanner(kind){
 const s=barcodeScanners[kind];stopBarcodeScanner(kind);
 s.camera.hidden=false;s.actions.hidden=false;s.message.textContent="カメラを起動しています…";
 if(!navigator.mediaDevices?.getUserMedia){s.message.textContent="このブラウザではカメラを利用できません。";return}
 try{
  s.active=true;
  s.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30,max:30}}});
  s.video.srcObject=s.stream;await s.video.play();
  const track=s.stream.getVideoTracks()[0];
  if(track?.applyConstraints){try{
   const caps=track.getCapabilities?track.getCapabilities():{},advanced={};
   if(caps.focusMode?.includes("continuous"))advanced.focusMode="continuous";
   if(caps.exposureMode?.includes("continuous"))advanced.exposureMode="continuous";
   if(caps.whiteBalanceMode?.includes("continuous"))advanced.whiteBalanceMode="continuous";
   if(Object.keys(advanced).length)await track.applyConstraints({advanced:[advanced]});
  }catch(e){console.debug("カメラ自動調整は端末側に委ねます",e)}}
  s.message.textContent="バーコードを枠内に合わせ、撮影してください。";
 }catch(e){stopBarcodeScanner(kind);s.message.textContent="カメラを起動できません。ブラウザのカメラ許可を確認してください。";console.error(e)}
}
async function focusBarcodeCamera(kind,event){
 const s=barcodeScanners[kind];if(!s.stream)return;
 const rect=s.camera.getBoundingClientRect(),x=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100)),y=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));
 s.camera.style.setProperty("--focus-x",x+"%");s.camera.style.setProperty("--focus-y",y+"%");
 s.camera.classList.add("focused");setTimeout(()=>s.camera.classList.remove("focused"),900);
 const track=s.stream.getVideoTracks()[0];
 try{if(track?.applyConstraints){const caps=track.getCapabilities?track.getCapabilities():{};if(caps.focusMode?.includes("single-shot"))await track.applyConstraints({advanced:[{focusMode:"single-shot"}]});else if(caps.focusMode?.includes("continuous"))await track.applyConstraints({advanced:[{focusMode:"continuous"}]})}}catch(e){console.debug("タップ位置へのフォーカス指定は非対応端末です",e)}
}
async function captureBarcodeFor(kind){
 const s=barcodeScanners[kind];if(s.busy||!s.video.videoWidth||!s.video.videoHeight){s.message.textContent="カメラ映像を準備しています。少し待ってから撮影してください。";return}
 if(!window.ZXing){s.message.textContent="バーコード読取機能を読み込めません。再読み込みしてください。";return}
 s.busy=true;s.capture.textContent="読取中...";s.capture.disabled=true;
 try{
  const canvas=document.createElement("canvas");canvas.width=s.video.videoWidth;canvas.height=s.video.videoHeight;
  canvas.getContext("2d",{willReadFrequently:true}).drawImage(s.video,0,0,canvas.width,canvas.height);
  const imageUrl=canvas.toDataURL("image/jpeg",0.96),reader=new ZXing.BrowserMultiFormatReader(barcodeHints);
  let result=null,lastError=null;
  for(let attempt=0;attempt<3&&!result;attempt++){try{result=await reader.decodeFromImageUrl(imageUrl)}catch(e){lastError=e;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,120))}}
  if(!result){s.message.textContent="読み取れませんでした。バーコードを枠内に大きく映し、画面をタップしてピントを合わせて再撮影してください。";console.debug("Barcode not found",lastError);return}
  const raw=String(result.text).replace(/\s/g,"");
  let code=raw;
  if(/^\d{12}$/.test(code))code="0"+code;
  if(!/^\d{13}$/.test(code)){s.message.textContent="13桁のPOSバーコードを読み取ってください。";return}
  s.onResult(code);s.message.textContent="読み取り成功："+code;stopBarcodeScanner(kind);
 }catch(e){s.message.textContent="読み取りに失敗しました。位置や明るさを調整して再撮影してください。";console.error(e)}
 finally{s.busy=false;s.capture.disabled=false;s.capture.textContent="撮影"}
}
function createBarcodeScanner(kind,ids,onResult){
 const s={video:document.getElementById(ids.video),camera:document.getElementById(ids.camera),actions:document.getElementById(ids.actions),message:document.getElementById(ids.message),capture:document.getElementById(ids.capture),stream:null,active:false,busy:false,onResult};
 barcodeScanners[kind]=s;
 document.getElementById(ids.start).addEventListener("click",()=>startBarcodeScanner(kind));
 s.capture.addEventListener("click",()=>captureBarcodeFor(kind));
 document.getElementById(ids.clear).addEventListener("click",()=>{s.message.textContent="クリアしました。バーコードを枠内に合わせて再撮影してください。";s.camera.classList.remove("focused")});
 s.camera.addEventListener("click",event=>focusBarcodeCamera(kind,event));
}
createBarcodeScanner("entry",{start:"startEntryBarcodeButton",video:"entryBarcodeVideo",camera:"entryBarcodeCamera",actions:"entryBarcodeActions",message:"entryBarcodeMessage",capture:"captureEntryBarcodeButton",clear:"clearEntryBarcodeButton"},code=>{
 document.getElementById("entryPos").value=code;
 const product=productCatalog[code];
 document.getElementById("entryProductName").value=product?.name||"";
 document.getElementById("entryBarcodeMessage").textContent=product?"商品を読み取りました："+product.name:"バーコードを読み取りました。商品名を確認してください。";
});
createBarcodeScanner("product",{start:"startBarcodeButton",video:"barcodeVideo",camera:"productBarcodeCamera",actions:"productBarcodeActions",message:"barcodeMessage",capture:"captureProductBarcodeButton",clear:"clearProductBarcodeButton"},code=>{
 document.getElementById("productPosQuery").value=code;
 activateProductSearchMode("pos",false);
 document.getElementById("searchProductButton").click();
 document.getElementById("barcodeMessage").textContent="読み取り成功："+code+"。検索ボタンを押してください。";
});
document.getElementById("entryForm").addEventListener("submit",event=>{event.preventDefault();const data=new FormData(event.currentTarget);const pos=String(data.get("pos")).replace(/\s/g,"");const qty=Number(data.get("qty"));if(!/^\d{13}$/.test(pos)){document.getElementById("entryMessage").textContent="POSは13桁で入力してください。";return}if(!Number.isInteger(qty)||qty<1||qty>9999){document.getElementById("entryMessage").textContent="数量は1〜9999の整数で入力してください。";return}document.getElementById("entryMessage").textContent="入力内容を確認しました。現在はテスト画面のため、在庫データへの保存は行っていません。"});
function activateProductSearchMode(mode,focus=true){
 document.querySelectorAll("[data-search-mode]").forEach(b=>b.classList.toggle("active",b.dataset.searchMode===mode));
 document.getElementById("posSearchPanel").hidden=mode!=="pos";
 document.getElementById("barcodeSearchPanel").hidden=mode!=="barcode";
 document.getElementById("nameSearchPanel").hidden=mode!=="name";
 if(mode!=="barcode")stopBarcodeScanner("product");
 if(mode==="pos"&&focus){
  const input=document.getElementById("productPosQuery");
  input.focus({preventScroll:true});
  setTimeout(()=>input.focus(),80);
 }else if(mode==="name"){
  const input=document.getElementById("productNameQuery");
  input.focus({preventScroll:true});
  setTimeout(()=>input.focus(),80);
 }else if(mode==="barcode"){
  startBarcodeScanner("product");
 }
}
document.querySelectorAll("[data-search-mode]").forEach(button=>button.addEventListener("click",()=>activateProductSearchMode(button.dataset.searchMode)));


let productCatalog={};
let catalogReady=false;
const catalogStatus=document.getElementById("catalogStatus");
const productResults=document.getElementById("productResults");
function normalizeSearch(value){return String(value??"").normalize("NFKC").toLocaleLowerCase("ja").replace(/[\s　・･]/g,"")}
async function loadProductCatalog(){
 try{
  const response=await fetch("./products.json",{cache:"no-cache"});
  if(!response.ok)throw new Error("catalog fetch failed");
  const data=await response.json();
  productCatalog=data&&typeof data==="object"?data:{};
  catalogReady=true;
  catalogStatus.textContent="商品マスタ "+Object.keys(productCatalog).length.toLocaleString("ja")+"件を読み込みました。";
 }catch(error){catalogStatus.textContent="商品マスタを読み込めません。通信状態を確認してください。"}
}
function selectProduct(pos){
 const product=productCatalog[pos];if(!product)return;
 document.getElementById("productPosQuery").value=pos;
 document.getElementById("entryPos").value=pos;
 document.getElementById("entryProductName").value=product.name;
 productResults.replaceChildren();
 const message=document.createElement("p");message.className="muted";message.textContent="選択しました："+product.name+"（"+pos+"）";productResults.append(message);
}
function renderProductResults(matches){
 productResults.replaceChildren();
 if(!matches.length){const p=document.createElement("p");p.className="empty";p.textContent="該当する商品が見つかりません。POSまたは商品名を確認してください。";productResults.append(p);return}
 const summary=document.createElement("p");summary.className="muted";summary.textContent=matches.length+"件表示（最大50件）";productResults.append(summary);
 matches.forEach(([pos,product])=>{const button=document.createElement("button");button.type="button";button.className="product-result";const name=document.createElement("b");name.textContent=product.name;const code=document.createElement("small");code.textContent=pos;button.append(name,code);button.addEventListener("click",()=>selectProduct(pos));productResults.append(button)});
}
document.getElementById("searchProductButton").addEventListener("click",()=>{
 const mode=document.querySelector("[data-search-mode].active")?.dataset.searchMode;
 if(mode==="barcode"){catalogStatus.textContent="バーコードを撮影してください。";return}
 const raw=mode==="pos"?document.getElementById("productPosQuery").value:document.getElementById("productNameQuery").value;
 const value=normalizeSearch(raw);
 if(!value){catalogStatus.textContent="検索する値を入力してください。";return}
 if(!catalogReady){catalogStatus.textContent="商品マスタを読み込み中です。少し待って再検索してください。";return}
 if(mode==="pos"&&!/^\d{13}$/.test(value)){catalogStatus.textContent="POS番号は13桁で入力してください。";return}
 const matches=Object.entries(productCatalog).filter(([pos,product])=>mode==="pos"?pos.includes(value):normalizeSearch(product.name).includes(value)).slice(0,50);
 renderProductResults(matches);
});
document.getElementById("entryPos").addEventListener("change",()=>{
 const pos=document.getElementById("entryPos").value.replace(/\s/g,"");
 if(productCatalog[pos])document.getElementById("entryProductName").value=productCatalog[pos].name;
});
loadProductCatalog();


if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
const shareButton=document.getElementById("shareButton"),shareDialog=document.getElementById("shareDialog"),closeShareButton=document.getElementById("closeShareButton"),copyLinkButton=document.getElementById("copyLinkButton"),nativeShareButton=document.getElementById("nativeShareButton"),showQrButton=document.getElementById("showQrButton"),shareUrlText=document.getElementById("shareUrlText"),shareQrPanel=document.getElementById("shareQrPanel"),shareQrCode=document.getElementById("shareQrCode"),shareMessage=document.getElementById("shareMessage");
function getShareUrl(){const url=new URL(window.location.href);url.searchParams.delete("mode");url.searchParams.delete("shelf");url.hash="";return url.toString()}
function openShareDialog(){shareUrlText.textContent=getShareUrl();shareMessage.textContent="";shareQrPanel.hidden=true;shareQrCode.replaceChildren();shareDialog.hidden=false;closeShareButton.focus()}
function closeShareDialog(){shareDialog.hidden=true;shareButton.focus()}
shareButton.addEventListener("click",openShareDialog);closeShareButton.addEventListener("click",closeShareDialog);shareDialog.addEventListener("click",event=>{if(event.target===shareDialog)closeShareDialog()});document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!shareDialog.hidden)closeShareDialog()});
async function copyShareUrl(){try{await navigator.clipboard.writeText(getShareUrl())}catch{const field=document.createElement("textarea");field.value=getShareUrl();field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("copy failed")}shareMessage.textContent="リンクをコピーしました。"}
copyLinkButton.addEventListener("click",async()=>{try{await copyShareUrl()}catch{shareMessage.textContent="コピーできませんでした。URLを長押ししてコピーしてください。"}});
nativeShareButton.addEventListener("click",async()=>{if(!navigator.share){try{await copyShareUrl()}catch{shareMessage.textContent="共有機能が使えません。リンクをコピーしてください。"};return}try{await navigator.share({title:"棚下在庫管理｜伊達店",text:"棚下在庫管理アプリ",url:getShareUrl()})}catch(error){if(error.name!=="AbortError")shareMessage.textContent="共有できませんでした。リンクをコピーしてください。"}});
showQrButton.addEventListener("click",()=>{shareQrPanel.hidden=false;shareQrCode.replaceChildren();if(typeof QRCode==="undefined"){shareMessage.textContent="QRコードを読み込めませんでした。通信状態を確認してください。";return}new QRCode(shareQrCode,{text:getShareUrl(),width:220,height:220,colorDark:"#172b4d",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});shareMessage.textContent=""});
