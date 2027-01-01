const CACHE='saeed-podcast-shell-v20.4.1';
const CORE=['./','./index.html','./style.css?v=20.4.1','./ui.js?v=20.4.1','./gemini.js?v=20.4.1','./sync.js?v=20.4.1','./mp3-worker.js?v=20.4.1','./vendor/lame.min.js','./manifest.webmanifest?v=20.4.1','./icon.svg?v=20.4.1','./vendor/hero-wave.webp?v=20.4.1'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('saeed-podcast-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url),scope=new URL(self.registration.scope);
 if(req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 if(req.mode==='navigate'){event.respondWith(fetch(req,{cache:'no-cache'}).then(res=>{if(!res.ok)throw Error('navigation');return res}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return}
 if(!/\.(?:js|mjs|css|svg|webp|webmanifest)$/.test(url.pathname))return;
 event.respondWith(caches.open(CACHE).then(async cache=>{const found=await cache.match(req);if(found)return found;const response=await fetch(req);if(response.ok)await cache.put(req,response.clone());return response}));
});
