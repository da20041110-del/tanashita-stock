const ORIGIN="https://francfranc.com";
const MAX_AGE=72*60*60*1000;
function officialPath(value){
 try{const u=new URL(value);if(u.origin===ORIGIN&&!u.username&&!u.password&&!u.hash&&/^\/products\/[A-Za-z0-9][A-Za-z0-9_-]{0,199}\/?$/.test(u.pathname))return u.pathname.replace(/\/$/,"")}catch{}
 return null;
}
// The finder's listAt is written only when discovery completed. Its urls
// remains the last complete list while sitemapScan contains partial discovery.
// Never treat sitemapScan.urls or last product checks as fresh listing evidence.
export function completedListing(state,now=Date.now()){
 if(state?.version!==1||!Number.isSafeInteger(state.listAt)||state.listAt<=0||
    state.listAt>now+300000||now-state.listAt>MAX_AGE||
    !state.urls||typeof state.urls!=="object"||Array.isArray(state.urls))throw Error("Official listing is stale or incomplete");
 const entries=Object.entries(state.urls);
 if(entries.length<500||entries.length>15000)throw Error("Unexpected official listing size");
 const paths=new Set();
 for(const [url,stamp] of entries){
  const path=officialPath(url);
  if(!path||url!==ORIGIN+path||!Number.isSafeInteger(stamp)||stamp<0||stamp>state.listAt)throw Error("Invalid official listing row");
  paths.add(path);
 }
 return {paths,listingCheckedAt:new Date(state.listAt).toISOString()};
}
export function makeFeed(catalog,state,now=Date.now()){
 const time=Date.parse(catalog?.generatedAt);
 if(!Number.isFinite(time)||time>now+300000||time<=0||!Array.isArray(catalog.products))throw Error("Invalid verified product catalog");
 const {paths,listingCheckedAt}=completedListing(state,now);
 const map=new Map();
 const duplicates=new Set();
 for(const p of catalog.products){
  if(p.itemCodeSource!=="visible_label"||p.verifiedCode!==true||!/^\d{13}$/.test(p.itemCode||""))continue;
  const page=officialPath(p.url),parent=officialPath(p.sourceProductUrl);
  if(!(page&&paths.has(page)||parent&&paths.has(parent)))continue;
  const name=typeof p.title==="string"?p.title.trim():"";
  if(!name||name.length>120)continue;
  if(map.has(p.itemCode)&&map.get(p.itemCode)!==name){duplicates.add(p.itemCode);continue}
  map.set(p.itemCode,name);
 }
 for(const id of duplicates)map.delete(id);
 if(!map.size)throw Error("No current verified products");
 // generatedAt is historical POS/name evidence, not the listing check time.
 return {version:2,checkedAt:new Date(now).toISOString(),catalogGeneratedAt:catalog.generatedAt,listingCheckedAt,products:Object.fromEntries([...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])))};
}

// Retain only public, already verified POS/name and canonical page paths.
// No images, prices, store inventory, or other product metadata.
export function compactCatalog(catalog,now=Date.now()){
 const time=Date.parse(catalog?.generatedAt);
 if(!Number.isFinite(time)||time>now+300000||time<=0||!Array.isArray(catalog.products))throw Error("Invalid verified product catalog");
 const products=[];
 for(const p of catalog.products){
  if(p.itemCodeSource!=="visible_label"||p.verifiedCode!==true||!/^\d{13}$/.test(p.itemCode||""))continue;
  const page=officialPath(p.url),parent=officialPath(p.sourceProductUrl),title=typeof p.title==="string"?p.title.trim():"";
  if(!title||title.length>120||(!page&&!parent))continue;
  products.push({itemCode:p.itemCode,title,itemCodeSource:"visible_label",verifiedCode:true,...(page?{url:ORIGIN+page}:{}),...(parent&&parent!==page?{sourceProductUrl:ORIGIN+parent}:{})});
 }
 if(products.length<500||products.length>15000)throw Error("Unexpected verified product count");
 return {generatedAt:catalog.generatedAt,products};
}
// Only use the two small public static feeds if the local current listing
// is missing or expired. Re-check the completed listing, never partial scan.
export async function loadPickingCatalog({fetcher=fetch,parse,now=()=>Date.now()}={}){
 const get=async(path)=>{
  const r=await fetcher(path,{cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("Catalog unavailable");
  return r.json();
 };
 try{return parse(await get("./picking-current.json"),now())}
 catch{
  const [compact,state]=await Promise.all([get("./picking-source.json"),get("https://da20041110-del.github.io/francfranc-product-finder/data/catalog-refresh-progress.json")]);
  const feed=makeFeed(compactCatalog(compact,now()),state,now());
  if(Object.keys(feed.products).length<500)throw Error("Too few matched products");
  return parse(feed,now());
 }
}
