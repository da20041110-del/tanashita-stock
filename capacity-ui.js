import {measure,createSizeRefresh,missingReason,sizeForItem,createEntrySizeCheck} from "./capacity-core.js?v=capacity-release";

const unavailable="サイズ表を取得・検証できません。寸法を確認できない商品は未計測です。";
let refresh;
function sizes(){
  if(!refresh)refresh=createSizeRefresh((...args)=>fetch(...args),Date.now,45000);
  return refresh().catch(()=>({index:null,latest:false}));
}
export const checkEntrySize=createEntrySizeCheck(sizes);
const activeViews=new Map();
let tracking=false;
function watch(id,current,render){
  activeViews.set(id,{current,render});
  if(tracking||typeof window==="undefined")return;
  tracking=true;
  const tick=()=>{
    if(document.visibilityState!=="visible")return;
    for(const [id,view] of activeViews){
      if(!view.current()){activeViews.delete(id);continue}
      if(document.getElementById(id)?.classList.contains("active"))void view.render().catch(()=>{});
    }
  };
  window.addEventListener("pageshow",tick);
  document.addEventListener("visibilitychange",tick);
  window.addEventListener("online",tick);
  window.addEventListener("stock-catalog-ready",tick);
  setInterval(tick,60000);
}
function sizeNotice(result){
  if(!result.index)return unavailable;
  if(!result.latest||!result.patternsLatest||result.estimatesLatest===false)return "一部の最新サイズ表を取得できないため、確認済みのサイズを表示中です。";
  return "サイズ表は表示中も1分ごとに確認します。";
}

function showLegend(screen){
  if(screen.querySelector(".capacity-key")) return;
  const key=document.createElement("div");
  key.className="capacity-key";
  for(const [state,text] of [["empty","0%（空き）"],["low","0%超〜50%未満"],["middle","50%以上80%未満"],["high","80%以上"],["unknown","一部未計測・未計測"]]){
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
  async function draw(){
    const result=await sizes(),index=result.index;
    if(!current()) return;
    status.textContent="商品外寸・梱包寸法・店頭実測パターンの目安です。箱や重ね方で実際の収納量は変わります。濃いグレーは一部未計測または未計測です。"+sizeNotice(result);
    showLegend(document.getElementById("map"));
    for(const b of document.querySelectorAll(".map-shelf")){
      const id=b.textContent;
      const m=measure(id,grouped.get(id)||[],index,result.patterns);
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
  watch("map",current,draw);
  await draw();
}

export async function renderShelf(target,id,items,current=()=>true){
  const node=document.createElement("div");
  node.className="stock-row";
  target.firstChild.after(node);
  const lines=Array.from(target.querySelectorAll(".stock-row small"),line=>({line,text:line.textContent}));
  const fresh=()=>node.isConnected&&current();
  async function draw(){
    const result=await sizes(),index=result.index;
    if(!fresh())return;
    const m=measure(id,items,index,result.patterns);
    showLegend(document.getElementById("shelf"));
    put(node,m);
    if(m){
      const {w,h,d}=m.shelf;
      node.append("概算 · 幅 "+w+" × 高さ "+h+" × 奥行 "+d+" cm · 収納可否は形や隙間で変わります。");
    }
    node.append(sizeNotice(result));
    lines.forEach(({line,text},i)=>{
      const size=sizeForItem(index,items[i].pos,result.patterns);
      line.textContent=text+(size?" · "+size.liters+" L/点（"+size.label+"）":" · 未計測（"+missingReason(index,items[i].pos)+"）");
    });
  }
  watch("shelf",fresh,draw);
  await draw();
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
  async function draw(){
    const result=await sizes(),index=result.index;
    if(!current())return;
    showLegend(screen);
    status.textContent="商品外寸・梱包寸法・店頭実測パターンの目安です。箱や重ね方で変わります。濃いグレーは未計測を含みます。"+sizeNotice(result);
    for(const b of screen.querySelectorAll(".shelf-item[data-shelf]")){
      const m=measure(b.dataset.shelf,grouped.get(b.dataset.shelf)||[],index,result.patterns);
      const {state,text,detail}=compactReading(m);
      b.dataset.capacity=state;
      if(m?.total===0)b.dataset.condition="empty";
      else delete b.dataset.condition;
      const existing=b.querySelector("[data-size-reading]");
      const label=existing||document.createElement("small");
      label.dataset.sizeReading="";
      label.textContent=text;
      if(!existing)b.append(label);
      b.setAttribute("aria-label",b.textContent+" "+detail);
    }
  }
  watch("all",current,draw);
  await draw();
}
