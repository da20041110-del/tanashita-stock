import {measure,loadSizes,missingReason} from "./capacity-core.js?v=exterior2";

let loading;
const unavailable="サイズ表を取得・検証できません。寸法を確認できない商品は未計測です。";
function sizes(){
  if(!loading) loading=loadSizes().catch(()=>{loading=null;return null});
  return loading;
}

function showLegend(screen){
  if(screen.querySelector(".capacity-key")) return;
  const key=document.createElement("div");
  key.className="capacity-key";
  for(const [state,text] of [["low","50%未満"],["middle","50%以上80%未満"],["high","80%以上"],["unknown","一部未計測・未計測"]]){
    const label=document.createElement("span");
    label.dataset.capacity=state;
    label.textContent=text;
    key.append(label);
  }
  screen.querySelector("h2").after(key);
}

export function summary(m){
  if(!m) return ["確認不可","在庫数を確認してください","unknown"];
  const {known,total,used,shelf,missing,labels}=m;
  // Remove floating point noise before comparing and displaying the same percentage.
  const percent=m.percent===null?null:Number(m.percent.toFixed(10));
  const partial=known<total;
  const rounded=percent>100?Math.ceil(percent*10)/10:Math.floor(percent*10)/10;
  const rate=percent===null?"未計測":percent>0&&percent<0.1?"0.1%未満":rounded+"%";
  const volume=used===null?"—":used>0&&used<0.001?"0.001 L未満":+used.toFixed(3)+" L";
  const details=[total?"点数把握 "+known+"/"+total+"点（"+Math.floor(known*100/total)+"%）":"在庫なし"];
  if(!partial&&total) details.push("未計測0点");
  if(partial) details.push("未計測"+(total-known)+"点（"+missing+"種類）");
  details.push(...labels);
  if(partial){
    const knownVolume=used===null?"計算できた商品の容量目安　未計測":"計算できた商品の容量目安 "+volume+" / 棚 "+shelf.liters+" L";
    return [knownVolume,(known?"一部未計測":"未計測")+" · "+details.join(" · "),"unknown"];
  }
  if(percent>100) details.push("容量超過・棚寸法と商品サイズを確認");
  return [rate+"　"+volume+" / "+shelf.liters+" L",details.join(" · "),
    percent>=80?"high":percent>=50?"middle":"low"];
}

function put(node,m){
  const [value,detail,state]=summary(m);
  const strong=document.createElement("strong"), small=document.createElement("small");
  strong.textContent=m&&m.known===m.total&&m.total?"計算できた商品の容量目安 "+value:value;
  small.textContent=detail;
  node.dataset.capacity=state;
  node.replaceChildren(strong,small);
}

export async function renderMap(items,current){
  const status=document.getElementById("capacityMap");
  status.textContent="サイズ表を確認中…";

  const grouped=new Map();
  for(const item of items){
    if(!grouped.has(item.shelfNo)) grouped.set(item.shelfNo,[]);
    grouped.get(item.shelfNo).push(item);
  }
  const index=await sizes();
  if(!current()) return;
  status.textContent=index?"商品外寸・梱包寸法の目安です。箱や重ね方で実際の収納量は変わります。濃いグレーは一部未計測または未計測です。":unavailable;
  showLegend(document.getElementById("map"));
  for(const b of document.querySelectorAll(".map-shelf")){
    const id=b.textContent;
    const m=measure(id,grouped.get(id)||[],index);
    const [value,detail,state]=summary(m);
    b.dataset.condition=!m||m.percent===null?"unknown":m.total===0?"empty":
      m.known<m.total?"partial":m.percent>100?"over":"known";
    b.style.setProperty("--fill",state==="unknown"?"100%":Math.min(100,m.percent)+"%");
    b.dataset.capacity=state;
    b.title="No."+b.textContent+" "+value+" "+detail;
    b.setAttribute("aria-label",b.title);
    if(document.getElementById("mapJump").value===id)document.getElementById("mapReading").textContent=b.title;
  }
}

export async function renderShelf(target,id,items){
  const node=document.createElement("div");
  node.className="stock-row";
  target.firstChild.after(node);
  const index=await sizes();
  if(!node.isConnected) return;
  const m=measure(id,items,index);
  showLegend(document.getElementById("shelf"));
  put(node,m);
  if(m){
    const {w,h,d}=m.shelf;
    node.append("概算 · 幅 "+w+" × 高さ "+h+" × 奥行 "+d+" cm · 収納可否は形や隙間で変わります。");
  }
  if(!index) node.append(unavailable);
  target.querySelectorAll(".stock-row small").forEach((line,i)=>{
    if(!i) return;
    const size=index?.get(items[i-1].pos);
    line.append(size?" · "+size.liters+" L/点（"+size.label+"）":" · 未計測（"+missingReason(index,items[i-1].pos)+"）");
  });
}

export function compactReading(m){
  const [,detail,state]=summary(m);
  if(!m||m.known<m.total)return {state,text:"未計測"+(m?.known?"（一部）":""),detail};
  const percent=Number(m.percent.toFixed(10));
  const value=percent>100?Math.ceil(percent*10)/10:Math.floor(percent*10)/10;
  return {state,text:"容量目安 "+(percent>0&&percent<0.1?"0.1%未満":value+"%"),detail};
}
export async function renderAll(items,current){
  const screen=document.getElementById("all");
  const status=document.getElementById("allCapacityStatus");
  status.textContent="サイズを確認中…";
  const grouped=new Map();
  for(const item of items){
    if(!grouped.has(item.shelfNo))grouped.set(item.shelfNo,[]);
    grouped.get(item.shelfNo).push(item);
  }
  const index=await sizes();
  if(!current())return;
  showLegend(screen);
  status.textContent=index?"商品外寸・梱包寸法の目安です。箱や重ね方で変わります。濃いグレーは未計測を含みます。":unavailable;
  for(const b of screen.querySelectorAll(".shelf-item[data-shelf]")){
    const m=measure(b.dataset.shelf,grouped.get(b.dataset.shelf)||[],index);
    const {state,text,detail}=compactReading(m);
    b.dataset.capacity=state;
    const label=document.createElement("small");
    label.textContent=text;
    b.append(label);
    b.setAttribute("aria-label",b.textContent+" "+detail);
  }
}
