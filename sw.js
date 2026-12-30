// Offline shell. With ?coi=1 it also adds the headers that let EmulatorJS use several CPU threads.
const CACHE='romik-1', COI=new URL(location).searchParams.has('coi');
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.delete('kilobrick-1').then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin) return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE); let r;
    try{ r=await fetch(e.request); if(r.status===200) c.put(e.request,r.clone()).catch(()=>{}) }
    catch(err){ r=await c.match(e.request,{ignoreSearch:true}); if(!r) throw err }
    if(!COI||r.type==='opaque'||r.type==='opaqueredirect') return r;
    const h=new Headers(r.headers);
    h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','credentialless');h.set('Cross-Origin-Resource-Policy','cross-origin');
    return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});
  })());
});
