const C="fil-v101",A=["./","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./badge-96.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);
 if(r.method!=="GET"||u.hostname.endsWith("supabase.co")||/tesseract|tessdata|projectnaptha/i.test(u.href))return;
 const net=fetch(r).then(n=>{if(n.ok||n.type==="opaque"){const cp=n.clone();caches.open(C).then(c=>c.put(r,cp))}return n});
 e.respondWith(r.mode==="navigate"?net.catch(()=>caches.match("./index.html")):caches.match(r).then(h=>h||net));});
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(x){}
 e.waitUntil(self.registration.showNotification(d.titre||"Mes filaments 3D",{body:d.corps||"",tag:d.tag||"info",renotify:true,icon:"./icon-192.png",badge:"./badge-96.png",lang:"fr",data:{lien:d.lien||""}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const l=(e.notification.data||{}).lien||"";
 e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async w=>{
  const c=w.find(x=>x.visibilityState==="visible")||w[0];
  if(c){try{await c.focus();if(l)c.postMessage({notif:l});return}catch(x){}}
  return self.clients.openWindow("./"+(l?"#"+l:""))}))});
