const CACHE="tanashita-stock-shell-v16";
const FILES=["./","./index.html","./styles.css?v=scan-scroll1","./app.js?v=scan-scroll1","./auth.js?v=entrycancel1","./stock-ui.js?v=entrycancel1","./stock-service.js","./stock-core.js","./manifest.webmanifest?v=boxes2","./stock-icon-v2.webp","./apple-touch-icon-v2.png","./stock-icon-v2-192.png","./stock-icon-v2-512.png","./products.json","./shelf-map.svg?v=excel1"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("tanashita-stock-shell-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
 event.respondWith(fetch(event.request).catch(async()=>{const cache=await caches.open(CACHE);const hit=await cache.match(event.request);return hit||Response.error()}));
});
