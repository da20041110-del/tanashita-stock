import {writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {makeFeed,compactCatalog} from "../picking-feed.js";
export {makeFeed,completedListing} from "../picking-feed.js";
const BASE="https://da20041110-del.github.io/francfranc-product-finder/";
async function getJson(path){
 const r=await fetch(BASE+path,{signal:AbortSignal.timeout(30000),redirect:"error",cache:"no-store",credentials:"omit"});
 if(!r.ok)throw Error("HTTP "+r.status);
 const data=await r.text();if(data.length>25_000_000)throw Error("Response too large");return JSON.parse(data);
}
async function main(){
 // Both sources are public, already verified and published by the finder.
 // This build does not make any additional requests to the official site.
 const catalog=compactCatalog(await getJson("catalog.json"));
 // The separately generated compact source remains available even if the
 // completed listing is momentarily stale when this deployment runs.
 await writeFile("picking-source.json",JSON.stringify(catalog));
 const state=await getJson("data/catalog-refresh-progress.json");
 const feed=makeFeed(catalog,state);
 if(Object.keys(feed.products).length<500)throw Error("Too few matched products");
 await writeFile("picking-current.json",JSON.stringify(feed));
 console.log("Official listing checked:",feed.listingCheckedAt,"verified candidates:",Object.keys(feed.products).length);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
