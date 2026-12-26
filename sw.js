const CACHE='mokkiappi-v2.2.0-reminder-1';
const URLS=['./','./index.html','./style.css','./app.js','./backup.js','./backup-reminder.js','./backup-reminder.css','./drive-ohje.html','./manifest.webmanifest','./assets/icon-192.png','./assets/icon-512.png','./assets/hero.jpg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(URLS.map(url=>new Request(new URL(url,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('mokkiappi-v')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
 if(r.mode==='navigate'){event.respondWith(fetch(r).then(res=>res.ok?res:caches.match('./index.html')).catch(()=>caches.match('./index.html')));return}
 event.respondWith(caches.match(r).then(hit=>hit||fetch(r)));
});
