'use strict';
/* PlayStation discs: tells PS1 from PS2, joins .cue + .bin sets, and hands PS2 games to a PS2 emulator. */
const Disc=(()=>{
  const bytes=async(f,o,n)=>new Uint8Array(await f.slice(o,o+n).arrayBuffer());
  const str=b=>String.fromCharCode(...b);
  const REGION={U:'USA',E:'Europe',P:'Japan',K:'Korea',C:'China',A:'Asia'};
  /* Reads the disc's own file list. Works for .iso (2048-byte sectors) and raw .bin/.img (2352). */
  async function inspect(f){
    for(const [size,skip] of [[2048,0],[2352,24],[2352,16]]){
      const sector=n=>bytes(f,n*size+skip,2048), pvd=await sector(16);
      if(pvd.length<2048||str(pvd.subarray(1,6))!=='CD001') continue;
      const r={core:null,serial:'',region:''}, v=new DataView(pvd.buffer), at=v.getUint32(158,true), len=Math.min(v.getUint32(166,true),65536);
      if(!str(pvd.subarray(8,40)).startsWith('PLAYSTATION')) return r;
      r.core='psx';
      for(let s=0;s<len/2048;s++){
        const d=await sector(at+s); let p=0;
        while(p<d.length&&d[p]){
          const name=str(d.subarray(p+33,p+33+d[p+32]));
          if(/^SYSTEM\.CNF/i.test(name)){
            const lba=new DataView(d.buffer).getUint32(p+2,true), cnf=str(await sector(lba));
            if(/BOOT2\s*=/i.test(cnf)) r.core='ps2';
            const m=cnf.match(/([A-Z]{4})[_-](\d{3})\.?(\d{2})/); if(m){r.serial=m[1]+'-'+m[2]+m[3];r.region=REGION[m[1][2]]||''}
            return r;
          }
          p+=d[p];
        }
      }
      return r;
    }
    return null;
  }

  /* An uncompressed zip made of slices, so a whole disc is never copied into memory */
  const T=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n>>>0});
  async function crc(b){let c=~0;const rd=b.stream().getReader();for(;;){const {done,value}=await rd.read();if(done)return ~c>>>0;for(let i=0;i<value.length;i++)c=T[(c^value[i])&255]^c>>>8}}
  async function zip(list){
    const out=[],dir=[];let at=0,dirSize=0;
    for(const [name,b] of list){
      const n=new TextEncoder().encode(name), common=new DataView(new ArrayBuffer(26)), sum=await crc(b);
      common.setUint16(0,20,true);common.setUint16(2,0x800,true);common.setUint16(8,33,true);common.setUint32(10,sum,true);common.setUint32(14,b.size,true);common.setUint32(18,b.size,true);common.setUint16(22,n.length,true);
      out.push(new Uint8Array([80,75,3,4]),common.buffer,n,b);
      const tail=new DataView(new ArrayBuffer(14));tail.setUint32(10,at,true);
      dir.push(new Uint8Array([80,75,1,2,20,0]),common.buffer,tail.buffer,n); dirSize+=46+n.length; at+=30+n.length+b.size;
    }
    const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,list.length,true);e.setUint16(10,list.length,true);e.setUint32(12,dirSize,true);e.setUint32(16,at,true);
    return new Blob([...out,...dir,e.buffer],{type:'application/zip'});
  }

  /* [blob,name] pairs in; each .cue is joined with its tracks into one game */
  async function join(items){
    const leaf=n=>n.split(/[\\/]/).pop(), used=new Set(), sets=[], missing=[];
    for(const it of items) if(/\.cue$/i.test(it[1])){
      let cue=await it[0].text(); const tracks=[]; let lost=false; used.add(it);
      cue=cue.replace(/^(\s*FILE\s+)(?:"([^"]+)"|(\S+))/gim,(all,a,q,p)=>{
        const want=leaf(q||p), hit=items.find(x=>leaf(x[1]).toLowerCase()===want.toLowerCase()); if(!hit){lost=true;return all}
        if(!tracks.includes(hit))tracks.push(hit); used.add(hit); return a+'"'+leaf(hit[1])+'"'});
      const base=leaf(it[1]).replace(/\.cue$/i,'');
      if(lost||!tracks.length){missing.push(leaf(it[1]));continue}
      const info=await inspect(tracks[0][0]);
      if(info?.core==='ps2'||tracks.length===1) sets.push({blob:tracks[0][0],name:base+'.bin',info});
      else sets.push({blob:await zip([['disc.m3u',new Blob([base+'.cue\n'])],[base+'.cue',new Blob([cue])],...tracks.map(t=>[leaf(t[1]),t[0]])]),name:base+'.zip',info});
    }
    return {sets,missing,rest:items.filter(x=>!used.has(x))};
  }

  function openPs2(g){
    const d=g.disc||{}, link=(t,u,c)=>h('a',{className:c+' wide link',href:u,target:'_blank',rel:'noopener',textContent:t});
    show(art(g),h('h2',{textContent:g.title}),
      h('p',{textContent:['PlayStation 2',d.region,d.serial,d.size&&gb(d.size)].filter(Boolean).join(', ')}),
      h('p',{className:'note',textContent:MOBILE()?'PS2 games won’t run on this device. On a computer, open this in Chrome or Edge.':'PS2 runs in a separate emulator that opens in a new tab. Pick your game file there. Its saves stay in that tab’s own site.'}),
      h('div',{className:'row'},link('Open TabStationToo','https://tabstationtoo.github.io/TabStationToo/','go'),link('Open Play!','https://playjs.purei.org/','alt'),btn('Options',()=>details(g)),btn('Close',()=>dlg.close())),
      h('p',{className:'note',textContent:'TabStationToo is faster but needs the BIOS from a PS2 you own. Play! needs no BIOS and runs fewer games. Both are experimental and made by other people.'}));
  }
  return {inspect,join,openPs2};
})();
