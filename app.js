const shelfNumbers=Array.from({length:79},(_,i)=>String(i+1).padStart(2,"0"));
function fillShelfSelect(select){shelfNumbers.forEach(n=>{const option=document.createElement("option");option.value=n;option.textContent="No."+n;select.append(option)})}
document.querySelectorAll('select[name="shelf"]').forEach(fillShelfSelect);
fillShelfSelect(document.getElementById("shelfQuery"));
const shelfList=document.getElementById("shelfList");
shelfNumbers.forEach(n=>{const item=document.createElement("div");item.className="shelf-item";item.textContent="No."+n+" · --";shelfList.append(item)});
function showScreen(id){document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("active",s.id===id));window.scrollTo({top:0,behavior:"smooth"})}
document.querySelectorAll("[data-screen]").forEach(button=>button.addEventListener("click",()=>showScreen(button.dataset.screen)));
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
