// Parse in the browser; never upload the source file or non-product columns.
export function decodeCatalogFile(bytes,encoding="auto"){
 if(bytes.byteLength>16*1024*1024)throw Error("ファイルが16MBを超えています。");
 if(encoding!=="auto")return new TextDecoder(encoding,{fatal:true}).decode(bytes);
 try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes)}
 catch{return new TextDecoder("shift_jis",{fatal:true}).decode(bytes)}
}
export function parseDelimited(text,delimiter){
 if(![",","\t"].includes(delimiter))throw Error("区切り文字を選んでください。");
 let rows=[],row=[],field="",quoted=false,closed=false;
 const finish=()=>{row.push(field);field="";closed=false};
 const line=()=>{finish();if(row.some(x=>x.trim()))rows.push(row);row=[];if(rows.length>100000)throw Error("行数が上限を超えています。")};
 text=text.replace(/^\uFEFF/,"");
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
  if(c===delimiter){finish();continue}
  if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;line();continue}
  if(closed)throw Error("引用符の後に不正な文字があります。");
  if(c==='"'){if(field)throw Error("引用符の位置が正しくありません。");quoted=true;continue}
  field+=c;
 }
 if(quoted)throw Error("閉じていない引用符があります。");
 if(row.length||field||closed)line();
 return rows;
}
export function previewCatalog(rows,{header=true,posColumn=0,nameColumn=1,existing={}}={}){
 if(!Number.isInteger(posColumn)||!Number.isInteger(nameColumn)||posColumn<0||nameColumn<0||posColumn===nameColumn)throw Error("POSと商品名の列を別々に指定してください。");
 const incoming=Object.create(null),errors=[],changes=[];
 let duplicates=0,invalid=0;
 const problem=(line,reason)=>{invalid++;if(errors.length<20)errors.push({line,reason})};
 for(let i=header?1:0;i<rows.length;i++){
  const row=rows[i],pos=(row[posColumn]||"").trim(),name=(row[nameColumn]||"").trim();
  if(!/^[0-9]{13}$/.test(pos)){problem(i+1,"POSが13桁ではありません。");continue}
  if(!name||name.length>120||/[\x00-\x1f\x7f]/.test(name)){problem(i+1,"商品名が空欄、長過ぎる、または制御文字を含んでいます。");continue}
  if(Object.hasOwn(incoming,pos)){if(incoming[pos].name===name)duplicates++;else problem(i+1,"同じPOSに異なる商品名があります。");continue}
  incoming[pos]={name};
 }
 let added=0,updated=0,unchanged=0,retained=0;
 for(const [pos,v] of Object.entries(incoming)){
  const old=Object.hasOwn(existing,pos)?existing[pos].name:null;
  if(old===null){added++;if(changes.length<30)changes.push({pos,before:null,after:v.name})}
  else if(old!==v.name){updated++;if(changes.length<30)changes.push({pos,before:old,after:v.name})}
  else unchanged++;
 }
 for(const pos of Object.keys(existing))if(!Object.hasOwn(incoming,pos))retained++;
 const unique=Object.keys(incoming).length;
 return {unique,added,updated,unchanged,retained,duplicates,invalid,errors,changes,canProceed:unique>0&&invalid===0};
}

/** Excel clipboard is TSV. Recognize only known column headers; never silently discard a product row. */
export function parseExcelPaste(text){
 if(typeof text!=="string"||!text.trim())throw Error("ExcelのPOS・商品名の2列を貼り付けてください。");
 if(new TextEncoder().encode(text).byteLength>16*1024*1024)throw Error("貼り付けデータが16MBを超えています。");
 const rows=parseDelimited(text,"\t");
 if(!rows.length)throw Error("商品データがありません。");
 if(rows.some(r=>r.length!==2))throw Error("ExcelのPOS・商品名の2列だけを選択してください。");
 const [firstPos,firstName]=rows[0].map(v=>v.trim().normalize("NFKC").toUpperCase());
 const header=["POS","POSコード","POS番号","JAN","JANコード","品番","商品コード"].includes(firstPos)
   && ["商品名","商品名称","品名"].includes(firstName);
 return {rows,header};
}
