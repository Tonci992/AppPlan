// Uvijek najnovija verzija: prvo mreža, a bez interneta zadnja spremljena kopija.
// Verzija: v535 (nova veza s bazom, upiti za Lager)
const C='proizvodnja';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});
// Obavijesti (push): naslov, tekst, broj na ikoni.
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data?e.data.text():''}}
  const b=d.n!=null&&self.navigator&&self.navigator.setAppBadge?self.navigator.setAppBadge(d.n).catch(()=>{}):Promise.resolve();
  e.waitUntil(Promise.all([b,self.registration.showNotification(d.title||'APP PLAN',{body:d.body||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag||'chat',renotify:true,data:{url:d.url||'./'}})]))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{for(const c of l)if('focus' in c)return c.focus();return self.clients.openWindow(url)}))});
