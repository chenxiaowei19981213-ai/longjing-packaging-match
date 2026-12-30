const CACHE_NAME='longjing-packaging-v38';
const FILES=['./icons/desktop-180.png?v=34','./icons/desktop-192.png?v=34','./icons/desktop-512.png?v=34','./manifest.webmanifest?v=34','./query-ux.js?v=1','./query-ux.js?v=2','./carton-count.js?v=1','./','./index.html','./style.css?v=modern3','./app.js?v=ux32','./model.html','./model.js?v=modern4','./accessory.html','./accessory.js?v=modern4','./accessory-count.js?v=1','./accessory.css?v=1','./accessory-skus.json?rev=16','./theme.css?v=2','./feedback.js?v=mascot18','./scroll-snap.js?v=modern1','./carton-codes.json','./products.json?rev=2','./manifest.webmanifest','./assets/longjing-logo.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('longjing-packaging-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));}return response;}).catch(()=>caches.match(event.request).then(r=>r||caches.match('./index.html'))));return;}
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));}
    return response;
  }).catch(()=>caches.match('./index.html'))));
});
