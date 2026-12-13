import {writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
const ORIGIN="https://francfranc.com";
const CATALOG="https://da20041110-del.github.io/francfranc-product-finder/catalog.json";
const MAX_AGE=72*60*60*1000;
const clean=s=>String(s||"").trim().replace(/&amp;/g,"&");
function officialPath(value){
 try{const u=new URL(value);if(u.origin===ORIGIN&&/^\/products\/[^/]+\/?$/.test(u.pathname))return u.pathname.replace(/\/$/,"")}catch{}
 return null;
}
export function sitemapLocations(xml){
 if(typeof xml!=="string"||!/<(?:\w+:)?(?:sitemapindex|urlset)\b/i.test(xml)||!/<\/(?:\w+:)?(?:sitemapindex|urlset)>/i.test(xml))throw Error("Invalid sitemap");
 return [...xml.matchAll(/<(?:\w+:)?loc>\s*([^<]+?)\s*<\/(?:\w+:)?loc>/gi)].map(m=>clean(m[1]));
}
export function makeFeed(catalog,paths,now=Date.now()){
 const time=Date.parse(catalog?.generatedAt);
 if(!Number.isFinite(time)||time>now+300000||now-time>MAX_AGE||!Array.isArray(catalog.products)||paths.size<1)throw Error("Catalog is stale or incomplete");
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
 return {version:1,checkedAt:new Date(now).toISOString(),catalogGeneratedAt:catalog.generatedAt,products:Object.fromEntries([...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])))};
}
async function getText(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(30000),redirect:"error",headers:{"User-Agent":"Stock catalog sync/1.0"}});
 if(!r.ok)throw Error("HTTP "+r.status);
 const data=await r.text();if(data.length>25_000_000)throw Error("Response too large");return data;
}
async function getPaths(){
 const queue=[ORIGIN+"/sitemap.xml"],seen=new Set(),paths=new Set();
 while(queue.length){
  const url=queue.shift();if(seen.has(url))continue;
  if(seen.size>=80)throw Error("Sitemap limit");
  seen.add(url);
  const xml=await getText(url),locs=sitemapLocations(xml);
  if(!locs.length)throw Error("Empty sitemap");
  if(/<(?:\w+:)?sitemapindex\b/i.test(xml)){
   for(const loc of locs){const u=new URL(loc);if(u.origin!==ORIGIN||!/^\/sitemap[^/]*\.xml$/.test(u.pathname))throw Error("Unexpected sitemap link");queue.push(u.href)}
  }else for(const loc of locs){const p=officialPath(loc);if(p)paths.add(p)}
 }
 if(paths.size<500)throw Error("Too few official product URLs");
 return paths;
}
async function main(){
 const [catalog,paths]=await Promise.all([getText(CATALOG).then(JSON.parse),getPaths()]);
 const feed=makeFeed(catalog,paths);
 if(Object.keys(feed.products).length<500)throw Error("Too few matched products");
 await writeFile("picking-current.json",JSON.stringify(feed));
 console.log("Current official URLs:",paths.size,"verified candidates:",Object.keys(feed.products).length);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
