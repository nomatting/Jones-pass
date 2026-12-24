// Saves every file on first visit, then always serves the saved copy.
const V='jones-pass-13b00fa6f5', FILES=["./", "OrbitControls.js", "barlow-500.woff2", "barlow-600.woff2", "barlow-700.woff2", "elevation.json", "exposure.json", "icon-180.png", "icon-512.png", "index.html", "manifest.webmanifest", "three.min.js", "model.js", "files.json"];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('jones-pass-')&&n!==V).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(caches.open(V).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||(e.request.mode==='navigate'&&await c.match('./'))||fetch(e.request)))});
