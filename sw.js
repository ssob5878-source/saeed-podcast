const CACHE='saeed-podcast-shell-v18';
const CORE=['./','./index.html','./style.css?v=18','./ui.js?v=18','./gemini.js?v=18','./manifest.webmanifest','./icon.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('saeed-podcast-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url),scope=new URL(self.registration.scope);
 if(req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 if(req.mode==='navigate'){event.respondWith(fetch(req,{cache:'no-cache'}).then(res=>{if(!res.ok)throw Error('navigation');return res}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return}
 if(!/\.(?:js|mjs|css|svg|webmanifest)$/.test(url.pathname))return;
 event.respondWith(caches.open(CACHE).then(async cache=>{const found=await cache.match(req);if(found)return found;const response=await fetch(req);if(response.ok)await cache.put(req,response.clone());return response}));
});
