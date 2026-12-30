const shelfNumbers=Array.from({length:79},(_,i)=>String(i+1).padStart(2,"0"));
function fillShelfSelect(select){shelfNumbers.forEach(n=>{const option=document.createElement("option");option.value=n;option.textContent="No."+n;select.append(option)})}
fillShelfSelect(document.getElementById("entryShelf"));
fillShelfSelect(document.getElementById("shelfQuery"));
const shelfList=document.getElementById("shelfList");
shelfNumbers.forEach(n=>{const item=document.createElement("div");item.className="shelf-item";item.textContent="No."+n+" · --";shelfList.append(item)});

const shelfMap=document.getElementById("shelfMap");
// Excel drawing anchors, normalized to the SVG viewBox.
const mapPositions={
  "10": [
    55.8355,
    4.8319
  ],
  "11": [
    51.9794,
    4.8319
  ],
  "12": [
    48.1748,
    4.8319
  ],
  "13": [
    44.3188,
    4.8319
  ],
  "14": [
    40.617,
    4.8319
  ],
  "15": [
    34.7558,
    7.3529
  ],
  "16": [
    31.054,
    7.3529
  ],
  "17": [
    27.2494,
    7.3529
  ],
  "18": [
    18.9203,
    44.4118
  ],
  "19": [
    18.9203,
    49.2857
  ],
  "20": [
    18.9203,
    54.1597
  ],
  "21": [
    18.9203,
    59.4538
  ],
  "22": [
    18.9203,
    67.0168
  ],
  "23": [
    18.9203,
    71.9748
  ],
  "24": [
    18.9203,
    76.9328
  ],
  "25": [
    18.9203,
    81.9748
  ],
  "26": [
    40.5656,
    95.5882
  ],
  "27": [
    44.3188,
    95.5882
  ],
  "28": [
    48.072,
    95.5882
  ],
  "29": [
    51.928,
    95.5882
  ],
  "30": [
    55.7326,
    95.5882
  ],
  "31": [
    59.5373,
    95.5882
  ],
  "32": [
    63.3933,
    95.5882
  ],
  "33": [
    67.1465,
    95.5882
  ],
  "34": [
    74.91,
    95.5882
  ],
  "35": [
    78.6118,
    95.5882
  ],
  "36": [
    82.4165,
    95.5882
  ],
  "37": [
    86.2211,
    95.5882
  ],
  "38": [
    89.9743,
    95.5882
  ],
  "39": [
    93.7275,
    95.5882
  ],
  "40": [
    97.8792,
    82.3739
  ],
  "41": [
    97.9242,
    77.7941
  ],
  "42": [
    91.4139,
    77.8676
  ],
  "43": [
    91.4139,
    82.3424
  ],
  "44": [
    97.9306,
    67.584
  ],
  "45": [
    97.8792,
    62.5735
  ],
  "46": [
    91.536,
    62.6576
  ],
  "47": [
    91.4653,
    67.458
  ],
  "48": [
    82.4807,
    62.0798
  ],
  "49": [
    78.6568,
    62.1639
  ],
  "50": [
    78.6568,
    65.2836
  ],
  "51": [
    82.4614,
    65.2731
  ],
  "52": [
    82.2686,
    79.2542
  ],
  "53": [
    78.509,
    79.2542
  ],
  "54": [
    78.5411,
    82.8046
  ],
  "55": [
    82.2943,
    82.7206
  ],
  "56": [
    68.5797,
    82.7101
  ],
  "57": [
    68.6504,
    77.8466
  ],
  "58": [
    62.0116,
    77.8361
  ],
  "59": [
    62.0116,
    82.7836
  ],
  "60": [
    68.5925,
    67.521
  ],
  "61": [
    68.5668,
    62.7416
  ],
  "62": [
    62.0051,
    62.7626
  ],
  "63": [
    61.9987,
    67.5315
  ],
  "64": [
    98.3676,
    36.0819
  ],
  "65": [
    98.3355,
    31.7542
  ],
  "66": [
    91.928,
    31.8803
  ],
  "67": [
    91.9087,
    36.166
  ],
  "68": [
    98.3162,
    21.3235
  ],
  "69": [
    98.3612,
    17.1639
  ],
  "70": [
    91.928,
    17.1218
  ],
  "71": [
    91.8702,
    21.2815
  ],
  "72": [
    82.4679,
    17.1954
  ],
  "73": [
    78.7275,
    17.2164
  ],
  "74": [
    82.5064,
    20.3571
  ],
  "75": [
    78.7532,
    20.2836
  ],
  "76": [
    82.3458,
    34.4433
  ],
  "77": [
    78.6311,
    34.4328
  ],
  "78": [
    78.6118,
    37.521
  ],
  "79": [
    82.3136,
    37.521
  ],
  "01": [
    93.7018,
    4.8162
  ],
  "02": [
    90,
    4.8162
  ],
  "03": [
    86.2468,
    4.8162
  ],
  "04": [
    82.2879,
    4.8162
  ],
  "05": [
    78.5861,
    4.8162
  ],
  "06": [
    74.7301,
    4.8162
  ],
  "07": [
    67.1722,
    4.8162
  ],
  "08": [
    63.3676,
    4.8162
  ],
  "09": [
    59.5887,
    4.8319
  ]
};
Object.entries(mapPositions).forEach(([number,[x,y]])=>{
 const button=document.createElement("button");button.type="button";button.className="map-shelf";button.textContent=number;button.style.left=x+"%";button.style.top=y+"%";button.setAttribute("aria-label","棚下 No."+number);
 button.addEventListener("click",()=>{document.getElementById("shelfQuery").value=number;showScreen("shelf");document.querySelector("#shelf h2").textContent="棚下 No."+number;});
 shelfMap.append(button);
});

const mapViewport=document.getElementById("mapViewport");
const mapJump=document.getElementById("mapJump");
fillShelfSelect(mapJump);
function markMapTarget(id){
 for(const button of shelfMap.querySelectorAll(".map-shelf")){
  if(button.textContent===id)button.setAttribute("aria-current","location");
  else button.removeAttribute("aria-current");
 }
}
function focusMapShelf(){
 const id=mapJump.value;
 const reading=document.getElementById("mapReading");
 reading.replaceChildren();
 if(!Object.hasOwn(mapPositions,id)){fitMap();return}
 markMapTarget(id);
 const [x,y]=mapPositions[id];
 setMapWidth(1900,false);
 mapViewport.scrollLeft=shelfMap.clientWidth*x/100-mapViewport.clientWidth/2;
 mapViewport.scrollTop=shelfMap.clientHeight*y/100-mapViewport.clientHeight/2;
 const button=Array.from(shelfMap.querySelectorAll(".map-shelf")).find(b=>b.textContent===id);
 reading.textContent=button.title||"No."+id;
 // The map has its own scroll area, but the page may still hide the marker
 // beneath the sticky header or below the phone's visible screen.
 requestAnimationFrame(()=>{
  if(mapJump.value!==id||document.querySelector(".screen.active")?.id!=="map")return;
  scrollToMapTarget(button);
 });
}
function scrollToMapTarget(button){
 const marker=button.getBoundingClientRect();
 const visual=window.visualViewport;
 const viewportTop=visual?.offsetTop??0;
 const viewportBottom=viewportTop+(visual?.height??window.innerHeight);
 const headerBottom=document.querySelector(".topbar")?.getBoundingClientRect().bottom??0;
 const top=Math.max(viewportTop,headerBottom)+12;
 const bottom=viewportBottom-12;
 if(bottom<=top)return;
 const target=window.scrollY+marker.top+marker.height/2-(top+bottom)/2;
 window.scrollTo({top:Math.max(0,target),behavior:"auto"});
}
mapJump.addEventListener("change",focusMapShelf);
let mapWidth=1440;
let mapViewSaved=null;
function mapFitWidth(){
 const availableWidth=mapViewport.clientWidth;
 const maxHeight=parseFloat(getComputedStyle(mapViewport).maxHeight);
 const availableHeight=Number.isFinite(maxHeight)?maxHeight-2:window.innerHeight*0.66-2;
 return Math.max(1,Math.floor(Math.min(availableWidth,availableHeight*1556/952)));
}
function fitMap(){
 mapJump.value="";
 markMapTarget("");
 document.getElementById("mapReading").replaceChildren();
 setMapWidth(mapFitWidth(),false);
 mapViewport.scrollLeft=0;
 mapViewport.scrollTop=0;
}
function setMapWidth(width,keepCenter=true){
 const oldWidth=shelfMap.clientWidth||mapWidth;
 const oldHeight=shelfMap.clientHeight||oldWidth*952/1556;
 const centerX=(mapViewport.scrollLeft+mapViewport.clientWidth/2)/oldWidth;
 const centerY=(mapViewport.scrollTop+mapViewport.clientHeight/2)/oldHeight;
 mapWidth=Math.max(mapFitWidth(),Math.min(2400,Math.round(width)));
 shelfMap.classList.toggle("compact",mapWidth<760);
 shelfMap.style.width=mapWidth+"px";
 shelfMap.style.setProperty("--map-font",Math.max(6,Math.round(mapWidth/100))+"px");
 document.getElementById("mapZoomLevel").textContent=Math.round(mapWidth/1440*100)+"%";
 if(keepCenter){
  mapViewport.scrollLeft=Math.max(0,centerX*mapWidth-mapViewport.clientWidth/2);
  mapViewport.scrollTop=Math.max(0,centerY*mapWidth*952/1556-mapViewport.clientHeight/2);
 }
}
document.getElementById("mapZoomIn").addEventListener("click",()=>setMapWidth(mapWidth*1.35));
document.getElementById("mapZoomOut").addEventListener("click",()=>setMapWidth(mapWidth/1.35));
document.getElementById("mapFit").addEventListener("click",fitMap);
document.getElementById("mapReadable").addEventListener("click",()=>setMapWidth(1440));

// Two-finger map-only zoom. Preserve the point between the fingers,
// allow native one-finger scrolling, and suppress accidental shelf taps.
let mapPinch=null;
let blockMapClickUntil=0;
function readMapPinch(touches){
 const a=touches[0],b=touches[1];
 return {distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),
  x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2};
}
mapViewport.addEventListener("touchstart",event=>{
 if(event.touches.length<2)return;
 if(event.cancelable)event.preventDefault();
 const p=readMapPinch(event.touches);
 if(p.distance<1)return;
 const rect=shelfMap.getBoundingClientRect();
 mapPinch={distance:p.distance,width:mapWidth,
  anchorX:(p.x-rect.left)/rect.width,anchorY:(p.y-rect.top)/rect.height};
 blockMapClickUntil=performance.now()+500;
},{passive:false});
mapViewport.addEventListener("touchmove",event=>{
 if(!mapPinch||event.touches.length<2)return;
 if(event.cancelable)event.preventDefault();
 const p=readMapPinch(event.touches);
 const viewport=mapViewport.getBoundingClientRect();
 const x=p.x-viewport.left-mapViewport.clientLeft;
 const y=p.y-viewport.top-mapViewport.clientTop;
 setMapWidth(mapPinch.width*p.distance/mapPinch.distance,false);
 mapViewport.scrollLeft=mapPinch.anchorX*shelfMap.clientWidth-x;
 mapViewport.scrollTop=mapPinch.anchorY*shelfMap.clientHeight-y;
 blockMapClickUntil=performance.now()+500;
},{passive:false});
function finishMapPinch(event){
 if(!mapPinch)return;
 if(event.touches.length<2){mapPinch=null;blockMapClickUntil=performance.now()+350;}
}
mapViewport.addEventListener("touchend",finishMapPinch,{passive:true});
mapViewport.addEventListener("touchcancel",()=>{if(mapPinch){mapPinch=null;blockMapClickUntil=performance.now()+350;}},{passive:true});
mapViewport.addEventListener("click",event=>{
 if(performance.now()<blockMapClickUntil&&event.detail!==0){event.preventDefault();event.stopImmediatePropagation();}
},true);


const screenHistory=[];
function showScreen(id,{remember=true,scrollTop=true}={}){
 if(window.stockBusy||window.pickingBusy)return;
 const current=document.querySelector(".screen.active")?.id;
 if(current==="map"&&id!=="map")mapViewSaved={width:mapWidth,left:mapViewport.scrollLeft,top:mapViewport.scrollTop};
 if(remember&&current&&current!==id)screenHistory.push(current);
 if(id!=="scan")stopQrCamera();
 if(id!=="product")stopBarcodeScanner("product");
 if(id!=="entry")stopBarcodeScanner("entry");
 if(id!=="picking")stopBarcodeScanner("picking");
 document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===id));
 if(id==="map"&&current!=="map"){
  if(!remember&&mapViewSaved){
   setMapWidth(mapViewSaved.width,false);
   mapViewport.scrollLeft=mapViewSaved.left;
   mapViewport.scrollTop=mapViewSaved.top;
  }else{
   mapViewSaved=null;
   fitMap();
  }
 }
 if(id==="shelf"){const n=document.getElementById("shelfQuery").value;document.querySelector("#shelf h2").textContent=n?"棚下 No."+n+" の在庫":"棚番号から探す"}
 if(scrollTop)window.scrollTo({top:0,behavior:"smooth"});
 window.onStockScreen?.(id);
 window.onPickingScreen?.(id);
 if(id==="home")window.dispatchEvent(new Event("stock-home"));
}
window.openStockShelf=()=>showScreen("shelf");
window.openStockMap=id=>{
 if(window.stockBusy||window.pickingBusy||!Object.hasOwn(mapPositions,id))return;
 // Avoid a competing smooth scroll back to the top after the marker is selected.
 document.activeElement?.blur();
 showScreen("map",{scrollTop:false});
 mapJump.value=id;
 focusMapShelf();
};
function goBack(){
 if(window.stockBusy||window.pickingBusy)return;
 const current=document.querySelector(".screen.active")?.id;
 if(current==="entry"&&!confirmDiscardEntry())return;
 const previous=screenHistory.pop()||"home";
 if(previous!=="scan")stopQrCamera();
 showScreen(previous,{remember:false});
 if(previous==="scan")startQrCamera();
}
document.querySelectorAll("[data-screen]").forEach(button=>button.addEventListener("click",()=>{
 if(button.classList.contains("back")){goBack();return}
 if(button.dataset.screen!=="scan")stopQrCamera();
 showScreen(button.dataset.screen);
}));
const operatorName=()=>sessionStorage.getItem("tanashitaOperator")||"";

function setOperatorName(name){sessionStorage.setItem("tanashitaOperator",name);document.getElementById("activeUserName").textContent=name;document.getElementById("entryOperator").textContent=name}
function hasEntryDraft(){
 const qty=document.getElementById("entryQty");
 return Boolean(document.getElementById("entryPos").value.trim()||document.getElementById("entryProductName").value.trim()||qty.value.trim()||qty.validity.badInput);
}
function confirmDiscardEntry(){
 const form=document.getElementById("entryForm");
 if(window.hasPendingStockEntry?.()){
  if(!window.confirm("保存結果がまだ確認できていない登録があります。画面を戻っても登録の確認情報は保持されます。戻りますか？"))return false;
 }else if(hasEntryDraft()){
  if(!window.confirm("途中まで入力した内容は破棄されます。登録せずに戻りますか？"))return false;
 }
 stopBarcodeScanner("entry");
 resetEntryFields();
 delete form.dataset.mode;
 document.getElementById("entryQrStatus").textContent="";
 document.getElementById("entryMessage").textContent="";
 const url=new URL(location.href);
 if(url.searchParams.has("mode")||url.searchParams.has("shelf")){
  url.searchParams.delete("mode");url.searchParams.delete("shelf");
  try{history.replaceState(history.state,"",url.href)}catch{}
 }
 return true;
}
function resetEntryFields(){
 const f=document.getElementById("entryForm");f.reset();
 document.getElementById("entryBarcodeMessage").textContent="";
}
function entryChangeBlocked(){
 if(window.stockBusy||window.pickingBusy)return true;
 if(!window.hasPendingStockEntry?.())return false;
 document.getElementById("entryMessage").textContent="保存結果が未確認です。未確認の登録を先に再確認してください。";
 return true;
}
document.getElementById("entryClearButton").addEventListener("click",()=>{
 if(entryChangeBlocked())return;
 const shelf=document.getElementById("entryShelf"),number=shelf.value;
 stopBarcodeScanner("entry");
 resetEntryFields();
 shelf.value=number;
 document.getElementById("entryMessage").textContent="入力をクリアしました。棚番号はそのままです。";
});
document.getElementById("entryDoneButton").addEventListener("click",()=>{
 if(entryChangeBlocked()||!confirmDiscardEntry())return;
 if(screenHistory.at(-1)==="scan")screenHistory.pop();
 showScreen("scan",{remember:false});
 void startQrCamera();
});
function revealEntryQuantity(fromManualInput=false){
 const qty=document.getElementById("entryQty"),input=document.getElementById("entryPos");
 const expectedPos=input.value;
 const current=()=>document.getElementById("entry").classList.contains("active")&&
  !window.stockBusy&&!window.pickingBusy&&!qty.disabled&&expectedPos&&input.value===expectedPos;
 if(!current())return;
 // Keep focus inside the original input event on iOS, where a deferred focus
 // may not open the numeric keyboard. Decoded scans still wait for layout.
 if(fromManualInput)qty.focus({preventScroll:true});
 requestAnimationFrame(()=>{
  if(!current())return;
  if(!fromManualInput)qty.focus({preventScroll:true});
  else if(document.activeElement!==qty&&document.activeElement!==input)return;
  qty.closest("label").scrollIntoView({block:"center",behavior:"auto"});
 });
}
function openEntryFromUrl(){
 const params=new URLSearchParams(window.location.search);
 const mode=params.get("mode"),shelf=params.get("shelf");
 if(!["in","out"].includes(mode)||!/^0[1-9]$|^[1-7][0-9]$/.test(shelf||""))return false;
 resetEntryFields();
 document.getElementById("entryTitle").textContent=mode==="in"?"入庫登録":"出庫登録";
 document.getElementById("entryTitle").dataset.mode=mode;
 document.getElementById("entryShelf").value=shelf;
 document.getElementById("entryQrStatus").textContent=shelf+"番棚下を読み取りました";
 document.getElementById("entryMessage").textContent="商品のバーコードを撮影してください。";
 document.getElementById("entryForm").dataset.mode=mode;
 document.getElementById("entryOperator").textContent=operatorName();
 showScreen("entry");
 return true;
}

window.clearOperatorName=()=>{stopQrCamera();stopBarcodeScanner("product");stopBarcodeScanner("entry");sessionStorage.removeItem("tanashitaOperator");};
document.getElementById("nameForm").addEventListener("submit",event=>{event.preventDefault();const name=document.getElementById("userName").value.trim();if(!name)return;setOperatorName(name);document.getElementById("nameScreen").hidden=true;document.getElementById("app").hidden=false;if(!openEntryFromUrl())showScreen("home")});
window.showOperatorGate=()=>{if(operatorName()){setOperatorName(operatorName());document.getElementById("nameScreen").hidden=true;document.getElementById("app").hidden=false;if(!openEntryFromUrl())showScreen("home")}else{document.getElementById("app").hidden=true;document.getElementById("nameScreen").hidden=false}};
let qrStream=null,qrGeneration=0,qrBusy=false;
const qrCanvas=document.createElement("canvas"),qrContext=qrCanvas.getContext("2d",{willReadFrequently:true});
const qrVideo=document.getElementById("qrVideo"),qrCapture=document.getElementById("captureQrButton"),qrMessage=document.getElementById("cameraMessage");
const qrPreview=qrVideo.parentElement;
function entryQrVideoPlacement(width,height,w,h,wide=false){
 if(![width,height,w,h].every(n=>Number.isFinite(n)&&n>0))return null;
 // Size the actual video element in its native aspect ratio, then use
 // the same rectangle for cropping. The wrapper clips the overflow.
 const scale=(wide?Math.min:Math.max)(width/w,height/h);
 return {width:w*scale,height:h*scale,left:(width-w*scale)/2,top:(height-h*scale)/2};
}
function layoutQrVideo(){
 if(!qrVideo.videoWidth||!qrVideo.videoHeight)return false;
 const landscape=qrVideo.videoWidth>=qrVideo.videoHeight;
 qrPreview.classList.toggle("qr-landscape",landscape);
 const rect=qrPreview.getBoundingClientRect();
 const placement=entryQrVideoPlacement(rect.width,rect.height,qrVideo.videoWidth,qrVideo.videoHeight,landscape||qrPreview.classList.contains("qr-wide"));
 if(!placement)return false;
 for(const key of ["width","height","left","top"]){
  const value=placement[key]+"px";
  if(qrVideo.style[key]!==value)qrVideo.style[key]=value;
 }
 return true;
}
qrVideo.addEventListener("resize",layoutQrVideo);
if(typeof ResizeObserver==="function")new ResizeObserver(layoutQrVideo).observe(qrPreview);
else window.addEventListener("resize",layoutQrVideo);
function entryQrFrameBounds(vr,fr,w,h){
 if(![vr.width,vr.height,w,h].every(n=>Number.isFinite(n)&&n>0))return null;
 // Translate the on-screen guide back to full-resolution camera pixels.
 const sx=vr.width/w,sy=vr.height/h;
 const x=Math.max(0,Math.ceil((fr.left+3-vr.left)/sx)),y=Math.max(0,Math.ceil((fr.top+3-vr.top)/sy));
 const right=Math.min(w,Math.floor((fr.right-3-vr.left)/sx)),bottom=Math.min(h,Math.floor((fr.bottom-3-vr.top)/sy));
 return right>x&&bottom>y?{x,y,right,bottom,w,h}:null;
}
let qrPreviewTimer=null;
const qrReadyStatus=document.getElementById("qrReadyStatus");
function showQrReady(target){
 if(!qrReadyStatus)return; // tolerate the immediately preceding cached app shell
 const label=target?Number(target.shelf)+"番・"+(target.mode==="in"?"入庫":"出庫")+"を認識":"";
 if(label!==qrReadyStatus.textContent)qrReadyStatus.textContent=label;
 qrReadyStatus.hidden=!label;
 qrPreview.classList.toggle("qr-ready",!!label);
}
function startQrReadyPreview(generation){
 clearInterval(qrPreviewTimer);
 if(!qrReadyStatus)return;
 qrPreviewTimer=setInterval(()=>{
  if(generation!==qrGeneration||!qrStream||qrBusy)return;
  if(document.hidden){showQrReady(null);return}
  try{
   const result=entryQrReadVideo(false,true)||entryQrReadVideo(true,true);
   showQrReady(result?parseEntryQr(result.data):null);
  }catch{showQrReady(null)}
 },650);
}
function stopQrCamera(){
 qrGeneration++;qrBusy=false;qrCapture.disabled=true;
 clearInterval(qrPreviewTimer);qrPreviewTimer=null;showQrReady(null);
 if(qrStream){qrStream.getTracks().forEach(track=>track.stop());qrStream=null}
 qrVideo.srcObject=null;
}
async function startQrCamera(){
 if(window.stockBusy||window.pickingBusy)return;
 if(!document.getElementById("scan").classList.contains("active"))showScreen("scan");
 stopQrCamera();
 const generation=qrGeneration;
 qrMessage.textContent="カメラを起動しています…";
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error("camera unavailable");
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
  if(generation!==qrGeneration||!document.getElementById("scan").classList.contains("active")||document.getElementById("app").hidden){stream.getTracks().forEach(t=>t.stop());return}
  qrStream=stream;qrVideo.srcObject=stream;await qrVideo.play();
  if(generation!==qrGeneration)return;
  layoutQrVideo();
  qrCapture.disabled=false;qrMessage.textContent="黄色の枠はQR認識の合図です。枠に合わせて撮影してください。";
  startQrReadyPreview(generation);
 }catch(error){if(generation!==qrGeneration)return;stopQrCamera();qrMessage.textContent="カメラを起動できません。カメラ許可を確認して開き直してください。"}
}
function parseEntryQr(value){
 const url=new URL(value);
 const path=p=>p.replace(/index\.html$/,"").replace(/\/$/,"");
 const modes=url.searchParams.getAll("mode"),shelves=url.searchParams.getAll("shelf");
 const mode=modes[0],shelf=shelves[0];
 if(url.origin!==location.origin||path(url.pathname)!==path(location.pathname)||modes.length!==1||shelves.length!==1||!["in","out"].includes(mode)||!/^(0[1-9]|[1-7][0-9])$/.test(shelf||""))throw Error("入出庫用のQRコードではありません。");
 return {mode,shelf};
}
function decodeEntryQrFrame({x,y,right,bottom,w,h},readCrop){
 const result=readCrop(x,y,right,bottom);
 if(result)return result;
 // Retry with the surrounding white margin, but don't accept the next QR on the sheet.
 const pad=Math.ceil(Math.min(right-x,bottom-y)/6);
 const left=Math.max(0,x-pad),top=Math.max(0,y-pad);
 const expanded=readCrop(left,top,Math.min(w,right+pad),Math.min(h,bottom+pad));
 if(!expanded?.location)return null;
 const points=["topLeftCorner","topRightCorner","bottomLeftCorner","bottomRightCorner"].map(k=>expanded.location[k]);
 if(points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
 const xs=points.map(p=>p.x+left),ys=points.map(p=>p.y+top);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const toleranceX=(right-x)*.08,toleranceY=(bottom-y)*.08;
 if((minX+maxX)/2<x||(minX+maxX)/2>right||(minY+maxY)/2<y||(minY+maxY)/2>bottom||
    minX<x-toleranceX||maxX>right+toleranceX||minY<y-toleranceY||maxY>bottom+toleranceY)return null;
 return expanded;
}
function entryQrContrast(rgba,width,height){
 const count=width*height, gray=new Uint8Array(count), histogram=new Uint32Array(256);
 for(let i=0,j=0;i<count;i++,j+=4){
  const value=(77*rgba[j]+150*rgba[j+1]+29*rgba[j+2]+128)>>8;
  gray[i]=value;histogram[value]++;
 }
 const cutoff=Math.max(1,Math.floor(count*.05));
 let low=0,high=255,left=0,right=0;
 while(low<255&&left+histogram[low]<cutoff)left+=histogram[low++];
 while(high>0&&right+histogram[high]<cutoff)right+=histogram[high--];
 if(high<=low)return gray;
 const gain=Math.min(6,255/(high-low)), midpoint=(high+low)/2;
 const sharpened=new Uint8ClampedArray(count);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  const g=gray[i];
  const sum=gray[x?i-1:i]+gray[x+1<width?i+1:i]+gray[y?i-width:i]+gray[y+1<height?i+width:i];
  sharpened[i]=128+gain*(g-midpoint+(4*g-sum)*.30);
 }
 return sharpened;
}
function entryQrZxing(gray,width,height,zxing){
 if(!zxing?.QRCodeReader||!zxing.HybridBinarizer||!zxing.BinaryBitmap||!zxing.RGBLuminanceSource)return null;
 try{
  const source=new zxing.RGBLuminanceSource(gray,width,height);
  const binary=new zxing.BinaryBitmap(new zxing.HybridBinarizer(source));
  const qr=new zxing.QRCodeReader().decode(binary);
  return {data:qr.getText()};
 }catch{return null}
}
function entryQrLocalThreshold(gray,width,height){
 const stride=width+1, integral=new Uint32Array(stride*(height+1)), binary=new Uint8Array(width*height);
 const radius=Math.max(3,Math.round(Math.min(width,height)/35));
 for(let y=0;y<height;y++)for(let x=0,sum=0;x<width;x++){
  sum+=gray[y*width+x];
  integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+sum;
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const l=Math.max(0,x-radius),t=Math.max(0,y-radius),r=Math.min(width,x+radius+1),b=Math.min(height,y+radius+1);
  const mean=(integral[b*stride+r]-integral[t*stride+r]-integral[b*stride+l]+integral[t*stride+l])/((r-l)*(b-t));
  binary[y*width+x]=gray[y*width+x]<mean-3?0:255;
 }
 return binary;
}
function entryQrReadPixels(rgba,width,height,{enhanced=false,alternate=false,jsqr,zxing}){
 if(!enhanced)return jsqr?.(rgba,width,height,{inversionAttempts:"attemptBoth"})||null;
 const gray=entryQrContrast(rgba,width,height);
 const prepared=new Uint8ClampedArray(width*height*4);
 function readEnhanced(data){
  for(let i=0,j=0;i<data.length;i++,j+=4){
   prepared[j]=prepared[j+1]=prepared[j+2]=data[i];
   prepared[j+3]=255;
  }
  return jsqr?.(prepared,width,height,{inversionAttempts:"attemptBoth"})||null;
 }
 const first=readEnhanced(gray)||(alternate?entryQrZxing(gray,width,height,zxing):null);
 if(first)return first;
 const local=entryQrLocalThreshold(gray,width,height);
 return readEnhanced(local)||(alternate?entryQrZxing(local,width,height,zxing):null);
}
function entryQrFocusedTiles({x,y,right,bottom},readTile,parse){
 const width=right-x,height=bottom-y;
 if(Math.min(width,height)<96)return null;
 const dx=Math.round(width*.145),dy=Math.round(height*.10);
 const hits=new Map();
 for(const tile of [[x+dx,y+dy,right,bottom-dy],[x,y+dy,right-dx,bottom-dy],[x+Math.round(dx/2),y+dy,right-Math.round(dx/2),bottom-dy]]){
  const result=readTile(...tile);
  if(!result)continue;
  try{
   const {mode,shelf}=parse(result.data);
   hits.set(mode+":"+shelf,result);
   if(hits.size>1)return null;
  }catch{}
 }
 return hits.size===1?hits.values().next().value:null;
}
function entryQrReadVideo(enhanced,preview=false,quick=false){
 if(!layoutQrVideo())throw Error("カメラ映像を準備しています。");
 const bounds=entryQrFrameBounds(qrVideo.getBoundingClientRect(),document.querySelector("#scan .scan-frame").getBoundingClientRect(),qrVideo.videoWidth,qrVideo.videoHeight);
 if(!bounds)throw Error("撮影枠を確認してください。");
 const {x,y,right,bottom}=bounds;
 function readCrop(left,top,endX,endY,focused=false){
  const width=endX-left,height=endY-top, maxSide=Math.max(width,height);
  const ratio=quick?Math.min(1,160/maxSide):preview?Math.min(enhanced?2:1,560/maxSide):enhanced?Math.min(2,768/maxSide):1;
  const square=focused&&width/height>=.75&&width/height<=1.33;
  qrCanvas.width=square?160:Math.max(1,Math.round(width*(focused?160/maxSide:ratio)));
  qrCanvas.height=square?160:Math.max(1,Math.round(height*(focused?160/maxSide:ratio)));
  qrContext.imageSmoothingEnabled=quick||!focused;
  if(quick)qrContext.imageSmoothingQuality="high";
  qrContext.drawImage(qrVideo,left,top,width,height,0,0,qrCanvas.width,qrCanvas.height);
  // ZXing has no outer corners; limit it to the original frame, never the expanded crop.
  const exact=left===x&&top===y&&endX===right&&endY===bottom;
  const rgba=qrContext.getImageData(0,0,qrCanvas.width,qrCanvas.height).data;
  const result=(focused?entryQrReadPixels(rgba,qrCanvas.width,qrCanvas.height,{jsqr:window.jsQR}):null)||
   entryQrReadPixels(rgba,qrCanvas.width,qrCanvas.height,{enhanced,alternate:enhanced&&(exact||focused),jsqr:window.jsQR,zxing:window.ZXing});
  if(!result?.location||ratio===1)return result;
  const location={};
  for(const k of ["topLeftCorner","topRightCorner","bottomLeftCorner","bottomRightCorner"]){
   const point=result.location[k];
   if(point)location[k]={x:point.x*width/qrCanvas.width,y:point.y*height/qrCanvas.height};
  }
  return {data:result.data,location};
 }
 // A yellow preview never uses the padded area around the visible guide.
 const result=preview?readCrop(x,y,right,bottom):decodeEntryQrFrame(bounds,readCrop);
 if(result||(!enhanced&&!quick))return result;
 // At close range the border and surrounding print can affect contrast.
 // Inspect smaller crops entirely inside the guide and reject disagreement.
 return entryQrFocusedTiles(bounds,(...rect)=>readCrop(...rect,true),parseEntryQr);
}
async function captureEntryQr(){
 if(qrBusy||!qrStream)return;
 if(!qrVideo.videoWidth||!qrVideo.videoHeight){qrMessage.textContent="カメラ映像を準備しています。少し待って撮影してください。";return}
 const generation=qrGeneration;
 qrBusy=true;qrCapture.disabled=true;
 try{
  if(typeof window.jsQR!=="function"&&!window.ZXing?.QRCodeReader)throw Error("QR読み取り機能を読み込めません。再読み込みしてください。");
  let result=entryQrReadVideo(false);
  if(!result)qrMessage.textContent="読み取り中… 枠を合わせたままお待ちください。";
  // Sample the exact guide several times while autofocus settles. These
  // bounded, smaller reads avoid heavy enhancement between each frame.
  // Do not reuse pre-shutter or previous camera frames.
  for(const [wait,boost] of [[65,false],[65,false],[65,false],[65,false],[75,true],[160,true]]){
   if(result)break;
   await new Promise(resolve=>setTimeout(resolve,wait));
   if(generation!==qrGeneration||!qrStream)return;
   result=boost?entryQrReadVideo(true):entryQrReadVideo(false,true,true);
  }
  if(!result)throw Error("読み取れませんでした。QRを1つだけ白い余白ごと枠内に入れてください。近くで全体が入らないときは「近距離用：全体を映す」を試してください。");
  const {mode,shelf}=parseEntryQr(result.data);
  stopQrCamera();
  resetEntryFields();
  document.getElementById("entryTitle").textContent=mode==="in"?"入庫登録":"出庫登録";
 document.getElementById("entryTitle").dataset.mode=mode;
  document.getElementById("entryShelf").value=shelf;
  document.getElementById("entryQrStatus").textContent=shelf+"番棚下を読み取りました";
  document.getElementById("entryMessage").textContent="商品のバーコードを撮影してください。";
  document.getElementById("entryForm").dataset.mode=mode;
  document.getElementById("entryOperator").textContent=operatorName();
  showScreen("entry");
 }catch(error){if(generation===qrGeneration){showQrReady(null);qrMessage.textContent=error.message||"読み取れませんでした。再撮影してください。";}}
 finally{if(generation===qrGeneration){qrBusy=false;qrCapture.disabled=!qrStream;}}
}
qrCapture.addEventListener("click",captureEntryQr);
document.getElementById("startQrButton").addEventListener("click",startQrCamera);
const qrViewToggle=document.getElementById("qrViewToggle");
qrViewToggle?.addEventListener("click",()=>{
 if(qrBusy||!qrStream)return;
 const wide=qrPreview.classList.toggle("qr-wide");
 qrViewToggle.textContent=wide?"画面いっぱいに戻す":"近距離用：全体を映す";
 qrViewToggle.setAttribute("aria-pressed",String(wide));
 showQrReady(null);
 layoutQrVideo();
 qrMessage.textContent=wide?"全体表示。QRを1つだけ枠内に合わせて撮影してください。":"黄色の枠はQR認識の合図です。枠に合わせて撮影してください。";
});
document.getElementById("stopCameraButton").addEventListener("click",()=>{stopQrCamera();goBack()});
window.addEventListener("pagehide",stopQrCamera);
const barcodeScanners={};
const barcodeHints=new Map();
if(window.ZXing)barcodeHints.set(ZXing.DecodeHintType.TRY_HARDER,true);
function stopBarcodeScanner(kind){
 const s=barcodeScanners[kind];if(!s)return;
 s.generation++;s.active=false;s.busy=false;s.capture.disabled=false;s.capture.textContent="撮影";
 if(s.stream)s.stream.getTracks().forEach(track=>track.stop());
 s.stream=null;s.video.pause();s.video.srcObject=null;
 s.camera.hidden=true;s.actions.hidden=true;
}
// Bring the preview and both shutter controls into the usable phone viewport.
function revealBarcodeControls(s,generation,behavior="smooth"){
 requestAnimationFrame(()=>{
  if(s.generation!==generation||s.camera.hidden||s.actions.hidden||!s.camera.getClientRects().length)return;
  const dialog=s.camera.closest("dialog[open]");
  if(dialog){s.actions.scrollIntoView({block:"nearest",behavior:"auto"});return}
  const viewport=window.visualViewport;
  const top=viewport?.offsetTop||0;
  const bottom=top+(viewport?.height||window.innerHeight)-16;
  const header=document.querySelector(".topbar");
  const usableTop=Math.max(top,header?.getBoundingClientRect().bottom||0)+12;
  const camera=s.camera.getBoundingClientRect();
  const actions=s.actions.getBoundingClientRect();
  if(camera.top>=usableTop&&actions.bottom<=bottom)return;
  // Prioritize the capture and clear buttons when the entire block cannot fit.
  const shift=actions.bottom>bottom?actions.bottom-bottom:camera.top-usableTop;
  if(Math.abs(shift)>1)window.scrollBy({top:shift,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":behavior});
 });
}
async function startBarcodeScanner(kind){
 const s=barcodeScanners[kind];stopBarcodeScanner(kind);
 const generation=s.generation;
 s.camera.hidden=false;s.actions.hidden=false;s.message.textContent="カメラを起動しています…";
 if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur();
 revealBarcodeControls(s,generation);
 if(!navigator.mediaDevices?.getUserMedia){s.message.textContent="このブラウザではカメラを利用できません。";return}
 try{
  s.active=true;
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30,max:30}}});
  if(generation!==s.generation){stream.getTracks().forEach(t=>t.stop());return}
  s.stream=stream;s.video.srcObject=stream;await s.video.play();
  if(generation!==s.generation)return;
  const track=s.stream.getVideoTracks()[0];
  if(track?.applyConstraints){try{
   const caps=track.getCapabilities?track.getCapabilities():{},advanced={};
   if(caps.focusMode?.includes("continuous"))advanced.focusMode="continuous";
   if(caps.exposureMode?.includes("continuous"))advanced.exposureMode="continuous";
   if(caps.whiteBalanceMode?.includes("continuous"))advanced.whiteBalanceMode="continuous";
   if(Object.keys(advanced).length)await track.applyConstraints({advanced:[advanced]});
  }catch(e){console.debug("カメラ自動調整は端末側に委ねます",e)}}
  if(generation!==s.generation)return;
  s.message.textContent="バーコードを枠内に合わせ、撮影してください。";
  revealBarcodeControls(s,generation);
 }catch(e){if(generation!==s.generation)return;stopBarcodeScanner(kind);s.message.textContent="カメラを起動できません。ブラウザのカメラ許可を確認してください。";console.error(e)}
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
 const generation=s.generation;
 s.busy=true;s.capture.textContent="読取中...";s.capture.disabled=true;
 try{
  const canvas=document.createElement("canvas");canvas.width=s.video.videoWidth;canvas.height=s.video.videoHeight;
  canvas.getContext("2d",{willReadFrequently:true}).drawImage(s.video,0,0,canvas.width,canvas.height);
  const imageUrl=canvas.toDataURL("image/jpeg",0.96),reader=new ZXing.BrowserMultiFormatReader(barcodeHints);
  let result=null,lastError=null;
  for(let attempt=0;attempt<3&&!result;attempt++){try{result=await reader.decodeFromImageUrl(imageUrl)}catch(e){lastError=e;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,120))}}
  if(generation!==s.generation)return;
  if(!result){s.message.textContent="読み取れませんでした。バーコードを枠内に大きく映し、画面をタップしてピントを合わせて再撮影してください。";console.debug("Barcode not found",lastError);return}
  const raw=String(result.text).replace(/\s/g,"");
  let code=raw;
  if(/^\d{12}$/.test(code))code="0"+code;
  if(!/^\d{13}$/.test(code)){s.message.textContent="13桁のPOSバーコードを読み取ってください。";return}
  s.onResult(code);if(kind!=="entry")s.message.textContent="読み取り成功："+code;stopBarcodeScanner(kind);
  if(kind==="entry")revealEntryQuantity();
 }catch(e){if(generation===s.generation){s.message.textContent="読み取りに失敗しました。位置や明るさを調整して再撮影してください。";console.error(e)}}
 finally{if(generation===s.generation){s.busy=false;s.capture.disabled=false;s.capture.textContent="撮影"}}
}
function createBarcodeScanner(kind,ids,onResult){
 const s={video:document.getElementById(ids.video),camera:document.getElementById(ids.camera),actions:document.getElementById(ids.actions),message:document.getElementById(ids.message),capture:document.getElementById(ids.capture),stream:null,active:false,busy:false,generation:0,onResult};
 barcodeScanners[kind]=s;
 if(ids.start)document.getElementById(ids.start).addEventListener("click",()=>startBarcodeScanner(kind));
 s.capture.addEventListener("click",()=>captureBarcodeFor(kind));
 document.getElementById(ids.clear).addEventListener("click",()=>{s.message.textContent="クリアしました。バーコードを枠内に合わせて再撮影してください。";s.camera.classList.remove("focused")});
 s.camera.addEventListener("click",event=>focusBarcodeCamera(kind,event));
}
window.installCorrectionBarcodeScanner=(ids,onResult)=>{
 createBarcodeScanner("correction",ids,onResult);
 return ()=>stopBarcodeScanner("correction");
};
window.addEventListener("pagehide",()=>stopBarcodeScanner("correction"));
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopBarcodeScanner("correction")});
createBarcodeScanner("picking",{video:"pickScanVideo",camera:"pickScanCamera",actions:"pickScanActions",message:"pickScanMessage",capture:"pickScanCapture",clear:"pickScanClear"},code=>window.pickingBarcodeResult?.(code));
window.startPickingBarcode=()=>startBarcodeScanner("picking");
window.stopPickingBarcode=()=>stopBarcodeScanner("picking");
window.addEventListener("pagehide",window.stopPickingBarcode);
document.addEventListener("visibilitychange",()=>{if(document.hidden)window.stopPickingBarcode()});
createBarcodeScanner("entry",{start:"startEntryBarcodeButton",video:"entryBarcodeVideo",camera:"entryBarcodeCamera",actions:"entryBarcodeActions",message:"entryBarcodeMessage",capture:"captureEntryBarcodeButton",clear:"clearEntryBarcodeButton"},code=>{
 document.getElementById("entryPos").value=code;
 const product=productCatalog[code];
 document.getElementById("entryProductName").value=product?.name||"";
 document.getElementById("entryBarcodeMessage").textContent=product?"商品を読み取りました："+product.name:"バーコードを読み取りました。商品マスタにない場合は登録できません。POSを確認してください。";
});
createBarcodeScanner("product",{start:"startBarcodeButton",video:"barcodeVideo",camera:"productBarcodeCamera",actions:"productBarcodeActions",message:"barcodeMessage",capture:"captureProductBarcodeButton",clear:"clearProductBarcodeButton"},code=>{
 document.getElementById("productPosQuery").value=code;
 activateProductSearchMode("pos",false);
 document.getElementById("searchProductButton").click();
 document.getElementById("barcodeMessage").textContent="読み取り成功："+code+"。検索ボタンを押してください。";
});
document.getElementById("entryForm").addEventListener("submit",event=>{event.preventDefault();if(!window.submitStockEntry){document.getElementById("entryMessage").textContent="在庫機能を読み込めません。再読み込みしてください。";return}window.submitStockEntry(event.currentTarget);});
function activateProductSearchMode(mode,focus=true){
 window.clearProductStock?.();
 document.getElementById("productResults").replaceChildren();
 document.querySelectorAll("[data-search-mode]").forEach(b=>b.classList.toggle("active",b.dataset.searchMode===mode));
 document.getElementById("posSearchPanel").hidden=mode!=="pos";
 document.getElementById("barcodeSearchPanel").hidden=mode!=="barcode";
 document.getElementById("nameSearchPanel").hidden=mode!=="name";
 document.getElementById("clearProductNameButton").hidden=mode!=="name";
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
function normalizeProductName(value){
 return normalizeSearch(value).normalize("NFD")
  .replace(/[\u30A1-\u30F6\u30FD-\u30FE]/gu,kana=>String.fromCharCode(kana.charCodeAt(0)-0x60))
  .normalize("NFC");
}
async function loadProductCatalog(){
 try{
  const response=await fetch("./products.json",{cache:"no-cache"});
  if(!response.ok)throw new Error("catalog fetch failed");
  const data=await response.json();
  productCatalog=data&&typeof data==="object"?data:{};
  catalogReady=true;
  window.dispatchEvent(new Event("stock-catalog-ready"));
  catalogStatus.textContent="商品マスタ "+Object.keys(productCatalog).length.toLocaleString("ja")+"件を読み込みました。";
 }catch(error){catalogStatus.textContent="商品マスタを読み込めません。通信状態を確認してください。"}
}
function selectProduct(pos){
 const product=productCatalog[pos];if(!product)return;
 document.getElementById("productPosQuery").value=pos;
 window.showProductStock?.(pos,product.name);
 productResults.replaceChildren();
 const message=document.createElement("p");message.className="muted";message.textContent="選択しました："+product.name+"（"+pos+"）";productResults.append(message);
}
function renderProductResults(matches){
 productResults.replaceChildren();
 if(!matches.length){const p=document.createElement("p");p.className="empty";p.textContent="該当する商品が見つかりません。POSまたは商品名を確認してください。";productResults.append(p);return}
 const summary=document.createElement("p");summary.className="muted";summary.textContent=matches.length+"件表示（最大50件）";productResults.append(summary);
 matches.forEach(([pos,product])=>{const button=document.createElement("button");button.type="button";button.className="product-result";const name=document.createElement("b");name.textContent=product.name;const code=document.createElement("small");code.textContent=pos;button.append(name,code);button.addEventListener("click",()=>selectProduct(pos));productResults.append(button)});
}
document.getElementById("clearProductNameButton").addEventListener("click",()=>{
 if(document.querySelector("[data-search-mode].active")?.dataset.searchMode!=="name")return;
 const input=document.getElementById("productNameQuery");
 input.value="";
 productResults.replaceChildren();
 window.clearProductStock?.();
 if(catalogReady)catalogStatus.textContent="商品マスタ "+Object.keys(productCatalog).length.toLocaleString("ja")+"件を読み込みました。";
 input.focus({preventScroll:true});
});
document.getElementById("searchProductButton").addEventListener("click",()=>{
 const mode=document.querySelector("[data-search-mode].active")?.dataset.searchMode;
 if(mode==="barcode"){catalogStatus.textContent="バーコードを撮影してください。";return}
 const raw=mode==="pos"?document.getElementById("productPosQuery").value:document.getElementById("productNameQuery").value;
 const value=mode==="pos"?normalizeSearch(raw):normalizeProductName(raw);
 if(!value){catalogStatus.textContent="検索する値を入力してください。";return}
 if(!catalogReady){catalogStatus.textContent="商品マスタを読み込み中です。少し待って再検索してください。";return}
 if(mode==="pos"&&!/^\d{13}$/.test(value)){catalogStatus.textContent="POS番号は13桁で入力してください。";return}
 const matches=Object.entries(productCatalog).filter(([pos,product])=>mode==="pos"?pos.includes(value):normalizeProductName(product.name).includes(value)).slice(0,50);
 window.clearProductStock?.();
 renderProductResults(matches);
 if(matches.length===1)selectProduct(matches[0][0]);
});
document.getElementById("entryPos").addEventListener("input",event=>{
 const pos=event.currentTarget.value.replace(/\s/g,"");
 const complete=/^[0-9]{13}$/.test(pos);
 const name=complete&&catalogReady?productCatalog[pos]?.name:"";
 document.getElementById("entryProductName").value=name||"";
 if(event.isComposing||!document.getElementById("entry").classList.contains("active")||entryChangeBlocked())return;
 const message=document.getElementById("entryBarcodeMessage");
 if(!complete){message.textContent="";return}
 if(!name){
  message.textContent=catalogReady?"商品マスタにないPOSです。番号を確認してください。":"商品マスタを読み込み中です。少し待ってPOSを確認してください。";
  return;
 }
 stopBarcodeScanner("entry");
 message.textContent="商品を確認しました："+name;
 revealEntryQuantity(true);
});
window.stockCatalogLookup=pos=>catalogReady?productCatalog[pos]?.name||null:null;
loadProductCatalog();



const shareButton=document.getElementById("shareButton"),shareDialog=document.getElementById("shareDialog"),closeShareButton=document.getElementById("closeShareButton"),copyLinkButton=document.getElementById("copyLinkButton"),nativeShareButton=document.getElementById("nativeShareButton"),showQrButton=document.getElementById("showQrButton"),shareUrlText=document.getElementById("shareUrlText"),shareQrPanel=document.getElementById("shareQrPanel"),shareQrCode=document.getElementById("shareQrCode"),shareMessage=document.getElementById("shareMessage");
function getShareUrl(){const url=new URL(window.location.href);url.searchParams.delete("mode");url.searchParams.delete("shelf");url.hash="";return url.toString()}
function openShareDialog(){shareUrlText.textContent=getShareUrl();shareMessage.textContent="";shareQrPanel.hidden=true;shareQrCode.replaceChildren();shareDialog.hidden=false;closeShareButton.focus()}
function closeShareDialog(){shareDialog.hidden=true;shareButton.focus()}
shareButton.addEventListener("click",openShareDialog);closeShareButton.addEventListener("click",closeShareDialog);shareDialog.addEventListener("click",event=>{if(event.target===shareDialog)closeShareDialog()});document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!shareDialog.hidden)closeShareDialog()});
async function copyShareUrl(){try{await navigator.clipboard.writeText(getShareUrl())}catch{const field=document.createElement("textarea");field.value=getShareUrl();field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("copy failed")}shareMessage.textContent="リンクをコピーしました。"}
copyLinkButton.addEventListener("click",async()=>{try{await copyShareUrl()}catch{shareMessage.textContent="コピーできませんでした。URLを長押ししてコピーしてください。"}});
nativeShareButton.addEventListener("click",async()=>{if(!navigator.share){try{await copyShareUrl()}catch{shareMessage.textContent="共有機能が使えません。リンクをコピーしてください。"};return}try{await navigator.share({title:"棚下在庫管理｜伊達店",text:"棚下在庫管理アプリ",url:getShareUrl()})}catch(error){if(error.name!=="AbortError")shareMessage.textContent="共有できませんでした。リンクをコピーしてください。"}});
showQrButton.addEventListener("click",()=>{shareQrPanel.hidden=false;shareQrCode.replaceChildren();if(typeof QRCode==="undefined"){shareMessage.textContent="QRコードを読み込めませんでした。通信状態を確認してください。";return}new QRCode(shareQrCode,{text:getShareUrl(),width:220,height:220,colorDark:"#172b4d",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});shareMessage.textContent=""});
