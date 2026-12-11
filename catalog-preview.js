import {decodeCatalogFile,parseDelimited,parseExcelPaste,previewCatalog} from "./catalog-import-core.js?v=paste1";
export function installCatalogPreview({authorized}){
 const $=id=>document.getElementById(id),panel=$("catalogPreviewPanel"),file=$("catalogFile"),status=$("catalogPreviewStatus"),details=$("catalogPreviewDetails");
 const mode=$("catalogInputMode"),paste=$("catalogPaste"),pastePanel=$("catalogPasteFields"),filePanel=$("catalogFileFields");
 let generation=0;
 function invalidate(){generation++;status.textContent="";details.replaceChildren()}
 function renderMode(){pastePanel.hidden=mode.value!=="paste";filePanel.hidden=mode.value!=="file";invalidate()}
 function reset(){panel.hidden=true;file.value="";paste.value="";mode.value="paste";renderMode()}
 $("adminCatalogPreviewButton").addEventListener("click",()=>{if(!authorized())return;reset();panel.hidden=false;paste.focus()});
 $("catalogPreviewClose").addEventListener("click",reset);
 mode.addEventListener("change",renderMode);
 paste.addEventListener("input",invalidate);
 for(const id of ["catalogFile","catalogDelimiter","catalogEncoding","catalogHeader","catalogPosColumn","catalogNameColumn"])$(id).addEventListener("change",invalidate);
 renderMode();
 $("catalogPreviewRun").addEventListener("click",async()=>{
  if(!authorized()||panel.hidden)return;
  const token=++generation,valid=()=>token===generation&&authorized()&&!panel.hidden;
  details.replaceChildren();status.textContent="確認しています…";
  try{
   let rows,options;
   if(mode.value==="paste"){
    const parsed=parseExcelPaste(paste.value);
    rows=parsed.rows;options={header:parsed.header,posColumn:0,nameColumn:1};
   }else{
    const selected=file.files[0];if(!selected)throw Error("TXT・CSV・TSVファイルを選択してください。");
    if(!/\.(txt|csv|tsv)$/i.test(selected.name))throw Error("TXT・CSV・TSVのみ対応しています。Excelは2列を貼り付けるかCSVに保存してください。");
    if(selected.size>16*1024*1024)throw Error("ファイルが16MBを超えています。");
    const text=decodeCatalogFile(await selected.arrayBuffer(),$("catalogEncoding").value);
    rows=parseDelimited(text,$("catalogDelimiter").value==="tab"?"\t":",");
    options={header:$("catalogHeader").checked,posColumn:Number($("catalogPosColumn").value)-1,nameColumn:Number($("catalogNameColumn").value)-1};
   }
   if(!valid())return;
   const res=await fetch("./products.json",{cache:"no-store"});if(!res.ok)throw Error("現在の商品マスタを取得できません。");
   const existing=await res.json();
   if(!valid())return;
   const result=previewCatalog(rows,{...options,existing});
   const add=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;details.append(el)};
   add("p","現在の商品数 "+Object.keys(existing).length+"件");
   add("p","読み込み "+result.unique+"件／追加 "+result.added+"件／名称変更 "+result.updated+"件／変更なし "+result.unchanged+"件");
   add("p","リストにない既存商品 "+result.retained+"件（維持予定）／同一重複 "+result.duplicates+"件／不正行 "+result.invalid+"件");
   for(const e of result.errors)add("p","データ行 "+e.line+": "+e.reason);
   if(result.changes.length)add("h3","変更候補（最大30件）");
   for(const c of result.changes)add("p",c.pos+"："+(c.before??"新規")+" → "+c.after);
   status.textContent=result.canProceed?"確認完了。更新後の予定件数："+(Object.keys(existing).length+result.added)+"件。現在はプレビューのみで保存は行いません。":"不正な行または空のリストがあります。保存は行いません。";
  }catch(e){if(valid())status.textContent=e.message||"ファイルの確認に失敗しました。"}
 });
 return {reset};
}
