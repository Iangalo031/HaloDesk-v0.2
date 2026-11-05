/* Legacy standalone preview only. The Next.js homepage starts marketing-motion.ts from its layout effect. */
/* HaloDesk v12 cinematic assembly: progressive enhancement, never blocks base page. */
(() => {
  'use strict';
  window.haloDeskMotionCleanup?.();
  const events=new AbortController();let observer=null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.getElementById('techGrid');
  const replay = document.getElementById('replayIntro');
  const body = document.body;
  const targets = [...document.querySelectorAll('[data-assemble]')];
  const scrollTargets = [...document.querySelectorAll('[data-scroll-assemble]')];
  let rafId=0, loopTime=0, isVisible=true, pointer={x: innerWidth*.72, y: innerHeight*.3, tx:innerWidth*.72,ty:innerHeight*.3};
  let dpi=1, ctx=null;
  const cleanups=new Set();
  window.haloDeskMotionCleanup=()=>{events.abort();cancelAnimationFrame(rafId);cleanups.forEach(clearTimeout);observer?.disconnect();document.querySelectorAll('.pixel-field').forEach(el=>el.remove());};

  // Every target is readable without JS; animation classes are added only after script starts.
  function pixelsFor(el, count){
    const field=document.createElement('span');
    field.className='pixel-field';field.setAttribute('aria-hidden','true');
    field.style.setProperty('--assemble-delay',el.style.getPropertyValue('--assemble-delay')||'0s');
    const r=el.getBoundingClientRect();
    const cols=Math.max(4,Math.floor(Math.sqrt(count*(Math.max(1,r.width)/Math.max(1,r.height)))));
    const rows=Math.max(3,Math.ceil(count/cols));
    let seed=313;for(const c of el.tagName+el.className)seed+=c.charCodeAt(0);
    const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<count;i++){
      const node=document.createElement('i'); node.className='pixel';
      const x=(i%cols+.2+rnd()*.6)/cols*100;
      const y=(Math.floor(i/cols)+.2+rnd()*.6)/rows*100;
      node.style.cssText=`--px:${x.toFixed(2)}%;--py:${y.toFixed(2)}%;--dx:${(rnd()-.5)*140|0}px;--dy:${(rnd()-.5)*100|0}px;--pd:${(rnd()*.16).toFixed(2)}s`;
      field.append(node);
    }
    el.append(field);
    const duration=Number.parseFloat(el.style.getPropertyValue('--assemble-delay')||'0')*1000+1350;
    const timeout=setTimeout(()=>{field.remove();el.classList.remove('assembling');cleanups.delete(timeout)},duration);
    cleanups.add(timeout);
  }
  function assemble(el, delay=0, count=24){
    if(!el || reduce)return;
    el.querySelector(':scope > .pixel-field')?.remove();
    el.classList.remove('assembling');
    el.style.setProperty('--assemble-delay',delay.toFixed(2)+'s');
    // Restart CSS animation reliably when the user replays.
    void el.offsetWidth;
    el.classList.add('assembling');
    pixelsFor(el,count);
  }
  function runIntro(){
    if(reduce)return;
    cleanups.forEach(id=>clearTimeout(id));cleanups.clear();
    document.querySelectorAll('.pixel-field').forEach(x=>x.remove());
    document.querySelectorAll('.assembling').forEach(x=>x.classList.remove('assembling'));
    body.classList.remove('grid-playing');void body.offsetHeight;body.classList.add('grid-playing');
    const counts=[14,13,35,18,42,15,58,20];
    targets.forEach((el,i)=>{
      const delay=Number.parseFloat(el.getAttribute('data-assemble-delay')||'0');
      assemble(el,delay,counts[i]||25);
    });
    const id=setTimeout(()=>{body.classList.remove('grid-playing');cleanups.delete(id);},1900);
    cleanups.add(id);
  }
  replay?.addEventListener('click',()=>{window.scrollTo({top:0,behavior:'smooth'});runIntro();},{signal:events.signal});

  // Only below-the-fold elements animate on their first actual reveal.
  if(!reduce && 'IntersectionObserver' in window){
    observer=new IntersectionObserver((entries)=>{
      for(const entry of entries){
        if(entry.isIntersecting){
          observer.unobserve(entry.target);
          assemble(entry.target,.02,entry.target.classList.contains('plan-card')?20:34);
        }
      }
    },{rootMargin:'0px 0px -10% 0px',threshold:.13});
    scrollTargets.forEach(el=>observer.observe(el));
  }

  if(canvas && (ctx=canvas.getContext('2d'))){
    const size=()=>{
      dpi=Math.min(devicePixelRatio||1,1.7);
      canvas.width=Math.round(innerWidth*dpi);canvas.height=Math.round(innerHeight*dpi);
      canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';
      ctx.setTransform(dpi,0,0,dpi,0,0);
    };
    size();addEventListener('resize',size,{passive:true,signal:events.signal});
    function paint(){
      if(!isVisible)return;
      const w=innerWidth,h=innerHeight,gap=w<700?36:46;
      const mx=pointer.x+=(pointer.tx-pointer.x)*.07;
      const my=pointer.y+=(pointer.ty-pointer.y)*.07;
      ctx.clearRect(0,0,w,h);
      const off=(loopTime*.27)%gap;
      ctx.lineWidth=.65;
      for(let x=-gap+off;x<w+gap;x+=gap){
        ctx.strokeStyle=`rgba(106,83,238,${.09+.11*Math.max(0,1-Math.abs(x-mx)/250)})`;
        ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();
      }
      for(let y=-gap+off*.34;y<h+gap;y+=gap){
        ctx.strokeStyle=`rgba(106,83,238,${.08+.10*Math.max(0,1-Math.abs(y-my)/190)})`;
        ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();
      }
      for(let x=gap/2;x<w;x+=gap*2){for(let y=gap/2;y<h;y+=gap*2){
        const d=Math.hypot(x-mx,y-my),a=.17+Math.max(0,1-d/190)*.5;
        ctx.fillStyle=`rgba(110,87,242,${a})`;
        ctx.beginPath();ctx.arc(x,y,d<145?1.7:1.15,0,Math.PI*2);ctx.fill();
      }}
      const halo=ctx.createRadialGradient(mx,my,0,mx,my,190);
      halo.addColorStop(0,'rgba(135,113,255,.105)');halo.addColorStop(1,'rgba(135,113,255,0)');
      ctx.fillStyle=halo;ctx.fillRect(mx-190,my-190,380,380);
      loopTime++;
    }
    let last=0;
    function loop(now){
      if(now-last>35){last=now;paint();}
      rafId=requestAnimationFrame(loop);
    }
    paint();
    if(!reduce)rafId=requestAnimationFrame(loop);
    document.addEventListener('visibilitychange',()=>{isVisible=!document.hidden;if(isVisible&&reduce)paint()},{signal:events.signal});
    addEventListener('pointermove',(e)=>{
      if(e.pointerType==='touch')return;
      pointer.tx=e.clientX;pointer.ty=e.clientY;
      body.style.setProperty('--mouse-x',e.clientX+'px');
      body.style.setProperty('--mouse-y',e.clientY+'px');
      if(reduce)paint();
    },{passive:true,signal:events.signal});
  }
  if(!reduce)runIntro();
})();
