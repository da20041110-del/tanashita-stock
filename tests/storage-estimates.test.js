import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {flatBagDimensions,shapeExteriorDimensions,reviewedExteriorDimensions,explicitStorageDimensions,masterColorModel,parseStorageEstimates,mergeStorageEstimates,parseVerifiedUpdates,loadBaseline,createSizeRefresh,measure} from "../capacity-core.js";
import {compactReading} from "../capacity-ui.js";
const table=JSON.parse(fs.readFileSync(new URL("../data/storage-estimates.json",import.meta.url)));
import {buildCapacityFeed} from "../scripts/build-capacity-feed.mjs";
const sizes=parseStorageEstimates(table);
const {snapshot}=buildCapacityFeed(table);
const bag="1106010030545", dish="1101090081494";
const source={pos:bag,title:"ロゴトート 2 S",sourceUrl:"https://francfranc.com/products/"+bag,
 sourceType:"live_page_verified_pos",checkedAt:"2026-12-19T21:43:40.418Z",material:"コットン",
 sizeText:"W370×D3×H410mm",productDims:{widthMm:370,heightMm:410,depthMm:3},
 method:"estimated_folded_thickness",confidence:"estimated"};
test("explicit official width and height with approved 2cm storage estimate; no shape guessing",()=>{
 assert.deepEqual(flatBagDimensions(source),{widthMm:370,heightMm:410,sourceDepthMm:3,depthMm:20});
 assert.deepEqual(flatBagDimensions({...source,productDims:null,sizeText:"W420×H470mm(持ち手含まず)"}),{widthMm:420,heightMm:470,sourceDepthMm:null,depthMm:20});
 for(const r of [{...source,title:"ロゴトート ファー S"},{...source,title:"トートバッグセット"},{...source,material:"硬質合成皮革"},{...source,productDims:{widthMm:120,heightMm:410,depthMm:330}},{...source,productDims:null,sizeText:"W370mm"},{...source,packageDims:{widthMm:10,heightMm:20,depthMm:30}}])assert.equal(flatBagDimensions(r),null);
 const update=parseVerifiedUpdates({version:1,lastVerifiedSizeAt:source.checkedAt,rows:[source]});
 assert.equal(update.get(bag).liters,3.034);
 assert.match(update.get(bag).label,/厚2cm/);
});
test("reviewed bag and same-model color reference estimates are distinct, prior verified data wins",()=>{
 assert.equal(sizes.get(bag).liters,3.034);assert.match(sizes.get(bag).label,/2cm/);
 assert.equal(sizes.get(dish).liters,.36);assert.match(sizes.get(dish).label,/同型・色違い/);
 const official={liters:2,label:"梱包",method:"official_package_dimensions"};
 assert.equal(mergeStorageEstimates(new Map([[bag,official]]),sizes).get(bag),official);
 for(const pos of ["1101090081562","1101090081296","1101090081234","1101090081326","1101090081340"])assert.ok(sizes.has(pos));
 assert.ok(sizes.has("1106010032181"));
 for(const pos of ["1106010031078","1106010031085"]){assert.equal(sizes.get(pos).liters,2.706);assert.match(sizes.get(pos).label,/収納厚2cm/)}
 assert.ok(!sizes.has("0000000000048"));
 for(const change of [r=>r.rows[0].pos="123",r=>r.rows[0].sourceUrl="https://example.com/products/123",r=>r.rows[0].depthMm=0,r=>r.rows.push(r.rows[0]),r=>{r.rows.find(x=>x.kind==="flat_bag_20mm").depthMm=31},r=>{r.rows.find(x=>x.kind==="same_model_color").sourcePos=r.rows.find(x=>x.kind==="same_model_color").pos}]){const data=structuredClone(table);change(data);assert.throws(()=>parseStorageEstimates(data))}
});
test("capacity uses estimates without treating unknown products as empty, and retains data on failure",async()=>{
 const bytes=fs.readFileSync(new URL("../map-sizes-20261222.json",import.meta.url));
 const baseline=await loadBaseline(async()=>new Response(bytes));
 const merged=mergeStorageEstimates(baseline,sizes);
 const m=measure("39",[{pos:bag,quantity:2},{pos:dish,quantity:1}],merged);
 assert.equal(m.known,3);assert.ok(Math.abs(m.used-(3.034*2+.36))<1e-9);
 const partial=measure("39",[{pos:bag,quantity:1},{pos:"0000000000048",quantity:1}],merged);
 assert.equal(partial.known,1);assert.equal(compactReading(partial).state,"unknown");
 let broken=false,now=Date.now();
 const refresh=createSizeRefresh(async(url,opts)=>{
  assert.equal(opts.cache,"no-store");assert.equal(opts.credentials,"omit");
  if(url==="./map-sizes-20261222.json")return new Response(bytes);
  if(url==="./data/storage-estimates-v2.json")return broken?new Response("",{status:503}):Response.json(snapshot);
  return new Response("",{status:503});
 },()=>now);
 const a=await refresh();assert.equal(a.estimatesLatest,true);assert.equal(a.index.get(bag).liters,3.034);
 broken=true;now+=61000;const b=await refresh();assert.equal(b.estimatesLatest,false);assert.equal(b.index.get(bag).liters,3.034);
});

test("shape-holding pouches use actual official three-axis dimensions, not inferred flat bag thickness",()=>{
 const r={pos:"1106080063078",title:"ベロアリボン メイクバッグ",sourceType:"live_page_verified_pos",sourceUrl:"https://francfranc.com/products/1106080063078",
  checkedAt:"2026-12-19T21:46:59.044Z",sizeText:"W250×D215×H100mm",productDims:{widthMm:250,depthMm:215,heightMm:100},method:"estimated_folded_thickness",confidence:"estimated"};
 assert.deepEqual(shapeExteriorDimensions(r),{widthMm:250,depthMm:215,heightMm:100,sourceDepthMm:215});
 const m=parseVerifiedUpdates({version:1,lastVerifiedSizeAt:r.checkedAt,rows:[r]});
 assert.equal(m.get(r.pos).liters,5.375);assert.match(m.get(r.pos).label,/外寸概算/);
 for(const bad of [{...r,title:"フラットポーチ"},{...r,title:"ポーチセット"},{...r,sizeText:"W250×H100mm"},{...r,productDims:{widthMm:250,depthMm:30,heightMm:100}},{...r,packageDims:{widthMm:260,depthMm:220,heightMm:110}}])assert.equal(shapeExteriorDimensions(bad),null);
 // Representative real public catalog items (no store quantities or shelf assignments).
 assert.equal(sizes.get("1106010032266").liters,3.42);
 assert.equal(sizes.get("1106010032280").liters,3.42);
 assert.equal(sizes.get("1106080062187").liters,6.11);
 assert.equal(sizes.get("1106080062194").liters,6.11);
 assert.match(sizes.get("1106080062194").label,/同型/);
 const invalid=structuredClone(table);invalid.rows.find(x=>x.kind==="shape_exterior_3d").depthMm=30;
 assert.throws(()=>parseStorageEstimates(invalid));
});

test("approved logo tote reference sizes remain approximate and eligible for both S/M",()=>{
 for(const pos of ["1106010032136","1106010030569"]){assert.equal(sizes.get(pos).liters,3.034);assert.match(sizes.get(pos).label,/参考概算/)}
 for(const pos of ["1106010032198","1106010031122","1106010031139","1106010031092","1106010031115","1106010032211"]){assert.equal(sizes.get(pos).liters,2.64);assert.match(sizes.get(pos).label,/参考概算/)}
 const bad=structuredClone(table);bad.rows.find(r=>r.kind==="reference_flat_bag_20mm").widthMm=999;assert.throws(()=>parseStorageEstimates(bad));
});
test("explicit three-axis thin textile or gift exterior, no assumed thickness or component geometry",()=>{
 const r={title:"クッションカバー",method:"official_product_bounding_box",confidence:"approximate",sizeText:"W450×D450×H10mm",productDims:{widthMm:450,depthMm:450,heightMm:10}};
 assert.deepEqual(reviewedExteriorDimensions(r),{widthMm:450,depthMm:450,heightMm:10,sourceDepthMm:450});
 for(const bad of [{...r,sizeText:"W450×D450mm"},{...r,title:"クッションヌード"},{...r,title:"クッションカバー 2枚セット"},{...r,title:"枕カバー"},{...r,sizeText:"各W450×D450×H10mm"},{...r,productDims:{...r.productDims,heightMm:1}}])assert.equal(reviewedExteriorDimensions(bad),null);
 assert.equal(sizes.get("1102010044759").liters,2.025);
 assert.match(sizes.get("1102010044759").label,/公表3辺の収納容量概算/);
});

test("exact canonical model preserves size and season; only final standalone color differs",()=>{
 const a=masterColorModel("1106010030545","25AW ロゴトート 2 S BK"),b=masterColorModel("1106010030569","25AW ロゴトート 2 S BE");
 assert.equal(a.key,b.key);assert.notEqual(a.color,b.color);
 assert.notEqual(a.key,masterColorModel("1106010030569","25AW ロゴトート 2 M BE").key);
 assert.notEqual(a.key,masterColorModel("1106010030569","26AW ロゴトート 2 S BE").key);
 assert.equal(masterColorModel("1106010030569","ロゴトート 2 S ピンク"),null);
 assert.equal(masterColorModel("1106010030569","ロゴトート セット BK"),null);
 const mint=masterColorModel("1106010030545","25AW ロゴトート 2 S MINT");
 const mnt=masterColorModel("1106010030569","25AW ロゴトート 2 S MNT");
 assert.equal(mint.key,a.key);assert.equal(mint.color,mnt.color);
 const mixed=masterColorModel("1106010030545","25AW ロゴトート 2 S MNT*IV");
 assert.equal(mixed.key,a.key);assert.equal(mixed.color,"MT×IV");
 assert.notEqual(mixed.key,masterColorModel("1106010030569","25AW ロゴトート 2 M MT×IV").key);
 assert.equal(masterColorModel("1106010030569","25AW ロゴトート 2 S XYZ"),null);

 const master=JSON.parse(fs.readFileSync(new URL("../products.json",import.meta.url)));
 for(const r of table.rows.filter(x=>x.kind==="master_model_color")){
  const x=masterColorModel(r.pos,master[r.pos]?.name),y=masterColorModel(r.sourcePos,master[r.sourcePos]?.name);
  assert.ok(x&&y);assert.equal(x.key,y.key);assert.notEqual(x.color,y.color);
  assert.match(sizes.get(r.pos).label,/参考概算/);
 }
 const bad=structuredClone(table);const v=bad.rows.find(r=>r.kind==="master_model_color");v.sourcePos=v.pos;v.sourceUrl="https://francfranc.com/products/"+v.pos;assert.throws(()=>parseStorageEstimates(bad));
});

test("clearly labelled whole storage or box dimensions; garment body and component sizes excluded",()=>{
 assert.deepEqual(explicitStorageDimensions({sizeText:"W1250×H750mm 収納時:W280×D65×H250mm"}),{widthMm:280,depthMm:65,heightMm:250,sourceDepthMm:65});
 assert.deepEqual(explicitStorageDimensions({sizeText:"フェイスブラシ:170×46mm ボックスサイズ:204×60×143mm"}),{widthMm:204,depthMm:60,heightMm:143,sourceDepthMm:60});
 for(const text of ["フェイスブラシ:204×60×143mm","収納時:204×60×143mm","ボックスサイズ:204×60mm","ボックスサイズ:204×60×143mm 箱サイズ:W100×D100×H100mm"])assert.equal(explicitStorageDimensions({sizeText:text}),null);
 const p={title:"パジャマ",method:"official_product_bounding_box",confidence:"approximate",sizeText:"W260×D20×H360mm トップス:着丈約700mm パンツ:着丈約1000mm",productDims:{widthMm:260,depthMm:20,heightMm:360}};
 assert.ok(reviewedExteriorDimensions(p));assert.equal(reviewedExteriorDimensions({...p,sizeText:"W260×D20×H360mm"}),null);
 assert.equal(masterColorModel("1106010030545","ロゴトートＢＫ").key,masterColorModel("1106010030569","ロゴトート BE").key);
 assert.equal(masterColorModel("1106010030545","MODELXPK"),null);
 for(const r of table.rows.filter(x=>x.kind==="barrot_cotton_thickness")){assert.equal(sizes.get(r.pos).liters,.1875);assert.match(sizes.get(r.pos).label,/公表布厚参考概算/)}
 const bad=structuredClone(table);bad.rows.find(r=>r.kind==="barrot_cotton_thickness").heightMm=5;assert.throws(()=>parseStorageEstimates(bad));
});

test("explicit dual color suffix keeps exact model and size, and initial mug reference is narrowly validated",()=>{
 const a=masterColorModel("1106010030545","25AW ロゴトート 2 S PK×BR");
 const b=masterColorModel("1106010030569","25AW ロゴトート 2 S IV");
 assert.equal(a.key,b.key);assert.equal(a.color,"PK×BR");
 assert.notEqual(a.key,masterColorModel("1106010030569","25AW ロゴトート 2 M IV").key);
 assert.equal(masterColorModel("1106010030545","25AW ロゴトート 2 S ABC×BR"),null);
 const mug=table.rows.filter(r=>r.kind==="master_model_initial");
 assert.equal(mug.length,9);
 for(const r of mug){assert.equal(sizes.get(r.pos).liters,115*87*107/1e6);assert.match(sizes.get(r.pos).label,/イニシャル違い/)}
 const bad=structuredClone(table);bad.rows.find(r=>r.kind==="master_model_initial").pos="1101090045410";
 assert.throws(()=>parseStorageEstimates(bad),/Invalid initial mug reference|Invalid exact estimate row/);
 const verified={liters:2,label:"個別梱包",method:"official_package_dimensions"};
 assert.equal(mergeStorageEstimates(new Map([[mug[0].pos,verified]]),sizes).get(mug[0].pos),verified);
});

test("Bell L mirrors use only approved closed 1cm estimate; brush set gray uses official three-axis size",()=>{
 const master=JSON.parse(fs.readFileSync(new URL("../products.json",import.meta.url)));
 for(const pos of ["1105060159602","1105060159701"]){
  assert.match(master[pos].name.normalize("NFKC"),/ベル\s+折り畳みミラー\s+L/);
  assert.equal(sizes.get(pos).liters,0.3655);
  assert.match(sizes.get(pos).label,/収納厚1cm指定概算/);
  assert.deepEqual(snapshot.rows.find(r=>r[0]===pos),[pos,0.3655,"ミラー収納厚1cm指定概算","user_approved_mirror_thickness"]);
 }
 const brush="1105060053382";
 assert.equal(sizes.get(brush).liters,.8127);
 assert.match(sizes.get(brush).label,/公表3辺/);
 const invalid=structuredClone(table);
 invalid.rows.find(r=>r.kind==="user_approved_mirror_thickness").depthMm=20;
 assert.throws(()=>parseStorageEstimates(invalid),/Invalid Bell mirror/);
 const unrelated=structuredClone(table);
 const r=unrelated.rows.find(r=>r.kind==="user_approved_mirror_thickness");
 r.pos=r.sourcePos="1105060053689";r.sourceUrl="https://francfranc.com/products/"+r.pos;
 assert.throws(()=>parseStorageEstimates(unrelated),/Invalid Bell mirror/);
 const official={liters:1,label:"梱包",method:"official_package_dimensions"};
 assert.equal(mergeStorageEstimates(new Map([["1105060159602",official]]),sizes).get("1105060159602"),official);
});

test("Minnie ribbon eco bag uses its published containing charm, not open tote dimensions",()=>{
 const pos="1106010032242";
 const master=JSON.parse(fs.readFileSync(new URL("../products.json",import.meta.url)));
 assert.match(master[pos].name.normalize("NFKC"),/ミニーリボン\s+バッグチャームエコバッグ/);
 assert.equal(sizes.get(pos).liters,.108);
 assert.deepEqual(snapshot.rows.find(r=>r[0]===pos),[pos,.108,"チャーム収納時の外寸概算","contained_ecobag_dimensions"]);
 for(const p of ["1106080064402","1106080064396"])assert.equal(sizes.get(p).liters,.92575);
 const r=measure("05",[{pos,quantity:3},{pos:"1106080064402",quantity:6},{pos:"1106080064396",quantity:7},{pos:"1106080025021",quantity:2},{pos:"1106080045401",quantity:2}],sizes);
 assert.equal(r.missing,0);assert.equal(r.known,20);
 const invalid=structuredClone(table);invalid.rows.find(r=>r.kind==="contained_ecobag_dimensions").widthMm=270;
 assert.throws(()=>parseStorageEstimates(invalid),/Invalid contained eco bag/);
});

test("approved mat and coaster storage thickness counts the entire sellable pack without changing existing exact sizes",()=>{
 const examples={
  "1104020001951":380*380/1e6,
  "1104020004419":450*300*4/1e6,
  "1104020006765":450*300*2/1e6,
  "1104020145402":480*340/1e6,
  "1104030142606":100*100*2/1e6
 };
 const rows=table.rows.filter(r=>r.kind==="user_approved_flat_thickness");assert.equal(rows.length,13);
 for(const [pos,volume] of Object.entries(examples)){
  assert.equal(sizes.get(pos).liters,volume);
  assert.match(sizes.get(pos).label,/指定概算/);
  assert.equal(snapshot.rows.find(r=>r[0]===pos)[1],volume);
 }
 const bad=structuredClone(table);bad.rows.find(r=>r.pos==="1104020004419").depthMm=1;
 assert.throws(()=>parseStorageEstimates(bad),/Invalid approved flat storage/);
 const bad2=structuredClone(table);bad2.rows.find(r=>r.pos==="1104030142606").depthMm=1;
 assert.throws(()=>parseStorageEstimates(bad2),/Invalid approved flat storage/);
 const exact={liters:1,label:"梱包",method:"official_package_dimensions"};
 assert.equal(mergeStorageEstimates(new Map([["1104020004419",exact]]),sizes).get("1104020004419"),exact);
});


test("user supplied storage measures apply only to the 33 confirmed product codes",()=>{
 const refs={"1105120035341":[60,280,60],"1105120035365":[60,280,60],"1105170039061":[200,200,80],"1105170081312":[150,200,20],"1105170081886":[150,200,20],"1106030113303":[70,70,10],"1106030113310":[70,70,10],"1106030113358":[70,70,10],"1106040048824":[140,220,50],"1106040048831":[140,220,50],"1106040048893":[300,350,100],"1106040048916":[300,350,100],"1106040048930":[200,300,40],"1106040048954":[200,300,40],"1106040049050":[140,200,100],"1106040049067":[140,200,100],"1106040049197":[130,270,60],"1106080064037":[130,160,20],"1101080067453":[110,110,80],"1104090021361":[180,120,50],"1104090021422":[180,120,50],"1104090021439":[180,120,50],"1104090021453":[180,120,50],"1104090021460":[180,120,50],"1104090021392":[180,120,50],"1102130129695":[300,300,150],"1102050078363":[150,280,150],"1102050078370":[200,300,200],"1102050078509":[120,250,120],"1102050078516":[180,280,180],"1102130129015":[300,200,200],"1101110103564":[90,30,30],"1106080063993":[150,150,15]};
 const rows=table.rows.filter(r=>r.kind==="user_measured_storage");
 assert.equal(rows.length,33);
 const master=JSON.parse(fs.readFileSync(new URL("../products.json",import.meta.url)));
 for(const r of rows){
  assert.deepEqual([r.widthMm,r.heightMm,r.depthMm],refs[r.pos]);
  assert.equal(r.sourceTitle,master[r.pos].name.normalize("NFKC").trim().replace(/\s+/g," "));
  assert.equal(sizes.get(r.pos).liters,refs[r.pos].reduce((a,b)=>a*b,1)/1e6);
  assert.match(sizes.get(r.pos).label,/実測/);
  assert.deepEqual(snapshot.rows.find(x=>x[0]===r.pos),[r.pos,sizes.get(r.pos).liters,"店頭実測・収納寸法概算","user_measured_storage"]);
 }
 const invalid=structuredClone(table);invalid.rows.find(r=>r.kind==="user_measured_storage").heightMm=999;
 assert.throws(()=>parseStorageEstimates(invalid),/Invalid measured storage dimensions/);
 const unapproved=structuredClone(table);const r=unapproved.rows.find(r=>r.kind==="user_measured_storage");r.pos=r.sourcePos="1101090073918";r.sourceUrl="https://francfranc.com/products/"+r.pos;
 assert.throws(()=>parseStorageEstimates(unapproved),/Invalid measured storage dimensions/);
 const r0=rows[0];const official={liters:1,label:"梱包",method:"official_package_dimensions"};
 assert.equal(mergeStorageEstimates(new Map([[r0.pos,official]]),sizes).get(r0.pos),official);
});


test("only the approved flexible bag estimates use 2cm; measured and rigid products keep their own dimensions",()=>{
 const changed=table.rows.filter(r=>["flat_bag_20mm","reference_flat_bag_20mm"].includes(r.kind));
 assert.equal(changed.length,41);
 assert.equal(table.rows.filter(r=>["flat_bag_30mm","reference_flat_bag"].includes(r.kind)).length,0);
 for(const r of changed){
  assert.equal(r.depthMm,20);assert.equal(sizes.get(r.pos).liters,r.widthMm*r.heightMm*20/1e6);
  assert.match(sizes.get(r.pos).label,/厚2cm/);
 }
 // A measured flexible lunch bag is 18x12x5cm, not the generic 2cm rule.
 assert.equal(sizes.get("1104090021361").liters,1.08);
 assert.equal(sizes.get("1106010032266").liters,3.42);
 assert.equal(sizes.get("1106010032242").liters,.108);
 const {legacy}=buildCapacityFeed(table);
 assert.equal(legacy.rows.find(r=>r.pos===bag).depthMm,30);
});

test("reviewed brand listings preserve exact POS, published box vs product dimensions, and verified precedence",()=>{
 const refs={"1101080067484":[109,79,109],"1101080067477":[109,79,109],"1101090082484":[108,162,83],"1101090073918":[270,25,270],"1101090073932":[220,40,220],"1101090080299":[130,226,226],"1101090080312":[130,226,226],"1101110019193":[75,235,75],"1101110104134":[55,210,55],"1101110104158":[55,210,55],"1101110104226":[75,235,75],"1101110104233":[75,235,75],"1101120108467":[85,94,85],"1101090076490":[158,82,158],"1101020051870":[8,300,8],"1101020051948":[205,115,220],"1101020044148":[205,118,205],"1104050014570":[460,10,230],"1105060145001":[39,165,39]};
 const rows=table.rows.filter(r=>r.kind.startsWith("brand_exact_"));
 assert.equal(rows.length,19);
 for(const r of rows){
  assert.deepEqual([r.widthMm,r.heightMm,r.depthMm],refs[r.pos]);
  assert.equal(sizes.get(r.pos).liters,refs[r.pos].reduce((a,b)=>a*b,1)/1e6);
  assert.match(sizes.get(r.pos).label,r.kind==="brand_exact_package"?/梱包寸法/:/公表外寸/);
  assert.deepEqual(snapshot.rows.find(x=>x[0]===r.pos),[r.pos,sizes.get(r.pos).liters,sizes.get(r.pos).label,r.kind]);
  const confirmed={liters:2,label:"梱包",method:"official_package_dimensions"};
  assert.equal(mergeStorageEstimates(new Map([[r.pos,confirmed]]),sizes).get(r.pos),confirmed);
 }
 const bad=structuredClone(table);bad.rows.find(r=>r.kind==="brand_exact_package").sourceUrl="https://example.org/product";
 assert.throws(()=>parseStorageEstimates(bad),/Invalid exact estimate row/);
 const bad2=structuredClone(table);bad2.rows.find(r=>r.kind==="brand_exact_package").depthMm=1;
 assert.throws(()=>parseStorageEstimates(bad2),/Invalid reviewed brand dimensions/);
 const bad3=structuredClone(table);bad3.rows.find(r=>r.kind==="brand_exact_package").kind="brand_exact_exterior";
 assert.throws(()=>parseStorageEstimates(bad3),/Invalid reviewed brand dimensions/);
});

test("exact same-season Arbol gel color variants use the verified rigid product exterior, not a box claim",()=>{
 const master=JSON.parse(fs.readFileSync(new URL("../products.json",import.meta.url)));
 const ref=masterColorModel("1105120068684",master["1105120068684"].name);
 for(const pos of ["1105120068691","1105120068714","1105120068738"]){
  const r=table.rows.find(r=>r.pos===pos);
  assert.equal(masterColorModel(pos,master[pos].name).key,ref.key);
  assert.notEqual(masterColorModel(pos,master[pos].name).color,ref.color);
  assert.equal(r.sourcePos,"1105120068684");assert.equal(r.kind,"master_model_color");
  assert.equal(sizes.get(pos).liters,1.2);
  assert.match(sizes.get(pos).label,/同型・色違い/);
 }
});


test("reviewed drying mat color variant matches its verified model and three axes",()=>{
 const master=JSON.parse(fs.readFileSync(new URL("../products.json",import.meta.url)));
 const p="1104050014525",source="1104050014532";
 assert.equal(masterColorModel(p,master[p].name).key,masterColorModel(source,master[source].name).key);
 const r=table.rows.find(x=>x.pos===p),original=table.rows.find(x=>x.pos===source);
 assert.equal(r.sourcePos,source);assert.equal(r.kind,"master_model_color");
 assert.deepEqual([r.widthMm,r.heightMm,r.depthMm],[original.widthMm,original.heightMm,original.depthMm]);
 assert.equal(sizes.get(p).liters,sizes.get(source).liters);
});
