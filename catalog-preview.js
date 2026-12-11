import {decodeCatalogFile,parseDelimited,previewCatalog} from "./catalog-import-core.js?v=preview1";
export function installCatalogPreview({authorized}){
 const $=id=>document.getElementById(id),panel=$("catalogPreviewPanel"),file=$("catalogFile"),status=$("catalogPreviewStatus"),details=$("catalogPreviewDetails");
 let generation=0;
 function reset(){generation++;panel.hidden=true;file.value="";status.textContent="";details.replaceChildren()}
 $("adminCatalogPreviewButton").addEventListener("click",()=>{if(!authorized())return;reset();panel.hidden=false;file.focus()});
 $("catalogPreviewClose").addEventListener("click",reset);
 for(const id of ["catalogFile","catalogDelimiter","catalogEncoding","catalogHeader","catalogPosColumn","catalogNameColumn"])$(id).addEventListener("change",()=>{generation++;status.textContent="";details.replaceChildren()});
 $("catalogPreviewRun").addEventListener("click",async()=>{
  if(!authorized()||panel.hidden)return;
  const token=++generation,valid=()=>token===generation&&authorized()&&!panel.hidden;
  details.replaceChildren();status.textContent="確認しています…";
  try{
   const selected=file.files[0];if(!selected)throw Error("TXTまたはCSVを選択してください。");
   if(!/\.(txt|csv|tsv)$/i.test(selected.name))throw Error("TXT・CSV・TSVのみ対応しています。ExcelはCSVに保存してください。");
   if(selected.size>16*1024*1024)throw Error("ファイルが16MBを超えています。");
   const text=decodeCatalogFile(await selected.arrayBuffer(),$("catalogEncoding").value);
   const rows=parseDelimited(text,$("catalogDelimiter").value==="tab"?"\t":",");
   const res=await fetch("./products.json",{cache:"no-store"});if(!res.ok)throw Error("現在の商品マスタを取得できません。");
   const existing=await res.json();
   if(!valid())return;
   const result=previewCatalog(rows,{header:$("catalogHeader").checked,posColumn:Number($("catalogPosColumn").value)-1,nameColumn:Number($("catalogNameColumn").value)-1,existing});
   const add=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;details.append(el)};
   add("p","読み込み "+result.unique+"件／追加 "+result.added+"件／名称変更 "+result.updated+"件／変更なし "+result.unchanged+"件");
   add("p","リストにない既存商品 "+result.retained+"件（維持予定）／同一重複 "+result.duplicates+"件／不正行 "+result.invalid+"件");
   for(const e of result.errors)add("p","データ行 "+e.line+": "+e.reason);
   if(result.changes.length)add("h3","変更候補（最大30件）");
   for(const c of result.changes)add("p",c.pos+"："+(c.before??"新規")+" → "+c.after);
   status.textContent=result.canProceed?"確認完了。プレビューのみで保存は行いません。":"不正な行または空のリストがあります。保存は行いません。";
  }catch(e){if(valid())status.textContent=e.message||"ファイルの確認に失敗しました。"}
 });
 return {reset};
}
