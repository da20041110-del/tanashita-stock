import {test} from "node:test";
import assert from "node:assert/strict";
import {makeFeed,sitemapLocations} from "../scripts/build-picking-catalog.mjs";
import {parseCurrentCatalog,pickingCandidates,groupStock} from "../picking-core.js";
const now=Date.parse("2026-12-13T10:00:00Z"),date=new Date(now).toISOString();
const posA="1100000000001",posB="1100000000002",posC="1100000000003",posD="1100000000004";
const row=(itemCode,title,url,extra={})=>({itemCode,title,url:"https://francfranc.com/products/"+url,itemCodeSource:"visible_label",verifiedCode:true,...extra});
test("current feed excludes delisted and ambiguous codes, preserves listed variant",()=>{
 const paths=new Set(["/products/current"]);
 const catalog={generatedAt:date,products:[row(posA,"クッション","current"),row(posB,"クッション ピンク","current?variant=123"),row(posC,"廃盤クッション","old"),row(posD,"不明","current",{verifiedCode:false})]};
 const feed=makeFeed(catalog,paths,now);
 assert.deepEqual(feed.products,{[posA]:"クッション",[posB]:"クッション ピンク"});
 assert.throws(()=>makeFeed({...catalog,generatedAt:"2020-01-01"},paths,now));
 assert.throws(()=>makeFeed(catalog,new Set(),now));
 assert.deepEqual(sitemapLocations('<urlset><url><loc>https://francfranc.com/products/current</loc></url></urlset>'),["https://francfranc.com/products/current"]);
 assert.throws(()=>sitemapLocations("<html>blocked</html>"));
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
