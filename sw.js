const CACHE="tanashita-stock-shell-auto-development";
const FILES=["./","./index.html","./styles.css?v=capacity-refresh1","./app.js?v=capacity-live1","./update-client.js?v=auto1","./update-core.js","./auth.js?v=capacity-release","./admin-menu.js?v=correction2","./catalog-preview.js?v=paste1","./catalog-import-core.js?v=paste1","./admin-core.js?v=admin1","./stock-ui.js?v=capacity-release","./stock-service.js","./stock-core.js","./capacity-core.js?v=capacity-release","./capacity-ui.js?v=capacity-release","./date-shelves.js","./picking-ui.js?v=shared-list2","./picking-core.js?v=shared-list2","./picking-feed.js?v=shared-list2","./pop-region.js?v=pick14","./manifest.webmanifest?v=boxes2","./stock-icon-v2.webp","./apple-touch-icon-v2.png","./stock-icon-v2-192.png","./stock-icon-v2-512.png","./products.json","./map-sizes-20261222.json","./data/storage-patterns.json","./data/storage-estimates-v2.json","./shelf-map.svg?v=excel1"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("tanashita-stock-shell-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
 if(new URL(event.request.url).pathname.endsWith("/release.json")||new URL(event.request.url).pathname.endsWith("/picking-current.json")||new URL(event.request.url).pathname.endsWith("/picking-source.json")){event.respondWith(fetch(event.request,{cache:"no-store"}));return}
 const path=new URL(event.request.url).pathname;
 const publicSize=/\/(?:map-sizes-20261222\.json|data\/storage-patterns\.json|data\/storage-estimates-v2\.json)$/.test(path);
 if(publicSize){
  event.respondWith((async()=>{
   try{const response=await fetch(event.request);if(response.ok)return response}catch{}
   const cached=await (await caches.open(CACHE)).match(event.request);
   if(!cached)return Response.error();
   const headers=new Headers(cached.headers);headers.set("X-Tanashita-Size-Fallback","1");
   return new Response(cached.body,{status:cached.status,headers});
  })());return;
 }
 event.respondWith(fetch(event.request).catch(async()=>{const cache=await caches.open(CACHE);const hit=await cache.match(event.request);return hit||Response.error()}));
});
