'use strict';
const CDN='https://cdn.emulatorjs.org/stable/data/';
/* 3DS is only in the pre-release EmulatorJS, so only 3DS games use it. */
const CDN_NEXT='https://cdn.emulatorjs.org/nightly/data/';
const $=id=>document.getElementById(id);
/* Build DOM safely: text is always text, never markup. */
function h(tag,props={},...kids){
  const e=document.createElement(tag);
  for(const [k,v] of Object.entries(props)) k in e&&k!=='list'?e[k]=v:e.setAttribute(k,v);
  e.append(...kids.flat().filter(k=>k!==null&&k!==undefined&&k!==false)); return e;
}
let toastTimer;
function toast(t,ms=2600){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,ms)}

/* ================= systems ================= */
const SYS={
  n64:{name:'64-bit',ext:'z64 n64 v64',pad:'n'}, gb:{name:'GB / GBC',ext:'gb gbc',pad:'0'},
  gba:{name:'GBA',ext:'gba',pad:'0'}, nes:{name:'NES',ext:'nes fds unf unif',pad:'0'},
  snes:{name:'SNES',ext:'sfc smc fig swc',pad:'4'}, nds:{name:'DS',ext:'nds',pad:'4'},
  segaMD:{name:'Mega Drive',ext:'md gen smd',pad:'4'}, segaMS:{name:'Master System',ext:'sms',pad:'0'},
  segaGG:{name:'Game Gear',ext:'gg',pad:'0'}, pce:{name:'PC Engine',ext:'pce',pad:'0'},
  ngp:{name:'Neo Pocket',ext:'ngp ngc',pad:'0'}, ws:{name:'WonderSwan',ext:'ws wsc',pad:'4'},
  '3ds':{name:'3DS',ext:'3ds cci cxi 3dsx zcci zcxi z3dsx',pad:'3'},
  psx:{name:'PS1',ext:'cue chd pbp ecm',pad:'p'}, ps2:{name:'PS2',ext:'isz',pad:'p'},
  switch:{name:'Switch',ext:'nsp xci nro',pad:'4'},
  vb:{name:'Virtual Boy',ext:'vb',pad:'4'}, atari2600:{name:'Atari 2600',ext:'a26',pad:'0'}
};
const EXT={}; for(const [k,s] of Object.entries(SYS)) s.ext.split(' ').forEach(e=>EXT[e]=k);
const IMG={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'};
const LOOSE=/^(bin|iso|img)$/;   /* these could be several systems, so look inside */
const extOf=n=>(n.match(/\.([^./]+)$/)||['',''])[1].toLowerCase();
const baseOf=n=>n.split('/').pop().replace(/\.[^.]+$/,'');
const tidy=n=>baseOf(n).replace(/[\[(][^\])]*[\])]/g,'').replace(/[_]+/g,' ').replace(/\s+/g,' ').trim()||baseOf(n);
const matchKey=n=>tidy(n).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');

/* ================= storage ================= */
let dbp;
const db=()=>dbp||=new Promise((ok,no)=>{
  const o=indexedDB.open('kilobrick-library',1);
  o.onupgradeneeded=()=>['games','roms','prog'].forEach(s=>o.result.createObjectStore(s));
  o.onsuccess=()=>ok(o.result); o.onerror=()=>no(o.error);
});
async function tx(store,mode,fn){
  const d=await db();
  return new Promise((ok,no)=>{const t=d.transaction(store,mode),q=fn(t.objectStore(store));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)});
}
const get=(s,k)=>tx(s,'readonly',o=>o.get(k)), put=(s,k,v)=>tx(s,'readwrite',o=>o.put(v,k)), del=(s,k)=>tx(s,'readwrite',o=>o.delete(k));
const prefs=Object.assign({speed:'fast',pad:'auto',volume:.6,control:'buttons',threads:false,fps:false,syncRoms:true,clientId:''},JSON.parse(localStorage.getItem('kb-prefs')||'{}'));
const savePrefs=()=>localStorage.setItem('kb-prefs',JSON.stringify(prefs));

/* ================= library data ================= */
let catalog=[], games=new Map(), filter='all', query='';
async function loadLibrary(){
  try{catalog=await (await fetch('catalog.json')).json()}catch(e){catalog=[]}
  const d=await db(), saved=await new Promise((ok,no)=>{const o=d.transaction('games').objectStore('games'),r=[];o.openCursor().onsuccess=e=>{const c=e.target.result;if(c){r.push(c.value);c.continue()}else ok(r)}});
  const mine=new Map(saved.map(g=>[g.id,g]));
  games=new Map();
  for(const c of catalog) games.set(c.id,{...c,pack:true,...mine.get(c.id)});
  for(const g of saved) if(!games.has(g.id)&&!g.id.startsWith('pack:')) games.set(g.id,g);
}
const shown=()=>[...games.values()].filter(g=>!g.gone);
/* Keep only what differs from the built-in catalogue for free-pack games. */
async function saveGame(g,touch=true){
  if(touch) g.t=Date.now();
  games.set(g.id,g);
  const keep=g.pack?Object.fromEntries(['id','title','fav','last','secs','img','hasProg','gone','t'].filter(k=>k in g).map(k=>[k,g[k]])):g;
  await put('games',g.id,keep);
}
async function romOf(g){
  let b=await get('roms',g.id); if(b) return b;
  if(!g.pack) return null;
  const r=await fetch(g.rom); if(!r.ok) throw Error('missing');
  b=await r.blob(); await put('roms',g.id,b); return b;
}

/* ================= cover art ================= */
const urls=new Map();
const hash=s=>{let v=2166136261;for(const c of s)v=Math.imul(v^c.codePointAt(0),16777619);return v>>>0};
function drawnCover(g){
  const n=hash(g.title),P=[['#ff4b3e','#ffc93c','#0b1445'],['#19c6b4','#fff4d1','#0b1445'],['#ffc93c','#ff4b3e','#2440d8'],['#5fd3f3','#fff','#152a9c'],['#0b1445','#ff4b3e','#19c6b4'],['#ff8fb1','#fff4d1','#6a1b6e']][n%6];
  const r=(i,m)=>(hash(g.title+i)%m); let s='';
  switch((n>>>4)%4){
    case 0:{s=`<circle cx="${50+r(1,60)}" cy="46" r="24" fill="${P[1]}"/>`;for(let i=0;i<3;i++){const y=70+i*16;s+=`<path d="M0 ${y}L${20+r(i+5,40)} ${y-26}L${70+r(i+9,30)} ${y+6}L${110+r(i+13,30)} ${y-20}L160 ${y}V144H0Z" fill="${P[2]}" opacity="${.45+i*.25}"/>`}break}
    case 1:for(let i=6;i>0;i--)s+=`<circle cx="${30+r(2,100)}" cy="${30+r(3,60)}" r="${i*17}" fill="${P[i%2?1:2]}" opacity=".9"/>`;break;
    case 2:for(let i=0;i<6;i++)s+=`<path d="M${i*30-20+r(4,14)} 144V${112-i*17}H160V144Z" fill="${P[i%2?1:2]}"/>`;break;
    default:for(let y=0;y<5;y++)for(let x=0;x<6;x++){const k=r(x*7+y*31,4);if(k)s+=`<path d="${['','M0 0H28V28Z','M0 0A28 28 0 0 1 28 28H0Z','M14 0L28 14L14 28L0 14Z'][k]}" transform="translate(${x*28-4} ${y*28})" fill="${P[1+(k+x)%2]}"/>`}
  }
  const t=document.createElement('template'); t.innerHTML=`<svg viewBox="0 0 160 144" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0H160V144H0Z" fill="${P[0]}"/>${s}</svg>`;
  return t.content.firstChild;
}
function art(g){
  let src=g.cover||'';
  if(g.img){ const u=urls.get(g.id); if(!u||u.b!==g.img){if(u)URL.revokeObjectURL(u.u);urls.set(g.id,{b:g.img,u:URL.createObjectURL(g.img)})} src=urls.get(g.id).u }
  const box=h('span',{className:'art'},drawnCover(g));
  if(src){const i=h('img',{src,alt:'',loading:'lazy',className:g.photo?'':'px'});i.onerror=()=>i.remove();box.append(i)}
  return box;
}

/* ================= library screen ================= */
const ago=t=>{const m=(Date.now()-t)/6e4;return m<2?'just now':m<60?Math.round(m)+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'};
const spent=s=>s<60?'':s<3600?Math.round(s/60)+' min played':(s/3600).toFixed(1)+' h played';
function render(){
  const all=shown(), last=all.filter(g=>g.last).sort((a,b)=>b.last-a.last)[0], top=last||all[0], hero=$('hero');
  hero.replaceChildren(); hero.hidden=!top;
  if(top) hero.append(
    h('div',{className:'txt'},h('h1',{textContent:top.title}),
      h('p',{textContent:last?['Played '+ago(last.last),spent(last.secs||0)].filter(Boolean).join(', '):'Ready to play. '+all.length+' games are in your library.'}),
      h('div',{className:'acts'},h('button',{className:'go',textContent:top.hasProg?'Continue':'Play',onclick:()=>play(top)}),h('button',{className:'alt',textContent:'Details',onclick:()=>details(top)}))),
    h('div',{className:'set'},art(top)));
  const count=k=>all.filter(g=>g.core===k).length;
  const opts=[['all','All '+all.length],['fav','Favourites'],['mine','My games'],['pack','Free pack'],...Object.keys(SYS).filter(count).map(k=>[k,SYS[k].name])];
  $('chips').replaceChildren(...opts.map(([k,t])=>{const b=h('button',{textContent:t,onclick(){filter=k;render()}});b.setAttribute('aria-pressed',filter===k);return b}));
  const q=query.toLowerCase(), list=all.filter(g=>(filter==='all'||filter==='fav'&&g.fav||filter==='mine'&&!g.pack||filter==='pack'&&g.pack||g.core===filter)&&(g.title+' '+(g.by||'')).toLowerCase().includes(q))
    .sort((a,b)=>(b.last||0)-(a.last||0)||!!a.pack-!!b.pack||a.title.localeCompare(b.title));
  $('grid').replaceChildren(...list.map(g=>h('div',{className:'game'},
    h('button',{className:'open',onclick:()=>play(g)},art(g),h('b',{textContent:g.title}),h('small',{textContent:[SYS[g.core]?.name||'Choose system',g.by].filter(Boolean).join(', ')})),
    g.hasProg?h('span',{className:'flag',textContent:'Saved'}):null,
    (()=>{const b=h('button',{className:'more',textContent:'⋯',onclick:()=>details(g)});b.setAttribute('aria-label','Options for '+g.title);return b})())));
  $('none').hidden=!!list.length;
  $('none').textContent=q?'No game matches that search.':filter==='fav'?'Open a game’s ⋯ menu to add it to Favourites.':'Tap Add games to pick game files, images or a .zip.';
}
$('q').oninput=e=>{query=e.target.value;render()};

/* ================= dialogs ================= */
const dlg=$('dlg');
function show(...kids){dlg.replaceChildren(...kids.flat().filter(Boolean));if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)dlg.close()}});
const btn=(t,f,c='alt')=>h('button',{textContent:t,onclick:f,className:c});
const pick=(accept,many)=>new Promise(ok=>{const i=h('input',{type:'file',multiple:!!many,accept:accept||''});i.onchange=()=>ok([...i.files]);i.click()});
function sysSelect(g){
  const s=h('select',{},h('option',{value:'',textContent:'Choose'}),Object.entries(SYS).filter(([k])=>k!=='switch').map(([k,v])=>h('option',{value:k,textContent:v.name})));
  s.value=g.core||''; s.onchange=async()=>{g.core=s.value;await saveGame(g);render()}; return h('label',{},'System',s);
}
function details(g){
  const name=h('input',{type:'text',value:g.title}); name.onchange=async()=>{g.title=name.value.trim()||g.title;await saveGame(g);render()};
  let sure=false;
  show(art(g),h('h2',{textContent:g.title}),
    h('p',{textContent:[SYS[g.core]?.name,g.by&&'by '+g.by,spent(g.secs||0)].filter(Boolean).join(', ')}),
    h('div',{className:'row'},btn(g.hasProg?'Continue':'Play',()=>{dlg.close();play(g)},'go'),
      btn(g.hasProg?'Start over':(g.fav?'Unfavourite':'Favourite'),async()=>{if(g.hasProg){dlg.close();return play(g,true)}g.fav=!g.fav;await saveGame(g);render();details(g)}),
      g.hasProg&&btn(g.fav?'Unfavourite':'Favourite',async()=>{g.fav=!g.fav;await saveGame(g);render();details(g)}),
      btn('Change image',async()=>{const [f]=await pick('image/*');if(f){g.img=f;g.photo=true;await saveGame(g);render();details(g)}}),
      btn('Remove',async e=>{if(!sure){sure=true;e.target.textContent='Tap again to remove';return}await removeGame(g);dlg.close();render();toast('Removed')},'alt danger')),
    h('label',{},'Name',name), g.pack||g.core==='switch'||g.disc?null:sysSelect(g),
    g.pack&&h('p',{className:'note'},'Free homebrew, licence '+g.license+'. ',h('a',{href:g.source,target:'_blank',rel:'noopener',textContent:'Source and author'})));
}
async function psxBios(){
  const b=await get('roms','bios:psx');
  show(h('h2',{textContent:'PS1 BIOS'}),h('p',{textContent:b?b.name+' is saved on this device.':'Optional. Many PS1 games start without it, but some need the BIOS file from a console you own, such as scph5501.bin.'}),
    h('p',{className:'note',textContent:'Match it to your games: scph5500 for Japan, scph5501 for USA, scph5502 for Europe. It is never synced.'}),
    h('div',{className:'row'},b&&btn('Remove',async()=>{await del('roms','bios:psx');psxBios()},'alt danger'),btn(b?'Replace':'Add BIOS file',async()=>{
      const [f]=await pick(); if(!f) return; if(f.size!==524288) return toast('A PS1 BIOS is exactly 512 KB. That file is not one.');
      await put('roms','bios:psx',{name:/^scph\d+\.bin$/i.test(f.name)?f.name.toLowerCase():'scph5501.bin',blob:f}); toast('PS1 BIOS saved'); psxBios()},'go'),btn('Back',settings)));
}
async function removeGame(g){
  await del('roms',g.id);await del('prog',g.id);
  const keep=g.pack?{...g}:{id:g.id,title:g.title,core:g.core}; delete keep.img; delete keep.hasProg;
  await saveGame({...keep,gone:true});
}
function settings(){
  const check=(k,t,f)=>{const i=h('input',{type:'checkbox',checked:prefs[k]});i.onchange=()=>{prefs[k]=i.checked;savePrefs();f&&f()};return h('label',{},t,i)};
  const sel=(k,t,o)=>{const s=h('select',{},o.map(([v,n])=>h('option',{value:v,textContent:n})));s.value=prefs[k];s.onchange=()=>{prefs[k]=s.value;savePrefs()};return h('label',{},t,s)};
  show(h('h2',{textContent:'Settings'}),
    sel('speed','Speed',[['turbo','Turbo'],['fast','Fast'],['sharp','Sharp picture']]),
    h('p',{className:'note',textContent:'Speed applies to 64-bit games. Turbo also skips some effects, so a few games may show glitches.'}),
    check('threads','Use several CPU cores (experimental)',threads), check('fps','Show FPS in games'),
    controlSelect(), h('div',{className:'row'},btn('3DS settings',settings3ds),btn('PS1 BIOS',psxBios)),
    sel('pad','Button visibility',[['auto','Fade when idle'],['always','Always visible'],['off','Hidden']]),
    h('div',{className:'row'},btn('Export backup',exportAll),btn('Import backup',()=>$('file').click()),
      shown().length<games.size&&btn('Restore free pack',async()=>{for(const g of games.values())if(g.pack&&g.gone){g.gone=false;await saveGame(g)}render();dlg.close()},'alt wide'),
      btn('Done',()=>dlg.close(),'go wide')),
    h('p',{className:'note',textContent:'On iPhone, use Share, then Add to Home Screen. Opened from there, games fill the whole screen.'}));
}
$('settings').onclick=settings;

/* ================= adding games ================= */
const MAX=900*1024*1024;
async function idFor(blob){
  /* very large files: fingerprint both ends and the size, so they never load into memory whole */
  if(blob.size>268435456) return 'big'+blob.size.toString(36)+await idFor(new Blob([blob.slice(0,1048576),blob.slice(-1048576)]));
  if(!crypto.subtle) return 'f'+hash(blob.size+String.fromCharCode(...new Uint8Array(await blob.slice(0,4096).arrayBuffer()))).toString(16);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1',await blob.arrayBuffer()))].map(v=>v.toString(16).padStart(2,'0')).join('');
}
async function sniff(blob,name){
  const m=[...new Uint8Array(await blob.slice(0,4).arrayBuffer())].map(v=>v.toString(16).padStart(2,'0')).join('');
  if(['80371240','37804012','40123780'].includes(m)) return 'n64';
  if(m==='4e45531a') return 'nes';
  const e=extOf(name);
  if(e==='chd'&&blob.size>1e9) return 'ps2';
  if(LOOSE.test(e)){const d=await Disc.inspect(blob);return d?.core||null}
  return EXT[e]||null;
}
/* A 3DS cartridge header says whether its contents are encrypted. Read only, nothing is unlocked. */
async function locked3ds(f){
  const at=async o=>new DataView(await f.slice(o,o+0x200).arrayBuffer()), mg=v=>v.byteLength<0x200?'':String.fromCharCode(...new Uint8Array(v.buffer,0x100,4));
  let v=await at(0); if(mg(v)==='NCSD') v=await at(v.getUint32(0x120,true)*0x200);
  return mg(v)==='NCCH'&&!(v.getUint8(0x18F)&4);
}
async function addRom(blob,name,out,force){
  if(blob.size===524288&&/^(scph|psxonpsp)[^/]*\.bin$/i.test(name.split('/').pop())){
    await put('roms','bios:psx',{name:name.split('/').pop().toLowerCase().replace('psxonpsp','PSXONPSP'),blob}); out.bios=true; return true;
  }
  const core=force??await sniff(blob,name); if(!core&&force===undefined&&!LOOSE.test(extOf(name))) return false;
  if(core==='ps2') return addPs2(blob,name,out);
  if(core==='switch') return addSwitch(blob,name,out);
  const id=await idFor(blob), old=games.get(id);
  await put('roms',id,blob);
  const g=old&&!old.gone?old:{id,title:tidy(name),file:name.split('/').pop(),core:core||'',added:Date.now()};
  if(core==='3ds') g.locked=await locked3ds(blob);
  await saveGame(g); out.games.push([g,name]); return true;
}
/* PS2 discs are too big to keep in a browser, so only the details are kept. */
async function addPs2(blob,name,out){
  const d=await Disc.inspect(blob), id='p2'+(await idFor(blob.slice(0,1048576)))+blob.size.toString(36), old=games.get(id);
  const g=old&&!old.gone?old:{id,title:tidy(name),file:name.split('/').pop(),core:'ps2',added:Date.now()};
  g.disc={serial:d?.serial||'',region:d?.region||'',size:blob.size}; await saveGame(g); out.games.push([g,name]); out.ps2=g; return true;
}
async function addDiscs(items,out){
  const {sets,missing,rest}=await Disc.join(items);
  for(const s of sets) await addRom(s.blob,s.name,out,s.info?.core||'');
  if(missing.length) out.tracks=missing[0];
  return rest;
}
/* Switch packages can be many gigabytes: keep the details and pictures, not the file. */
async function addSwitch(f,name,out){
  toast('Reading '+name.split('/').pop(),60000);
  const r=await SwitchFile.read(f); if(!r.kind) return false;
  const id='sw'+(await idFor(f.slice(0,1048576)))+f.size.toString(36), old=games.get(id);
  const g=old&&!old.gone?old:{id,title:r.title||tidy(name),by:r.by,file:name.split('/').pop(),core:'switch',added:Date.now()};
  Object.assign(g,{shots:r.pics,sw:{kind:r.kind,size:f.size,count:r.files.length,locked:r.locked,cut:!!r.cut}});
  if(!g.img&&r.pics[0]){g.img=r.pics[0];g.photo=true}
  await saveGame(g); out.games.push([g,name]); out.sw=g; return true;
}
const gb=n=>n>=1e9?(n/1e9).toFixed(1)+' GB':n>=1e6?Math.round(n/1e6)+' MB':Math.max(1,Math.round(n/1e3))+' KB';
/* Opening a Switch game: check every route and say plainly what each one can do. */
async function trySwitch(g){
  const s=g.sw||{}, list=h('ul',{className:'steps'}), pics=h('div',{className:'pics'}), end=h('p',{textContent:'Checking every way to run it'});
  for(const b of g.shots||[]){const u=URL.createObjectURL(b),i=h('img',{src:u,alt:'Picture from this game file'}),p=h('button',{onclick:async()=>{g.img=b;g.photo=true;await saveGame(g);render();toast('Set as cover')}},i);p.setAttribute('aria-label','Use this picture as the cover');i.onload=()=>URL.revokeObjectURL(u);pics.append(p)}
  show(h('h2',{textContent:g.title}),end,list,pics,h('div',{className:'row'},btn('Options',()=>details(g)),btn('Close',()=>dlg.close(),'go')));
  const step=(ok,t,d)=>list.append(h('li',{className:ok?'ok':'no'},h('b',{textContent:t}),h('span',{textContent:d})));
  step(!s.cut,'Open the '+(s.kind||'Switch')+' file',s.cut?'Part of the file is missing. Copy it again.':s.count+(s.count===1?' file':' files')+' inside, '+gb(s.size||0));
  step(!!g.shots?.length,'Find pictures',g.shots?.length?g.shots.length+' found. Tap one to use it as the cover.':'None are stored openly in this file. Add your own from Options.');
  step(s.locked===false,'Read the game code',s.locked===false?'Not encrypted':s.locked?'Encrypted. Romik does not unlock it.':'No game code found');
  step(false,'EmulatorJS','It has no Switch emulator.');
  let found=null;
  try{const r=await fetch('https://api.github.com/repos/voland-emu/Voland/releases?per_page=1');if(r.ok)found=(await r.json())[0]||false}catch(e){}
  step(!!found,'Voland',found?'Release '+found.tag_name+' is out. Check its page to see if it runs games.':found===false?'No release yet, so there is nothing to run the game with.':'Could not check for a release just now.');
  list.lastChild.append(h('a',{href:'https://github.com/voland-emu/Voland',target:'_blank',rel:'noopener',textContent:'Open Voland'}));
  end.textContent='No browser emulator can play this yet. It stays in your library, and Romik checks Voland again each time you open it.';
}
async function readFile(f,name,out,depth=0){
  const e=extOf(name);
  if(IMG[e]) return out.images.push([new Blob([f],{type:IMG[e]}),name]);
  if(e==='zip'){
    let z; try{z=await JSZip.loadAsync(f)}catch(x){return out.bad.push(name)}
    if(z.file('romik.json')||z.file('kilobrick.json')) return importBackup(z,out);
    const cd=Object.values(z.files).some(it=>/\.cue$/i.test(it.name)), parts=[];
    for(const it of Object.values(z.files)){
      const x=extOf(it.name);
      if(it.dir||/__MACOSX|(^|\/)\./.test(it.name)||!(EXT[x]||IMG[x]||LOOSE.test(x)||cd&&x==='wav'||x==='zip'&&depth<1)) continue;
      if((it._data?.uncompressedSize||0)>MAX){out.bad.push(it.name);continue}
      toast('Unpacking '+it.name.split('/').pop(),60000);
      const b=await it.async('blob');
      if(cd&&(LOOSE.test(x)||x==='cue'||x==='wav')) parts.push([b,it.name]); else await readFile(b,it.name,out,depth+1);
    }
    if(cd) for(const [b,n] of await addDiscs(parts,out)) await readFile(b,n,out,depth+1);
    return;
  }
  if(e==='cia'){toast('.cia is an installer, not a game Romik can start. Use .3ds or .cci.',6000);return out.cia=true}
  if(!await addRom(f,name,out)) out.bad.push(name);
}
async function addFiles(files){
  if(!files.length) return;
  const out={games:[],images:[],bad:[],restored:0}; toast('Adding games',60000);
  try{
    let list=files.map(f=>[f,f.name]);
    if(list.some(x=>/\.cue$/i.test(x[1]))) list=await addDiscs(list,out);
    for(const [f,n] of list) await readFile(f,n,out);
  }
  catch(e){ toast(e&&e.name==='QuotaExceededError'?'This browser is out of storage space.':'Something went wrong while adding files.'); await loadLibrary(); return render() }
  navigator.storage?.persist?.().catch(()=>{});
  /* images named like a game become its cover */
  let used=0; const pool=[...games.values()].filter(g=>!g.gone);
  for(const [b,n] of out.images){
    const k=matchKey(n), g=pool.find(g=>matchKey(g.file||g.title)===k||matchKey(g.title)===k)||(out.games.length===1&&out.images.length===1?out.games[0][0]:null);
    if(g){g.img=b;g.photo=true;await saveGame(g);used++}
  }
  if(out.games.length) filter='all';
  render();
  const s=[]; if(out.games.length)s.push(out.games.length+(out.games.length>1?' games added':' game added')); if(used)s.push(used+(used>1?' covers set':' cover set')); if(out.restored)s.push(out.restored+' restored');
  if(out.bad.length)s.push(out.bad.length+' not recognised'); if(out.images.length>used)s.push((out.images.length-used)+' images matched no game');
  if(out.bios)s.push('PS1 BIOS saved'); if(out.tracks)s.push('add the .bin files together with '+out.tracks);
  if(out.cia&&!s.length) return;
  toast(s.join(', ')||'No games found in that file',4000);
  const ask=out.games.map(x=>x[0]).find(g=>!g.core); if(ask) details(ask); else if(out.sw) trySwitch(out.sw); else if(out.ps2) Disc.openPs2(out.ps2);
}
/* ---- choose where a game comes from ---- */
function addMenu(){
  show(h('h2',{textContent:'Add games'}),h('p',{textContent:'Pick game files, images or a .zip, or paste a direct link to one.'}),
    h('div',{className:'row'},btn('Import file',()=>$('file').click(),'go wide'),btn('From direct link',linkMenu,'alt wide')));
}
/* A GitHub file page is not the file itself, so point at the file. */
function directUrl(t){
  let u; try{u=new URL(t.trim())}catch(e){return null}
  if(u.protocol!=='https:'||u.username) return null;
  const m=u.hostname==='github.com'&&u.pathname.match(/^\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/);
  return m?new URL('https://raw.githubusercontent.com/'+m.slice(1).join('/')):u;
}
function linkName(r,u){
  const c=r.headers.get('Content-Disposition')||'', m=c.match(/filename\*=UTF-8''([^;]+)/i)||c.match(/filename="?([^";]+)/i);
  let n=m?m[1]:(new URL(r.url||u).pathname.split('/').pop()||u.pathname.split('/').pop());
  try{n=decodeURIComponent(n)}catch(e){} return n.split(/[\\/]/).pop()||'game';
}
async function download(u,signal,tell){
  const r=await fetch(u,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok) throw Object.assign(Error(),{say:r.status===404?'There is no file at that link.':'The site refused the download (error '+r.status+').'});
  if(/text\/html/i.test(r.headers.get('Content-Type')||'')) throw Object.assign(Error(),{say:'That link opens a web page, not a file. Copy the link of the download itself.'});
  const total=+r.headers.get('Content-Length')||0, rd=r.body.getReader(); let got=0, part=[], size=0, blobs=[];
  for(;;){
    const {done,value}=await rd.read(); if(done) break;
    part.push(value); size+=value.length; got+=value.length;
    if(size>16777216){blobs.push(new Blob(part));part=[];size=0}
    tell(got,total);
  }
  return new File([...blobs,...part],linkName(r,u));
}
function linkMenu(){
  const i=h('input',{type:'url',id:'link',placeholder:'https://…',autocomplete:'off'}), say=h('p',{className:'note',role:'status',textContent:'The link must start with https and end in the file. Only add games you have the right to use.'});
  let stop=null; const get=btn('Download',go,'go');
  i.setAttribute('aria-label','Direct link'); say.setAttribute('role','status');
  async function go(){
    if(stop) return; const u=directUrl(i.value);
    if(!u) return say.textContent='That is not a full https link.';
    const ctl=stop=new AbortController(); get.disabled=true; say.textContent='Connecting';
    const quit=()=>ctl.abort(); dlg.addEventListener('close',quit,{once:true});
    try{
      const f=await download(u,ctl.signal,(n,t)=>say.textContent=t>=n?'Downloading '+Math.floor(n/t*100)+'% of '+gb(t):'Downloaded '+gb(n));
      dlg.removeEventListener('close',quit); dlg.close(); await addFiles([f]);
    }catch(e){
      dlg.removeEventListener('close',quit); if(ctl.signal.aborted) return;
      say.replaceChildren(e.say||'That site does not let other pages download its files, or you are offline. ',e.say?'':h('a',{href:u.href,target:'_blank',rel:'noopener noreferrer',textContent:'Download it yourself'}),e.say?'':', then use Import file.');
    }finally{stop=null;get.disabled=false}
  }
  i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go()}};
  show(h('h2',{textContent:'Add from a link'}),i,say,h('div',{className:'row'},btn('Back',()=>{stop?.abort();addMenu()}),get)); i.focus();
}
$('add').onclick=addMenu;
$('file').onchange=e=>{const f=[...e.target.files];e.target.value='';if(dlg.open)dlg.close();addFiles(f)};
let drag=0; const files=e=>[...(e.dataTransfer?.types||[])].includes('Files');
addEventListener('dragenter',e=>{if(files(e)){drag++;$('drop').hidden=false}});
addEventListener('dragleave',e=>{if(files(e)&&--drag<=0){drag=0;$('drop').hidden=true}});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();drag=0;$('drop').hidden=true;addFiles([...e.dataTransfer.files])});

/* ================= backup zip ================= */
const plain=g=>{const {img,shots,cover,rom,by,license,source,...m}=g;if(g.core==='switch'&&by)m.by=by;return m};
async function exportAll(){
  toast('Building backup',60000);
  const z=new JSZip(), list=[...games.values()].filter(g=>g.t);
  z.file('romik.json',JSON.stringify({v:1,games:list.map(plain)}));
  for(const g of list){
    if(g.gone) continue;
    if(g.img) z.file('covers/'+g.id.replace(':','_'),g.img);
    if(!g.pack){const r=await get('roms',g.id);if(r)z.file('roms/'+g.id,r)}
    const p=await get('prog',g.id); if(p){z.file('progress/'+g.id.replace(':','_')+'.state',p.state);if(p.sav)z.file('progress/'+g.id.replace(':','_')+'.sav',p.sav)}
  }
  const u=URL.createObjectURL(await z.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:3}}));
  h('a',{href:u,download:'romik-backup.zip'}).click(); setTimeout(()=>URL.revokeObjectURL(u),6e4); toast('Backup downloaded');
}
async function importBackup(z,out){
  const list=JSON.parse(await (z.file('romik.json')||z.file('kilobrick.json')).async('string')).games;
  for(const m of list){
    if(typeof m.id!=='string') continue;
    const k=m.id.replace(':','_'), old=games.get(m.id); if(old&&(old.t||0)>=(m.t||0)&&!old.gone) continue;
    const g={...(m.pack?catalog.find(c=>c.id===m.id):{}),...m}, c=z.file('covers/'+k), r=z.file('roms/'+m.id), s=z.file('progress/'+k+'.state'), v=z.file('progress/'+k+'.sav');
    if(c) g.img=await c.async('blob'); if(r) await put('roms',m.id,await r.async('blob'));
    if(s) await put('prog',m.id,{t:m.t,state:await s.async('uint8array'),sav:v?await v.async('uint8array'):null});
    await saveGame(g,false); out.restored++;
  }
}

/* ================= playing ================= */
let cur=null, emu=null, startedAt=0, saving=null, lock=null, fresh=false, autosave;
const playEl=$('play');
const OPTIONS={
  sharp:{'mupen64plus-43screensize':'640x480'},
  fast:{'mupen64plus-43screensize':'320x240','mupen64plus-MultiSampling':'0','mupen64plus-txFilterMode':'None','mupen64plus-txEnhancementMode':'None'},
  turbo:{'mupen64plus-43screensize':'320x240','mupen64plus-MultiSampling':'0','mupen64plus-txFilterMode':'None','mupen64plus-txEnhancementMode':'None','mupen64plus-EnableFBEmulation':'False','mupen64plus-EnableCopyColorToRDRAM':'Off','mupen64plus-EnableCopyDepthToRDRAM':'Off'}
};
function goFull(){
  if(document.fullscreenElement) return;
  const e=document.documentElement, f=e.requestFullscreen||e.webkitRequestFullscreen;
  try{f&&Promise.resolve(f.call(e,{navigationUI:'hide'})).catch(()=>{})}catch(x){}
}
/* 3DS needs several CPU threads, which a browser allows only after a special reload. */
let sure3ds=false;
const MOBILE=()=>APPLE_TOUCH||/Android|Mobi/i.test(navigator.userAgent);
/* Phones and tablets get the lightest 3DS settings; "Old 3DS" also emulates less memory. */
const N3=()=>prefs.n3||={res:'auto',sys:'auto',cpu:'100',region:'Auto',lang:'English'};
function options3ds(){
  const n=N3(), o=MOBILE()?{...LIGHT_3DS}:{};
  if(n.res!=='auto') o['citra_resolution_factor']=n.res;
  if(n.sys!=='auto') o['citra_is_new_3ds']=n.sys;
  if(n.cpu!=='100') o['citra_cpu_clock_percentage']=n.cpu;
  o['citra_region_value']=n.region; o['citra_language_value']=n.lang;
  return o;
}
function settings3ds(){
  const n=N3(), sel=(k,t,o)=>{const s=h('select',{},o.map(([v,x])=>h('option',{value:v,textContent:x})));s.value=n[k];s.onchange=()=>{n[k]=s.value;savePrefs()};return h('label',{},t,s)};
  show(h('h2',{textContent:'3DS settings'}),h('p',{textContent:'These apply the next time you start a 3DS game.'}),
    DS.presetSelect(), h('div',{className:'row'},btn('Move and resize screens',()=>{dlg.close();document.body.classList.add('playing');playEl.hidden=false;$('wait').hidden=true;playEl.classList.add('nopad','editing');DS.editor()},'alt wide')),
    sel('res','Picture',[['auto','Automatic'],['1','1x, least memory'],['2','2x'],['3','3x'],['4','4x, fast computers']]),
    sel('sys','Console',[['auto','Automatic'],['Old 3DS','3DS, less memory'],['New 3DS','New 3DS']]),
    sel('cpu','3DS processor speed',[['50','50%, may help slow devices'],['75','75%'],['100','Normal'],['150','150%'],['200','200%']]),
    sel('region','Region',['Auto','USA','Europe','Japan','Australia','Korea'].map(v=>[v,v==='Auto'?'Automatic':v])),
    sel('lang','Language',['English','Japanese','French','Spanish','German','Italian','Dutch','Portuguese','Russian','Korean'].map(v=>[v,v])),
    h('div',{className:'row'},btn('Back',settings),btn('Done',()=>dlg.close(),'go')));
}
const LIGHT_3DS={'citra_resolution_factor':'1','citra_texture_filter':'none','citra_custom_textures':'disabled','citra_use_disk_shader_cache':'disabled','citra_is_new_3ds':'Old 3DS'};
const APPLE_TOUCH=/iPad|iPhone/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
function ready3ds(g,startOver){
  const go=()=>{sure3ds=true;dlg.close();play(g,startOver)}, back=btn('Back',()=>dlg.close());
  if(!window.crossOriginIsolated){
    if(!('serviceWorker' in navigator)){
      const ios=/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
      show(h('h2',{textContent:ios?'Open Romik in Safari':'This browser can’t run 3DS'}),h('p',{textContent:ios?'On iPad and iPhone, 3DS can’t start in this browser. Open this same address in Safari, sign in, and add your 3DS game there.':'3DS needs a feature this browser doesn’t offer. Try Safari, Chrome, Edge or Firefox.'}),h('div',{className:'row'},btn('Back',()=>dlg.close(),'go wide')));
      return false;
    }
    if(sessionStorage.getItem('kb-iso-tried')){
      sessionStorage.removeItem('kb-iso-tried');
      show(h('h2',{textContent:'This browser can’t run 3DS'}),h('p',{textContent:'Multi-threading did not switch on. Close this tab, open Romik again and retry. If it still fails, use a computer.'}),h('div',{className:'row'},btn('Back',()=>dlg.close(),'go wide')));
    } else { sessionStorage.setItem('kb-iso-tried','1'); sessionStorage.setItem('kb-next',JSON.stringify([g.id,startOver])); isolate() }
    return false;
  }
  if(APPLE_TOUCH){
    show(h('h2',{textContent:'3DS will probably crash here'}),h('p',{textContent:'iPads and iPhones limit how much memory a web page can use. Romik will use the lowest 3DS settings, but a game can still be too big.'}),h('div',{className:'row'},back,btn('Try anyway',go,'go')));
    return false;
  }
  if(g.locked){
    show(h('h2',{textContent:'This game looks encrypted'}),h('p',{textContent:'The 3DS emulator only runs decrypted games, so this one will probably not start.'}),h('div',{className:'row'},back,btn('Try anyway',go,'go')));
    return false;
  }
  return true;
}
async function isolate(){
  if(!('serviceWorker' in navigator)) return toast('3DS needs the site to be online, on https');
  toast('Turning on 3DS mode',8000); prefs.iso=true; savePrefs();
  try{
    const r=await navigator.serviceWorker.register('sw.js?coi=1'), w=r.installing||r.waiting;
    if(w) await new Promise(ok=>{const c=()=>{if(w.state==='activated'||w.state==='redundant')ok()};w.addEventListener('statechange',c);c();setTimeout(ok,5000)});
    location.reload();
  }catch(e){toast('3DS mode could not be turned on here')}
}
async function play(g,startOver=false){
  if(cur) return;
  if(!g.core) return details(g);
  if(g.core==='switch') return trySwitch(g);
  if(g.core==='ps2') return Disc.openPs2(g);
  if(g.core==='3ds'&&!sure3ds&&!ready3ds(g,startOver)) return;
  sure3ds=false;
  goFull();                                        /* must happen inside the tap */
  cur=g; fresh=startOver; emu=null; document.body.classList.add('playing'); playEl.hidden=false; $('wait').hidden=false; $('waitback').hidden=true;
  $('waitart').replaceChildren(art(g)); $('waittext').textContent='Starting '+g.title; dressPad(g.core); applyPad();
  history.pushState({play:1},'');
  let blob,bios; try{blob=await romOf(g);if(g.core==='psx')bios=await get('roms','bios:psx')}catch(e){}
  if(cur!==g) return;
  if(!blob) return failed('The game file is not on this device. Add it again, or sign in and sync.');
  window.KB_BOOT={blob,bios,core:g.core,file:g.pack?g.rom.split('/').pop():(g.file||g.title+'.'+SYS[g.core].ext.split(' ')[0]),name:g.id.replace(':','-'),cdn:g.core==='3ds'?CDN_NEXT:CDN,threads:g.core==='3ds'||prefs.threads,volume:prefs.volume,
    split:g.core==='3ds'&&!!prefs.ds?.custom,
    options:{...(g.core==='n64'?OPTIONS[MOBILE()&&prefs.speed==='sharp'?'fast':prefs.speed]:{}),...(g.core==='3ds'?options3ds():{}),...(prefs.fps?{fps:'show'}:{})},started,failed,pause:pauseMenu};
  $('frame').contentWindow.location.replace('play.html');   /* replace: Back leaves the game */
  setTimeout(()=>{if(cur===g&&!emu){$('waittext').textContent='Still loading. The first start downloads the emulator.';$('waitback').hidden=false}},9000);
}
function failed(t){$('waittext').textContent=t;$('waitback').hidden=false}
async function started(e){
  emu=e; startedAt=Date.now(); const g=cur; g.last=Date.now(); await saveGame(g);
  const p=await get('prog',g.id);
  if(p&&!fresh) setTimeout(()=>{try{emu.gameManager.loadState(new Uint8Array(p.state));toast('Picked up where you left off')}catch(x){toast('The saved spot could not be loaded')}finally{$('wait').hidden=true}},500);
  else $('wait').hidden=true;
  focusGame(); wake(); poke(); keepAwake(); DS.start(); clearInterval(autosave); if(g.core!=='3ds') autosave=setInterval(()=>{if(!dlg.open)save(true)},180000);
}
const focusGame=()=>{try{$('frame').contentWindow.focus()}catch(e){}};
function keepAwake(){navigator.wakeLock?.request('screen').then(l=>lock=l).catch(()=>{})}
function setPaused(on){if(!emu)return;letGo();try{on?emu.pause():emu.play()}catch(e){try{emu.gameManager.toggleMainLoop(on?0:1)}catch(x){}}}
/* A snapshot is the exact moment; .sav is the cartridge's own save memory. */
function save(quiet){
  if(!emu||!cur) return Promise.resolve(false); if(saving) return saving;
  const g=cur,e=emu;
  return saving=(async()=>{
    try{
      const state=new Uint8Array(await e.gameManager.getState()); let sav=null;
      try{const s=e.gameManager.getSaveFile();if(s)sav=new Uint8Array(s)}catch(x){}
      await put('prog',g.id,{t:Date.now(),state,sav}); g.hasProg=true;
      g.secs=(g.secs||0)+Math.round((Date.now()-startedAt)/1000); startedAt=Date.now();
      if(!g.photo&&!g.cover) try{const s=await e.gameManager.screenshot();if(s&&s.length)g.img=new Blob([new Uint8Array(s)],{type:'image/png'})}catch(x){}
      await saveGame(g); if(!quiet) toast('Progress saved'); return true;
    }catch(x){ if(!quiet) toast('Could not save here. Try again in a moment.'); return false }
    finally{saving=null}
  })();
}
function controlSelect(){
  const s=h('select',{},h('option',{value:'buttons',textContent:'Buttons'}),h('option',{value:'touch',textContent:'Touch zones'}));
  s.value=prefs.control; s.onchange=()=>{prefs.control=s.value;savePrefs();letGo();DS.controls()}; return h('label',{},'Controls',s);
}
function pauseMenu(){
  if(!cur||dlg.open) return; if(!emu){return quit()}
  setPaused(true);
  let quitting=false;
  const close=()=>dlg.close(), vol=h('input',{type:'range',min:0,max:1,step:.05,value:prefs.volume});
  vol.oninput=()=>{prefs.volume=+vol.value;savePrefs();try{emu.setVolume(prefs.volume)}catch(e){}};
  const pad=h('select',{},[['auto','Fade when idle'],['always','Always visible'],['off','Hidden']].map(([v,n])=>h('option',{value:v,textContent:n}))); pad.value=prefs.pad; pad.onchange=()=>{prefs.pad=pad.value;savePrefs();applyPad()};
  show(h('h2',{textContent:cur.title}),h('div',{className:'row'},
    btn('Resume',close,'go wide'),btn('Save',()=>save()),
    btn('Load',async()=>{const p=await get('prog',cur.id);if(!p)return toast('Nothing saved yet');emu.gameManager.loadState(new Uint8Array(p.state));close();toast('Loaded')}),
    btn(emu.isFastForward?'Normal speed':'Fast forward',()=>{sim(27,1);close()}),
    btn(document.fullscreenElement?'Leave full screen':'Full screen',()=>{document.fullscreenElement?document.exitFullscreen():goFull();close()}),
    btn('Restart game',()=>{emu.gameManager.restart();close()}),
    btn('Keys and cheats',()=>{close();const b=$('frame').contentDocument.body,on=b.classList.toggle('menu');playEl.classList.toggle('nopad',on||padHidden());try{on?emu.menu.open(true):emu.menu.close()}catch(e){}toast(on?'Use the bar at the bottom. Pause again to hide it.':'')}),
    btn('Save and quit',async()=>{quitting=true;close();$('wait').hidden=false;$('waittext').textContent='Saving';await save(true);quit()},'alt wide')),
    cur.core==='3ds'&&DS.presetSelect(), cur.core==='3ds'&&h('div',{className:'row'},btn('Swap screens',()=>{DS.swap();close()}),btn('Move and resize',()=>{close();DS.editor()})),
    h('label',{},'Volume',vol),controlSelect(),h('label',{},'Button visibility',pad));
  dlg.addEventListener('close',()=>{if(!quitting&&cur){setPaused(false);focusGame();poke()}},{once:true});
}
function quit(viaBack){
  if(!cur) return; clearInterval(autosave); DS.stop(); letGo(); cur=null; emu=null; window.KB_BOOT=null;
  $('frame').contentWindow.location.replace('about:blank'); playEl.hidden=true; document.body.classList.remove('playing'); lock?.release?.(); lock=null;
  if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  if(!viaBack&&history.state?.play) history.back();
  render(); if(token()) sync(true);
}
$('waitback').onclick=()=>quit(); $('pause').onclick=pauseMenu;
addEventListener('popstate',async()=>{if(cur){if(dlg.open)dlg.close();await save(true);quit(true)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(emu&&!dlg.open)save(true)}else if(emu)keepAwake()});

/* ---- touch pad: EmulatorJS input numbers ---- */
const MAPS={n:{a:0,b:1,z:12,cu:23,cd:22,cl:21,cr:20},x:{a:8,b:0,x:9,y:1,z:2,l2:12,r2:13,cu:23,cd:22,cl:21,cr:20}}, held={};
let map=MAPS.n, analog=true; const FULL=0x7fff, dirs=[0,0,0,0], arms=[...document.querySelectorAll('#dpad b')];
const sim=(i,v)=>{if(emu&&i!==undefined)try{emu.gameManager.simulateInput(0,i,v)}catch(e){}};
function dressPad(core){
  const p=SYS[core].pad, n=p==='n'; analog=n||p==='3'; map={start:3,l:10,r:11,...(n?MAPS.n:MAPS.x)};
  const ps=p==='p'; playEl.classList.toggle('pad3',p==='3'||ps); playEl.classList.toggle('ps',ps);
  const names=ps?{a:'○',b:'✕',x:'△',y:'□',l:'L1',r:'R1',l2:'L2',r2:'R2'}:{a:'A',b:'B',x:'X',y:'Y',l:'L',r:'R',l2:'ZL',r2:'ZR'}, say={'○':'Circle','✕':'Cross','△':'Triangle','□':'Square'};
  for(const k in names){$('p-'+k).textContent=names[k];$('p-'+k).setAttribute('aria-label',say[names[k]]||names[k])} playEl.classList.toggle('dual',core==='3ds'||core==='nds');
  playEl.classList.remove('pad2','padn','pad0'); if(n) playEl.classList.add('padn'); else if(p!=='3'&&!ps){playEl.classList.add('pad2');if(p==='0'&&core!=='gba')playEl.classList.add('pad0')}
  $('p-x').hidden=$('p-y').hidden=core==='gba'; $('p-z').textContent=n?'Z':'Select';
}
const hasPadGamepad=()=>[...(navigator.getGamepads?.()||[])].some(Boolean);
const padHidden=()=>prefs.control==='touch'||prefs.pad==='off'||hasPadGamepad()||(prefs.pad==='auto'&&!matchMedia('(any-pointer:coarse)').matches);
function applyPad(){playEl.classList.toggle('nopad',padHidden());playEl.classList.toggle('always',prefs.pad==='always')}
addEventListener('gamepadconnected',applyPad); addEventListener('gamepaddisconnected',applyPad);
let idle; function poke(){playEl.classList.remove('idle');clearTimeout(idle);idle=setTimeout(()=>{if(!Object.values(held).some(Boolean))playEl.classList.add('idle')},2500)}
/* wake the faint controls on any touch or mouse move, also over the game itself */
function wake(){try{const w=$('frame').contentWindow;['pointerdown','pointermove'].forEach(n=>w.addEventListener(n,poke,{passive:true}))}catch(e){}}
playEl.addEventListener('pointerdown',poke); playEl.addEventListener('pointermove',poke);
function key(n,on){
  if(!!held[n]===on) return; held[n]=on; $('p-'+n).classList.toggle('dn',on);
  sim(map[n],on?(map[n]>15?FULL:1):0); if(on) navigator.vibrate?.(8);
}
for(const n of ['a','b','x','y','l','r','l2','r2','z','start','cu','cd','cl','cr']){
  const e=$('p-'+n); e.addEventListener('pointerdown',v=>{v.preventDefault();e.setPointerCapture(v.pointerId);key(n,true)});
  for(const t of ['pointerup','pointercancel','lostpointercapture']) e.addEventListener(t,()=>key(n,false));
}
function setDirs(n){n.forEach((v,i)=>{if(v!==dirs[i]){dirs[i]=v;arms[i].classList.toggle('dn',!!v);sim(4+i,v)}})}
const toDirs=(x,y)=>{const d=Math.hypot(x,y),k=.38*d;return d<.18?[0,0,0,0]:[+(y<-k),+(y>k),+(x<-k),+(x>k)]};
function setStick(x,y){
  $('nub').style.transform=`translate(${x*38}%,${y*38}%)`; if(!analog) return setDirs(toDirs(x,y));
  const f=v=>Math.round(Math.max(0,v)*FULL); sim(16,f(x));sim(17,f(-x));sim(18,f(y));sim(19,f(-y));
}
function track(el,move,end){
  let id=null; const at=v=>{const b=el.getBoundingClientRect();return [(v.clientX-b.left)/b.width*2-1,(v.clientY-b.top)/b.height*2-1]};
  el.addEventListener('pointerdown',v=>{v.preventDefault();id=v.pointerId;el.setPointerCapture(id);held[el.id]=true;move(...at(v))});
  el.addEventListener('pointermove',v=>{if(v.pointerId===id)move(...at(v))});
  for(const t of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(t,v=>{if(v.pointerId===id){id=null;held[el.id]=false;end()}});
}
track($('stick'),(x,y)=>{const d=Math.max(.8,Math.hypot(x,y));setStick(x/d,y/d)},()=>setStick(0,0));
track($('dpad'),(x,y)=>setDirs(toDirs(x,y)),()=>setDirs([0,0,0,0]));
function letGo(){for(const n in map)key(n,false);setDirs([0,0,0,0]);setStick(0,0)}
playEl.addEventListener('contextmenu',e=>e.preventDefault());

/* ================= Google sign-in and sync =================
   Files go to the app's private folder in the player's own Drive (scope drive.appdata). */
const clientId=()=>window.KB_CONFIG?.googleClientId||prefs.clientId;
const token=()=>{const t=JSON.parse(sessionStorage.getItem('kb-token')||'null');return t&&t.until>Date.now()?t.value:null};
const home=()=>location.origin+location.pathname.replace(/index\.html$/,'');
function signIn(){
  const state=[...crypto.getRandomValues(new Uint8Array(16))].map(v=>v.toString(16)).join(''); sessionStorage.setItem('kb-state',state);
  location.href='https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:clientId(),redirect_uri:home(),response_type:'token',scope:'openid email profile https://www.googleapis.com/auth/drive.appdata',state});
}
function catchToken(){
  const p=new URLSearchParams(location.hash.slice(1)); if(!p.has('state')) return false;
  const ok=p.get('state')===sessionStorage.getItem('kb-state'); sessionStorage.removeItem('kb-state'); history.replaceState(null,'',location.pathname);
  if(!ok||!p.get('access_token')){toast('Google sign-in did not finish');return false}
  sessionStorage.setItem('kb-token',JSON.stringify({value:p.get('access_token'),until:Date.now()+(+p.get('expires_in')-60)*1000})); return true;
}
async function api(url,o={}){
  const r=await fetch(url,{...o,headers:{Authorization:'Bearer '+token(),...o.headers}});
  if(r.status===401){sessionStorage.removeItem('kb-token');label()} if(!r.ok) throw Error('Google '+r.status); return r;
}
/* ---- sign-up page ---- */
function gate(on){$('gate').hidden=!on;$('lib').inert=on;if(on){$('gatehead').textContent=me?'Welcome back to Romik':'Sign up to Romik';$('gatego').focus({preventScroll:true})}}
$('gatego').onclick=()=>clientId()?signIn():(gate(false),account());
$('gateskip').onclick=()=>{localStorage.setItem('kb-guest','1');gate(false)};
let me=JSON.parse(localStorage.getItem('kb-me')||'null');
function label(){$('account').textContent=token()?(me?.name||'Signed in'):me?'Sign in again':'Sign in'}
function account(){
  if(!clientId()){
    const i=h('input',{type:'text',placeholder:'…apps.googleusercontent.com'});
    return show(h('h2',{textContent:'Turn on Google sign-in'}),h('p',{textContent:'Google needs to know this site first. You do this once, for free:'}),
      h('ol',{},h('li',{},'Open ',h('a',{href:'https://console.cloud.google.com/apis/credentials',target:'_blank',rel:'noopener',textContent:'Google Cloud credentials'}),' and make a project.'),h('li',{textContent:'Turn on the Google Drive API for it.'}),h('li',{textContent:'Create an OAuth client ID of type Web application.'}),h('li',{},'Under Authorized redirect URIs add ',h('code',{textContent:home()})),h('li',{textContent:'Paste the client ID here.'})),
      h('label',{},'Client ID',i),h('div',{className:'row'},btn('Not now',()=>dlg.close()),btn('Save',()=>{const v=i.value.trim();if(!/\.apps\.googleusercontent\.com$/.test(v))return toast('That does not look like a client ID');prefs.clientId=v;savePrefs();account()},'go')),
      h('p',{className:'note',textContent:'Without it, everything still saves on this device.'}));
  }
  if(!token()) return gate(true);
  const c=h('input',{type:'checkbox',checked:prefs.syncRoms}); c.onchange=()=>{prefs.syncRoms=c.checked;savePrefs()};
  show(h('h2',{textContent:me?.name||'Signed in'}),h('p',{textContent:me?.email||''}),h('label',{},'Sync my game files too',c),
    h('div',{className:'row'},btn('Sync now',()=>{dlg.close();sync()},'go wide'),btn('Sign out',()=>{const t=token();sessionStorage.removeItem('kb-token');localStorage.removeItem('kb-me');me=null;if(t)fetch('https://oauth2.googleapis.com/revoke?token='+encodeURIComponent(t),{method:'POST',mode:'no-cors'}).catch(()=>{});label();dlg.close();toast('Signed out. Your games stay on this device.')},'alt wide')));
}
$('account').onclick=account;
const DRIVE='https://www.googleapis.com/drive/v3/files', UP='https://www.googleapis.com/upload/drive/v3/files';
async function upload(old,name,t,blob){
  const meta={name,appProperties:{t:String(t)}}; if(!old) meta.parents=['appDataFolder'];
  const r=await api(UP+(old?'/'+old.id:'')+'?uploadType=resumable',{method:old?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(meta)});
  const x=await fetch(r.headers.get('Location'),{method:'PUT',body:blob}); if(!x.ok) throw Error('upload '+x.status);
}
const b64=b=>new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.readAsDataURL(b)});
let syncing=false;
async function sync(quiet){
  if(syncing||!token()) return; syncing=true; $('account').textContent='Syncing';
  try{
    const remote=new Map(); let page='';
    do{const j=await (await api(DRIVE+'?'+new URLSearchParams({spaces:'appDataFolder',pageSize:1000,fields:'nextPageToken,files(id,name,appProperties)',...(page&&{pageToken:page})}))).json();
      for(const f of j.files) remote.set(f.name,{id:f.id,t:+f.appProperties?.t||0}); page=j.nextPageToken}while(page);
    const down=async f=>(await api(DRIVE+'/'+f.id+'?alt=media')).blob();
    /* newest wins, one game at a time */
    for(const [name,f] of remote) if(name.startsWith('meta:')){
      const id=name.slice(5), mine=games.get(id); if((mine?.t||0)>=f.t) continue;
      const m=JSON.parse(await (await down(f)).text()), g={...(catalog.find(c=>c.id===id)||{}),...m,id,t:f.t}; if(id.startsWith('pack:'))g.pack=true;
      if(m.img) g.img=await (await fetch(m.img)).blob(); else delete g.img;
      if(g.gone){await del('roms',id);await del('prog',id)} await saveGame(g,false);
    }
    for(const g of [...games.values()]){
      if(!g.t) continue;
      const p=await get('prog',g.id), rp=remote.get('prog:'+g.id), rr=remote.get('rom:'+g.id), rm=remote.get('meta:'+g.id);
      if(g.gone){for(const x of [rp,rr])if(x)await api(DRIVE+'/'+x.id,{method:'DELETE'})}
      else{
        if(rp&&rp.t>(p?.t||0)){const z=await JSZip.loadAsync(await down(rp));await put('prog',g.id,{t:rp.t,state:await z.file('state').async('uint8array'),sav:z.file('sav')?await z.file('sav').async('uint8array'):null});g.hasProg=true;await saveGame(g,false)}
        else if(p&&p.t>(rp?.t||0)){const z=new JSZip();z.file('state',p.state);if(p.sav)z.file('sav',p.sav);await upload(rp,'prog:'+g.id,p.t,await z.generateAsync({type:'blob',compression:'DEFLATE'}))}
        if(!g.pack&&prefs.syncRoms){const r=await get('roms',g.id);if(r&&!rr&&r.size<536870912)await upload(null,'rom:'+g.id,g.t,r);else if(!r&&rr)await put('roms',g.id,await down(rr))}
      }
      if(g.t>(rm?.t||0)) await upload(rm,'meta:'+g.id,g.t,new Blob([JSON.stringify({...plain(g),img:g.img?await b64(g.img):null})]));
    }
    if(!quiet) toast('Library synced');
  }catch(e){toast(token()?'Sync stopped early. It will carry on next time.':'Your Google session ended. Sign in again to sync.')}
  finally{syncing=false;label();if(!cur)render()}
}

/* ================= threads, offline, start ================= */
async function threads(){
  if(!('serviceWorker' in navigator)) return toast('This browser cannot do that');
  await navigator.serviceWorker.register(prefs.threads||prefs.iso?'sw.js?coi=1':'sw.js'); toast('Reloading'); setTimeout(()=>location.reload(),900);
}
(async()=>{
  const back=catchToken(); label();
  try{await loadLibrary()}catch(e){toast('This browser is blocking storage, so games cannot be kept.',6000)}
  render(); if(!back&&!token()&&!me&&!localStorage.getItem('kb-guest')) gate(true);
  if('serviceWorker' in navigator&&location.protocol.startsWith('http')) navigator.serviceWorker.register(prefs.threads||prefs.iso?'sw.js?coi=1':'sw.js').catch(()=>{});
  if(back){try{me=await (await api('https://www.googleapis.com/oauth2/v3/userinfo')).json();me={name:me.name,email:me.email};localStorage.setItem('kb-me',JSON.stringify(me))}catch(e){}label();toast('Signed in')}
  if(token()) sync(!back);
  /* back from the 3DS reload: one tap is needed again to go full screen */
  const next=JSON.parse(sessionStorage.getItem('kb-next')||'null'); sessionStorage.removeItem('kb-next');
  const g=next&&games.get(next[0]);
  if(g&&window.crossOriginIsolated){sessionStorage.removeItem('kb-iso-tried');show(art(g),h('h2',{textContent:'3DS mode is on'}),h('p',{textContent:'Ready to start '+g.title+'.'}),h('div',{className:'row'},btn('Play',()=>{dlg.close();play(g,next[1])},'go wide')))}
  else if(g) ready3ds(g,next[1]);
})();
