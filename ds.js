'use strict';
/* 3DS screen layout and "touch anywhere" controls. Uses the helpers from app.js. */
const DS=(()=>{
  const portrait=()=>innerHeight>innerWidth;
  const START={
    p:{top:{x:.05,y:.07,w:.9,h:.27},bot:{x:.2,y:.345,w:.6,h:.19}},
    l:{top:{x:.22,y:.01,w:.56,h:.62},bot:{x:.32,y:.65,w:.36,h:.34}}
  };
  const conf=()=>{prefs.ds||={custom:false};return prefs.ds};
  const boxes=()=>{const k=portrait()?'p':'l';conf()[k]||=structuredClone(START[k]);return conf()[k]};
  /* ---- ready-made layouts ---- */
  const PRESETS={def:'Default',side:'Side by side',top:'Big top',bot:'Big bottom',only:'Top only',mine:'My own'};
  function layout(kind,k){
    const s=[innerWidth,innerHeight].sort((a,b)=>a-b), W=k==='p'?s[0]:s[1], H=k==='p'?s[1]:s[0];
    const area=k==='p'?{x:0,y:.075,w:1,h:.455}:{x:0,y:0,w:1,h:1};   /* portrait leaves room for buttons */
    const fit=(x,y,w,h,a)=>{const cw=w*area.w*W,ch=h*area.h*H,bw=Math.min(cw,ch*a),bh=bw/a;return {x:area.x+x*area.w+(cw-bw)/2/W,y:area.y+y*area.h+(ch-bh)/2/H,w:bw/W,h:bh/H}};
    const T=5/3,B=4/3;
    if(kind==='only') return {top:fit(0,0,1,1,T),bot:fit(.3,.7,.4,.3,B)};
    if(kind==='side') return {top:fit(0,0,.55,1,T),bot:fit(.55,0,.45,1,B)};
    if(k==='p') return kind==='top'?{top:fit(0,0,1,.66,T),bot:fit(0,.67,1,.33,B)}:{top:fit(0,0,1,.33,T),bot:fit(0,.34,1,.66,B)};
    return kind==='top'?{top:fit(0,0,.72,1,T),bot:fit(.72,0,.28,1,B)}:{top:fit(0,0,.34,1,T),bot:fit(.34,0,.66,1,B)};
  }
  function choose(kind){
    const C=conf(); C.kind=kind; C.custom=kind!=='def'; C.hide=kind==='only';
    if(kind==='mine'){C.kind='mine'} else if(kind!=='def'){C.p=layout(kind,'p');C.l=layout(kind,'l')}
    savePrefs(); if(running&&C.custom&&!canMirror) toast('This layout starts the next time you open the game.',4000);
  }
  function presetSelect(){
    if(cur&&cur.core!=='3ds') return null;
    const s=h('select',{},Object.entries(PRESETS).map(([v,n])=>h('option',{value:v,textContent:n})));
    s.value=conf().custom?conf().kind||'mine':'def'; s.onchange=()=>choose(s.value); return h('label',{},'Screens',s);
  }
  function swap(){
    const C=conf(); if(!C.custom) choose('bot'); else {
      boxes(); for(const k of ['p','l']) if(C[k]) C[k]={top:C[k].bot,bot:C[k].top}; C.kind='mine'; C.hide=false; savePrefs();
      if(running&&!canMirror) toast('Screens swap the next time you open the game.',4000);
    }
  }
  let raf=0, running=false, canMirror=false, seen=false, since=0;
  const src=()=>{try{return $('frame').contentDocument.querySelector('#game canvas')}catch(e){return null}};
  const custom=()=>running&&cur?.core==='3ds'&&conf().custom&&canMirror;
  /* Where the 400x480 picture (two screens stacked) sits inside the emulator canvas */
  function picture(w,h){const a=400/480;return w/h>a?{x:(w-h*a)/2,y:0,w:h*a,h}:{x:0,y:(h-w/a)/2,w,h:w/a}}
  const part=(p,n)=>n==='top'?{x:p.x,y:p.y,w:p.w,h:p.h/2}:{x:p.x+p.w*.1,y:p.y+p.h/2,w:p.w*.8,h:p.h/2};
  function place(el,b){Object.assign(el.style,{left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'})}
  function draw(){
    raf=requestAnimationFrame(draw);
    const c=src(), on=custom(); playEl.classList.toggle('split',on); $('mir-top').hidden=!on; $('mir-bot').hidden=!on||!!conf().hide;
    if(!on||!c||!c.width) return;
    const p=picture(c.width,c.height), B=boxes();
    for(const n of ['top','bot']){
      const m=$('mir-'+n), s=part(p,n); place(m,B[n]); const W=n==='top'?400:320;
      if(m.width!==W){m.width=W;m.height=240}
      const g=m.getContext('2d'); g.drawImage(c,s.x,s.y,s.w,s.h,0,0,W,240);
    }
    /* if this browser only ever hands back black, go back to the normal picture */
    if(!seen){
      const d=$('mir-top').getContext('2d').getImageData(0,0,400,240).data;
      for(let i=0;i<d.length;i+=1604) if(d[i]|d[i+1]|d[i+2]){seen=true;break}
      if(!seen&&performance.now()-since>15000){canMirror=false;toast('Custom screens don’t work in this browser. Showing the default.',5000)}
    }
  }
  /* ---- the 3DS touchscreen ---- */
  function bottomRect(){
    if(custom()&&conf().hide) return null;
    if(custom()) return $('mir-bot').getBoundingClientRect();
    const c=src(); if(!c) return null;
    const f=$('frame').getBoundingClientRect(), r=c.getBoundingClientRect(), b=part(picture(r.width,r.height),'bot');
    return {left:f.left+r.left+b.x,top:f.top+r.top+b.y,width:b.w,height:b.h};
  }
  const inside=(r,x,y)=>r&&x>=r.left&&y>=r.top&&x<=r.left+r.width&&y<=r.top+r.height;
  function stylus(type,x,y){
    const c=src(), from=bottomRect(); if(!c||!from) return;
    const u=Math.min(1,Math.max(0,(x-from.left)/from.width)), v=Math.min(1,Math.max(0,(y-from.top)/from.height));
    const r=c.getBoundingClientRect(), to=part(picture(r.width,r.height),'bot'), W=$('frame').contentWindow;
    const o={bubbles:true,cancelable:true,view:W,button:0,buttons:type==='mouseup'?0:1,clientX:r.left+to.x+u*to.w,clientY:r.top+to.y+v*to.h};
    if(type==='mousedown') c.dispatchEvent(new W.MouseEvent('mousemove',o));
    c.dispatchEvent(new W.MouseEvent(type,o));
  }
  let penId=null;
  function pen(el){
    el.addEventListener('pointerdown',e=>{if(penId!==null)return;e.preventDefault();penId=e.pointerId;el.setPointerCapture(penId);stylus('mousedown',e.clientX,e.clientY)});
    el.addEventListener('pointermove',e=>{if(e.pointerId===penId)stylus('mousemove',e.clientX,e.clientY)});
    for(const t of ['pointerup','pointercancel','lostpointercapture']) el.addEventListener(t,e=>{if(e.pointerId===penId){penId=null;stylus('mouseup',e.clientX,e.clientY)}});
  }
  pen($('mir-bot'));

  /* ---- touch controls: where you touch decides what is pressed ---- */
  const fingers=new Map();
  function zone(x,y){
    const u=x/innerWidth, v=y/innerHeight, n64=cur.core==='n64';
    if(v<.18) return ['3ds','psx'].includes(cur.core)?['l','l2','r2','r'][Math.min(3,Math.floor(u*4))]:u<.5?'l':'r';
    if(v>.86&&u>.3&&u<.7) return u<.5?'z':'start';
    if(u<.5) return 'move';
    if(v<.52) return u<.75?(n64?'cl':'y'):(n64?'cu':'x');
    return u<.75?'b':'a';
  }
  function move(f,x,y){
    const dx=(x-f.x)/55, dy=(y-f.y)/55, d=Math.max(1,Math.hypot(dx,dy));
    if(analog) setStick(dx/d,dy/d); else setDirs(toDirs(dx/d,dy/d));
  }
  const z=$('zones');
  z.addEventListener('pointerdown',e=>{
    e.preventDefault(); z.setPointerCapture(e.pointerId); poke();
    const x=e.clientX,y=e.clientY;
    const what=cur?.core==='3ds'&&inside(bottomRect(),x,y)?'pen':zone(x,y);
    if(what==='move'&&[...fingers.values()].some(f=>f.what==='move')) return;
    fingers.set(e.pointerId,{what,x,y}); held['touch'+e.pointerId]=true;
    if(what==='pen') stylus('mousedown',x,y); else if(what!=='move') key(what,true);
  });
  z.addEventListener('pointermove',e=>{const f=fingers.get(e.pointerId);if(!f)return;if(f.what==='move')move(f,e.clientX,e.clientY);else if(f.what==='pen')stylus('mousemove',e.clientX,e.clientY)});
  function lift(e){
    const f=fingers.get(e.pointerId); if(!f) return; fingers.delete(e.pointerId); delete held['touch'+e.pointerId];
    if(f.what==='pen') stylus('mouseup',e.clientX,e.clientY);
    else if(f.what==='move'){setStick(0,0);setDirs([0,0,0,0])}
    else if(![...fingers.values()].some(o=>o.what===f.what)) key(f.what,false);
  }
  for(const t of ['pointerup','pointercancel','lostpointercapture']) z.addEventListener(t,lift);
  let guideTimer;
  function controls(showGuide){
    const on=running&&prefs.control==='touch'; z.hidden=!on; applyPad();
    fingers.clear(); if(!on) return;
    const n64=cur.core==='n64';
    for(const n of ['a','b','x','y']) $('guide-'+n).textContent=$('p-'+n).textContent;
    const two=['3ds','psx'].includes(cur.core), t=n=>$('p-'+n).textContent;
    $('guide-l').textContent=two?t('l')+'   |   '+t('l2'):'L'; $('guide-r').textContent=two?t('r2')+'   |   '+t('r'):'R';
    if(n64){$('guide-y').textContent='C ◀';$('guide-x').textContent='C ▲'} $('guide-z').textContent=n64?'Z':'Select';
    if(showGuide!==false){z.classList.add('guide');clearTimeout(guideTimer);guideTimer=setTimeout(()=>z.classList.remove('guide'),4000)}
  }

  /* ---- layout editor ---- */
  function editor(){
    const C=conf(), ed=$('edit'); C.custom=true; C.kind='mine'; C.hide=false; savePrefs();
    if(running&&!canMirror) toast('Save and quit, then start the game again to see your layout.',5000);
    let pickName='top';
    const B=boxes(), els={}, sliders={};
    const clamp=b=>{b.w=Math.min(1,Math.max(.15,b.w));b.h=Math.min(1,Math.max(.1,b.h));b.x=Math.min(1-b.w,Math.max(0,b.x));b.y=Math.min(1-b.h,Math.max(0,b.y))};
    const sync=()=>{for(const n in els){clamp(B[n]);place(els[n],B[n]);els[n].classList.toggle('on',n===pickName)}
      for(const k in sliders) sliders[k].value=Math.round(B[pickName][k]*100); name.textContent=pickName==='top'?'Top screen':'Bottom screen'};
    for(const n of ['top','bot']){
      const grip=h('i',{className:'grip'}), el=els[n]=h('div',{className:'scrbox'},h('span',{textContent:n==='top'?'Top':'Bottom'}),grip);
      let d=null;
      el.onpointerdown=e=>{e.preventDefault();pickName=n;el.setPointerCapture(e.pointerId);d={x:e.clientX,y:e.clientY,b:{...B[n]},size:e.target===grip};sync()};
      el.onpointermove=e=>{if(!d)return;const dx=(e.clientX-d.x)/ed.clientWidth,dy=(e.clientY-d.y)/ed.clientHeight;
        if(d.size){B[n].w=Math.min(d.b.w+dx,1-d.b.x);B[n].h=Math.min(d.b.h+dy,1-d.b.y)}else{B[n].x=d.b.x+dx;B[n].y=d.b.y+dy}sync()};
      el.onpointerup=el.onpointercancel=()=>{d=null;savePrefs()};
    }
    const name=h('b');
    const row=(k,t)=>{const i=sliders[k]=h('input',{type:'range',min:0,max:100,step:1});i.oninput=()=>{B[pickName][k]=i.value/100;sync();savePrefs()};return h('label',{},t,i)};
    const done=()=>{ed.hidden=true;savePrefs();if(!cur){playEl.hidden=true;playEl.classList.remove('editing');document.body.classList.remove('playing')}};
    const panel=h('div',{className:'panel'},name,row('w','Width'),row('h','Height'),row('x','Left to right'),row('y','Top to bottom'),
      h('div',{className:'row'},h('button',{className:'alt',textContent:'Use default',onclick(){delete C.p;delete C.l;C.custom=false;done();toast('Default screens')}}),
        h('button',{className:'alt',textContent:'Move panel',onclick(){panel.classList.toggle('high')}}),h('button',{className:'go',textContent:'Done',onclick:done})));
    ed.replaceChildren(els.top,els.bot,panel); ed.hidden=false; sync();
  }
  return {
    start(){running=true;seen=false;since=performance.now();canMirror=!!window.KB_BOOT?.split;cancelAnimationFrame(raf);if(cur.core==='3ds')draw();controls()},
    stop(){running=false;cancelAnimationFrame(raf);playEl.classList.remove('split');$('mir-top').hidden=$('mir-bot').hidden=$('zones').hidden=$('edit').hidden=true;fingers.clear()},
    editor,controls,presetSelect,swap
  };
})();
