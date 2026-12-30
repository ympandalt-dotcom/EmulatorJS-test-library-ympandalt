'use strict';
/* Reads Switch packages (.nsp, .xci, .nro) in small slices, so even huge files open quickly.
   It lists the contents and pulls out any title and pictures stored unencrypted.
   It never decrypts anything and never asks for console keys. */
const SwitchFile=(()=>{
  const view=async(f,o,n)=>new DataView(await f.slice(o,o+n).arrayBuffer());
  const text=(v,o,n)=>{let s='';for(let i=0;i<n&&o+i<v.byteLength;i++)s+=String.fromCharCode(v.getUint8(o+i));return s};
  const u64=(v,o)=>Number(v.getBigUint64(o,true));
  /* PFS0 (.nsp) and HFS0 (.xci) are both simple file tables */
  async function table(f,at){
    const head=await view(f,at,16); if(head.byteLength<16) return null;
    const m=text(head,0,4), row=m==='PFS0'?24:m==='HFS0'?64:0; if(!row) return null;
    const n=head.getUint32(4,true), names=head.getUint32(8,true); if(n>20000||names>4e6) return null;
    const v=await view(f,at+16,n*row+names), data=at+16+n*row+names, out=[];
    if(v.byteLength<n*row+names) return null;
    for(let i=0;i<n;i++){
      const p=n*row+v.getUint32(i*row+16,true); let e=p; while(e<v.byteLength&&v.getUint8(e))e++;
      out.push({name:new TextDecoder().decode(new Uint8Array(v.buffer,p,e-p)),at:data+u64(v,i*row),size:u64(v,i*row+8)});
    }
    return out;
  }
  async function read(f){
    const r={kind:'',title:'',by:'',files:[],pics:[],locked:null}, head=await view(f,0,0x140);
    if(head.byteLength<0x20) return r;
    if(text(head,0,4)==='PFS0'){ r.kind='NSP'; r.files=await table(f,0)||[] }
    else if(text(head,16,4)==='NRO0'){
      r.kind='NRO'; r.locked=false; const at=head.getUint32(0x18,true), a=await view(f,at,0x38);
      if(a.byteLength>=0x28&&text(a,0,4)==='ASET'){
        const io=u64(a,8),is=u64(a,16),no=u64(a,24),ns=u64(a,32);
        if(is) r.files.push({name:'icon.jpg',at:at+io,size:is});
        if(ns>=0x300){const b=new Uint8Array(await f.slice(at+no,at+no+0x300).arrayBuffer()),z=s=>new TextDecoder().decode(s).split('\0')[0].trim();r.title=z(b.subarray(0,0x200));r.by=z(b.subarray(0x200,0x300))}
      }
    } else for(const base of [0,0x1000]){
      const h=await view(f,base+0x100,0x40); if(h.byteLength<0x40||text(h,0,4)!=='HEAD') continue;
      r.kind='XCI'; const root=await table(f,base+u64(h,0x30))||[];
      for(const p of root) for(const x of await table(f,p.at)||[]) r.files.push({...x,part:p.name});
      break;
    }
    for(const x of r.files){
      if(x.at+x.size>f.size) {r.cut=true;continue}
      const pic=/\.(jpe?g|png)$/i.exec(x.name);
      if(pic&&x.size<2e7&&r.pics.length<40) r.pics.push(new Blob([await f.slice(x.at,x.at+x.size).arrayBuffer()],{type:/png/i.test(pic[1])?'image/png':'image/jpeg'}));
      if(/\.xml$/i.test(x.name)&&x.size<1e6&&!r.title){
        const d=new DOMParser().parseFromString(await f.slice(x.at,x.at+x.size).text(),'text/xml');
        r.title=d.querySelector('Title > Name')?.textContent.trim()||''; r.by=d.querySelector('Title > Publisher')?.textContent.trim()||'';
      }
      if(/\.nc[az]$/i.test(x.name)&&r.locked!==true) r.locked=!/^NCA\d/.test(text(await view(f,x.at+0x200,4),0,4));
    }
    return r;
  }
  return {read};
})();
