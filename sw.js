// Offline shell. With ?coi=1 it also adds the headers that let EmulatorJS use several CPU threads.
const CACHE='romik-1', COI=new URL(location).searchParams.has('coi');
/* Safari ignores 'credentialless', so it gets 'require-corp', and the worker marks outside files as allowed. */
const SAFARI=/AppleWebKit/.test(navigator.userAgent)&&!/Chrome|Chromium/.test(navigator.userAgent);
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.delete('kilobrick-1').then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET') return;
  if(u.origin!==location.origin){
    if(COI&&SAFARI&&e.request.mode==='no-cors') e.respondWith(allow(e.request));
    return;
  }
  e.respondWith((async()=>{
    const c=await caches.open(CACHE); let r;
    try{ r=await fetch(e.request); if(r.status===200) c.put(e.request,r.clone()).catch(()=>{}) }
    catch(err){ r=await c.match(e.request,{ignoreSearch:true}); if(!r) throw err }
    if(!COI||r.type==='opaque'||r.type==='opaqueredirect') return r;
    const h=new Headers(r.headers);
    h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy',SAFARI?'require-corp':'credentialless');h.set('Cross-Origin-Resource-Policy','cross-origin');
    return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});
  })());
});
async function allow(req){
  try{
    const r=await fetch(req.url,{mode:'cors',credentials:'omit'}), h=new Headers(r.headers);
    h.set('Cross-Origin-Resource-Policy','cross-origin');
    return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});
  }catch(err){ return fetch(req) }
}
