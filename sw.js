// Saves every file, then always serves the saved copy. A new version is used only once all of it has arrived.
const V='avydar-852718a072', FILES=["./", "OrbitControls.js", "barlow-500.woff2", "barlow-600.woff2", "barlow-700.woff2", "elevation.json", "exposure.json", "icon-180.png", "home-jones.jpg", "home-map.jpg", "icon-512.png", "index.html", "manifest.webmanifest", "three.min.js", "model.js", "sun.js", "winter.js", "ski.js", "track.js", "files.json"];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(V);await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
 if(!(await(await c.match('index.html')).text()).includes(V.slice(7))||!(await(await c.match('./')).text()).includes(V.slice(7))){await caches.delete(V);throw Error('Mixed versions, will retry')}
 await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{const k=(await caches.keys()).filter(n=>/^(avydar|jones-pass)-/.test(n)&&n!==V);
 await Promise.all(k.map(n=>caches.delete(n)));await self.clients.claim();
 // pages from before AvyDar cannot reload themselves
 if(k.some(n=>n.startsWith('jones-pass-')))for(const w of await self.clients.matchAll({type:'window'}))w.navigate(w.url).catch(()=>{})})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(caches.open(V).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request).catch(async x=>{if(e.request.mode==='navigate')return Response.redirect(self.registration.scope+'?nosignal');throw x})))});
