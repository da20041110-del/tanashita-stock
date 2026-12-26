import {test} from "node:test";
import assert from "node:assert/strict";
import {makeFeed,completedListing} from "../scripts/build-picking-catalog.mjs";
import {parseCurrentCatalog,pickingCandidates,groupStock} from "../picking-core.js";
const now=Date.parse("2026-12-13T10:00:00Z"),date=new Date(now).toISOString();
const posA="1100000000001",posB="1100000000002",posC="1100000000003",posD="1100000000004";
const row=(itemCode,title,url,extra={})=>({itemCode,title,url:"https://francfranc.com/products/"+url,itemCodeSource:"visible_label",verifiedCode:true,...extra});
const listing=(listAt=now)=>({version:1,listAt,urls:Object.fromEntries(["current",...Array.from({length:499},(_,i)=>"fixture"+i)].map(v=>["https://francfranc.com/products/"+v,0]))});
test("fresh completed listing and historical verified product names; exclude unlisted and ambiguous",()=>{
 const catalog={generatedAt:"2026-12-01T10:00:00Z",products:[row(posA,"クッション","current"),row(posB,"クッション ピンク","current?variant=123"),row(posC,"廃盤クッション","old"),row(posD,"不明","current",{verifiedCode:false})]};
 const state=listing();
 const feed=makeFeed(catalog,state,now);
 assert.equal(feed.version,2);assert.equal(feed.listingCheckedAt,date);assert.equal(feed.catalogGeneratedAt,catalog.generatedAt);
 assert.deepEqual(feed.products,{[posA]:"クッション",[posB]:"クッション ピンク"});
 assert.deepEqual([...parseCurrentCatalog(feed,now)],Object.entries(feed.products));
 const conflict=makeFeed({...catalog,products:[...catalog.products,row(posA,"別商品","current")]},state,now);
 assert.deepEqual(conflict.products,{[posB]:"クッション ピンク"});
 const stock=groupStock([]);
 assert.deepEqual(pickingCandidates({stock,current:parseCurrentCatalog(feed,now),query:"ぴんく",mode:"name"}).map(x=>x.pos),[posB]);
 // A new partial scan never overrides the prior complete list or its original time.
 const partial={...state,sitemapScan:{urls:{"https://francfranc.com/products/old":0},todo:["unfinished"]}};
 assert.deepEqual(makeFeed(catalog,partial,now).products,feed.products);
 assert.throws(()=>makeFeed(catalog,{...partial,listAt:0},now),/stale or incomplete/);
 assert.throws(()=>makeFeed(catalog,listing(now-73*3600000),now),/stale or incomplete/);
 assert.throws(()=>makeFeed(catalog,listing(now+3600000),now),/stale or incomplete/);
 assert.throws(()=>makeFeed(catalog,{...state,urls:{}},now),/listing size/);
 for(const key of ["https://example.com/products/old","https://francfranc.com/products/current?variant=1"]){
  assert.throws(()=>completedListing({...state,urls:{...state.urls,[key]:0}},now),/Invalid official listing row/);
 }
 assert.throws(()=>makeFeed({...catalog,generatedAt:"not a date"},state,now));
 assert.throws(()=>parseCurrentCatalog({...feed,listingCheckedAt:new Date(now-73*3600000).toISOString()},now));
 assert.throws(()=>parseCurrentCatalog({...feed,listingCheckedAt:undefined},now));
 assert.throws(()=>parseCurrentCatalog({...feed,listingCheckedAt:new Date(now+3600000).toISOString()},now));
});
test("name search union, stock preference, exact POS for archived product, stale feed rejection",()=>{
 const stock=groupStock([{pos:posC,name:"クッション 廃盤",quantity:4,shelfNo:"02"}]);
 const current=parseCurrentCatalog({version:1,checkedAt:date,catalogGeneratedAt:date,products:{[posA]:"クッション",[posB]:"クッション ピンク"}},now);
 const master={[posA]:"クッション",[posB]:"クッション ピンク",[posD]:"廃盤クッション"};
 const search=(query,mode)=>pickingCandidates({stock,current,lookup:p=>master[p],query,mode});
 assert.deepEqual(search("く","name").map(x=>x.pos),[posC,posA,posB]);
 assert.deepEqual(search("ぴんく","name").map(x=>x.pos),[posB]);
 assert.equal(search(posD,"pos")[0].total,0);assert.equal(search(posD,"barcode")[0].name,master[posD]);
 assert.equal(search("110","pos").length,0);assert.equal(search("廃盤","name").length,1);
 assert.throws(()=>parseCurrentCatalog({version:1,checkedAt:date,catalogGeneratedAt:date,products:{[posA]:"クッション"}},now+100*3600000));
});

test("space-separated AND search matches nonadjacent terms in either order for official and stocked products",()=>{
 const stock=groupStock([{pos:posA,name:"ツイード リボン ポーチ ピンク",quantity:2,shelfNo:"03"},{pos:posD,name:"ツイード バッグ",quantity:1,shelfNo:"09"}]);
 const current=new Map([[posB,"ツイード フリル ポーチ ホワイト"],[posC,"リボン ポーチ"]]);
 const search=(query,mode="name")=>pickingCandidates({stock,current,lookup:p=>p===posC?"リボン ポーチ":null,query,mode});
 for(const query of ["ツイード ポーチ","ポーチ ツイード","  ついーど　ぽーち  ","ﾂｲｰﾄﾞ  ﾎﾟｰﾁ"]){
  assert.deepEqual(search(query).map(x=>x.pos),[posA,posB]);
 }
 assert.deepEqual(search("ツイード ポーチ ピンク").map(x=>x.pos),[posA]);
 assert.deepEqual(search("ツイード ポーチ バッグ"),[]);
 assert.deepEqual(search("　 "),[]);
 assert.deepEqual(search(posC,"pos").map(x=>x.pos),[posC]);
 assert.deepEqual(search("ツイード ポーチ","barcode"),[]);
});

test("fresh local feed uses a single request and stale local feed falls back to compact source and latest completed listing",async()=>{
 const {loadPickingCatalog,compactCatalog}=await import("../picking-feed.js");
 const extra=Array.from({length:500},(_,i)=>row("110"+String(i+100).padStart(10,"0"),"商品"+i,"fixture"+i));
 const raw={generatedAt:date,products:[row(posA,"現行商品","current",{price:123,imageUrl:"unused"}),row(posB,"掲載終了","old"),...extra]};
 const compact=compactCatalog(raw,now);
 assert.ok(!JSON.stringify(compact).includes("imageUrl"));
 const fresh=makeFeed(raw,listing(),now);
 const stale={...fresh,listingCheckedAt:new Date(now-73*3600000).toISOString()};
 const calls=[];
 const load=(local,state)=>loadPickingCatalog({parse:parseCurrentCatalog,now:()=>now,fetcher:async(path,opts)=>{
  calls.push(path);assert.equal(opts.credentials,"omit");assert.equal(opts.cache,"no-store");
  return {ok:true,json:async()=>path.endsWith("picking-current.json")?local:path.endsWith("picking-source.json")?compact:state};
 }});
 assert.equal((await load(fresh,listing())).get(posA),"現行商品");
 assert.equal(calls.length,1);
 calls.length=0;
 const recovered=await load(stale,{...listing(),sitemapScan:{urls:{"https://francfranc.com/products/old":0}}});
 assert.equal(calls.length,3);assert.equal(recovered.get(posA),"現行商品");
 assert.ok(!recovered.has(posB));
 await assert.rejects(load(stale,listing(now-73*3600000)),/stale or incomplete/);
});
