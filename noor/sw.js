const V='noor-v2';
const CORE=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','data/meta.json','fonts/AmiriQuran-Regular.ttf'];
const DATA=['data/quran-ar.json','data/en-yusufali.json','data/en-pickthall.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE).then(()=>Promise.allSettled(DATA.map(u=>c.add(u))))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  const isPage=req.mode==='navigate'||url.pathname.endsWith('.html')||url.pathname.endsWith('/');
  if(isPage){
    e.respondWith(fetch(req).then(res=>{const copy=res.clone();caches.open(V).then(c=>c.put(req,copy)).catch(()=>{});return res;}).catch(()=>caches.match(req).then(r=>r||caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(r=>r||fetch(req).then(res=>{if(res.ok&&url.origin===location.origin){const copy=res.clone();caches.open(V).then(c=>c.put(req,copy)).catch(()=>{});}return res;})));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{for(const c of list){if('focus' in c)return c.focus();}return self.clients.openWindow('./');}));
});
