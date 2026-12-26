const CACHE='mokkiappi-v2.4.0-caruna-1';
const URLS=['./','./index.html','./style.css','./app.js','./tuya-import.js','./caruna-import.js','./backup.js','./backup-reminder.js','./backup-reminder.css','./drive-ohje.html','./manifest.webmanifest','./assets/icon-192.png','./assets/icon-512.png','./assets/hero.jpg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(URLS.map(url=>new Request(new URL(url,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('mokkiappi-v')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
async function receiveSharedCSV(request){
 const scope=self.registration.scope,redirect=key=>Response.redirect(new URL('./?tuya-share='+key,scope).href,303);
 try{
  const form=await request.formData(),files=form.getAll('file');if(files.length!==1||!files[0]||typeof files[0].arrayBuffer!=='function'||!files[0].size||files[0].size>2*1024*1024)return redirect('error');
  const file=files[0];if(!/\.csv$/i.test(file.name)&&!/^text\/(csv|plain)(;|$)/i.test(file.type)&&file.type!=='application/octet-stream'&&file.type!=='application/vnd.ms-excel')return redirect('error');
  const key=Date.now()+'-'+Math.random().toString(36).slice(2),cache=await caches.open('mokkiappi-tuya-inbox-v1');
  for(const old of await cache.keys()){const t=Number(new URL(old.url).pathname.split('/').pop().split('-')[0]);if(Number.isFinite(t)&&Date.now()-t>3600000)await cache.delete(old)}
  await cache.put(new URL('./tuya-inbox/'+key,scope).href,new Response(file,{headers:{'Content-Type':'text/csv'}}));
  return redirect(key);
 }catch(e){return redirect('error')}
}
self.addEventListener('fetch',event=>{if(event.request.method==='POST'&&event.request.url===new URL('./share-tuya/',self.registration.scope).href){event.respondWith(receiveSharedCSV(event.request));return;}const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;
 if(r.mode==='navigate'){event.respondWith(fetch(r).then(res=>res.ok?res:caches.match('./index.html')).catch(()=>caches.match('./index.html')));return}
 event.respondWith(caches.match(r).then(hit=>hit||fetch(r)));
});
