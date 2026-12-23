const CACHE="tanashita-stock-shell-auto-development";
const FILES=["./","./index.html","./styles.css?v=capacity-refresh1","./app.js?v=capacity-live1","./update-client.js?v=auto1","./update-core.js","./auth.js?v=capacity-measured1","./admin-menu.js?v=correction2","./catalog-preview.js?v=paste1","./catalog-import-core.js?v=paste1","./admin-core.js?v=admin1","./stock-ui.js?v=capacity-measured1","./stock-service.js","./stock-core.js","./capacity-core.js?v=measured1","./capacity-ui.js?v=measured1","./date-shelves.js","./picking-ui.js?v=pick-pending1","./picking-core.js?v=pick14","./pop-region.js?v=pick14","./manifest.webmanifest?v=boxes2","./stock-icon-v2.webp","./apple-touch-icon-v2.png","./stock-icon-v2-192.png","./stock-icon-v2-512.png","./products.json","./shelf-map.svg?v=excel1"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("tanashita-stock-shell-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
 if(new URL(event.request.url).pathname.endsWith("/release.json")||new URL(event.request.url).pathname.endsWith("/picking-current.json")){event.respondWith(fetch(event.request,{cache:"no-store"}));return}
 event.respondWith(fetch(event.request).catch(async()=>{const cache=await caches.open(CACHE);const hit=await cache.match(event.request);return hit||Response.error()}));
});
