/* v12.6 pixel assembly and canvas grid, adapted only for React lifecycle cleanup. */
import {createBrainCircuit} from './brain-circuit';

export function startMarketingMotion(root:HTMLElement){
 const media=window.matchMedia('(prefers-reduced-motion: reduce)');
 const events=new AbortController(),timers=new Set<ReturnType<typeof setTimeout>>();
 const canvas=root.querySelector<HTMLCanvasElement>('#techGrid');
 const ctx=canvas?.getContext('2d');
 const targets=[...root.querySelectorAll<HTMLElement>('[data-assemble]')];
 const scrollTargets=[...root.querySelectorAll<HTMLElement>('[data-scroll-assemble]')];
 const seen=new Set<Element>();
 const brain=createBrainCircuit(root);
 let disposed=false,started=false,observer:IntersectionObserver|null=null,raf=0;
 let loopTime=0,last=0,elapsed=0,previousFrame:number|undefined;
 const pointer={x:innerWidth*.72,y:innerHeight*.3,tx:innerWidth*.72,ty:innerHeight*.3};

 function clearAssembly(){
  for(const timer of timers)clearTimeout(timer);timers.clear();
  root.querySelectorAll('.pixel-field').forEach(node=>node.remove());
  root.querySelectorAll('.assembling').forEach(node=>node.classList.remove('assembling'));
  root.classList.remove('grid-playing');
 }
 function pixelsFor(el:HTMLElement,count:number){
  const field=document.createElement('span');
  field.className='pixel-field';field.setAttribute('aria-hidden','true');
  field.style.setProperty('--assemble-delay',el.style.getPropertyValue('--assemble-delay')||'0s');
  const r=el.getBoundingClientRect();
  const cols=Math.max(4,Math.floor(Math.sqrt(count*(Math.max(1,r.width)/Math.max(1,r.height)))));
  const rows=Math.max(3,Math.ceil(count/cols));
  let seed=313;for(const c of el.tagName+el.className)seed+=c.charCodeAt(0);
  const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<count;i++){
   const node=document.createElement('i');node.className='pixel';
   const x=(i%cols+.2+rnd()*.6)/cols*100;
   const y=(Math.floor(i/cols)+.2+rnd()*.6)/rows*100;
   node.style.cssText=`--px:${x.toFixed(2)}%;--py:${y.toFixed(2)}%;--dx:${(rnd()-.5)*140|0}px;--dy:${(rnd()-.5)*100|0}px;--pd:${(rnd()*.16).toFixed(2)}s`;
   field.append(node);
  }
  el.append(field);
  const duration=Number.parseFloat(el.style.getPropertyValue('--assemble-delay')||'0')*1000+1350;
  const timer=setTimeout(()=>{field.remove();el.classList.remove('assembling');timers.delete(timer);},duration);
  timers.add(timer);
 }
 function assemble(el:HTMLElement,delay=0,count=24){
  if(disposed||media.matches)return;
  el.querySelector(':scope > .pixel-field')?.remove();el.classList.remove('assembling');
  el.style.setProperty('--assemble-delay',delay.toFixed(2)+'s');
  void el.offsetWidth;el.classList.add('assembling');pixelsFor(el,count);
 }
 function runIntro(){
  if(disposed||media.matches)return;
  clearAssembly();
  void root.offsetHeight;root.classList.add('grid-playing');
  const counts=[14,13,35,18,42,15,58,20];
  targets.forEach((el,i)=>assemble(el,Number.parseFloat(el.getAttribute('data-assemble-delay')||'0'),counts[i]||25));
  const timer=setTimeout(()=>{root.classList.remove('grid-playing');timers.delete(timer);},1900);
  timers.add(timer);
 }
 function watchScroll(){
  observer?.disconnect();observer=null;
  if(media.matches||!('IntersectionObserver' in window))return;
  observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting&&!seen.has(entry.target)){
    seen.add(entry.target);observer?.unobserve(entry.target);
    assemble(entry.target as HTMLElement,.02,entry.target.classList.contains('plan-card')?20:34);
   }
  },{rootMargin:'0px 0px -10% 0px',threshold:.13});
  scrollTargets.filter(el=>!seen.has(el)).forEach(el=>observer?.observe(el));
 }
 function size(){
  if(!canvas||!ctx)return;
  const dpi=Math.min(devicePixelRatio||1,1.7);
  canvas.width=Math.round(innerWidth*dpi);canvas.height=Math.round(innerHeight*dpi);
  canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';
  ctx.setTransform(dpi,0,0,dpi,0,0);
 }
 function paint(){
  if(document.hidden)return;
  if(ctx){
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
   for(let x=gap/2;x<w;x+=gap*2)for(let y=gap/2;y<h;y+=gap*2){
    const d=Math.hypot(x-mx,y-my),a=.17+Math.max(0,1-d/190)*.5;
    ctx.fillStyle=`rgba(110,87,242,${a})`;
    ctx.beginPath();ctx.arc(x,y,d<145?1.7:1.15,0,Math.PI*2);ctx.fill();
   }
   const halo=ctx.createRadialGradient(mx,my,0,mx,my,190);
   halo.addColorStop(0,'rgba(135,113,255,.105)');halo.addColorStop(1,'rgba(135,113,255,0)');
   ctx.fillStyle=halo;ctx.fillRect(mx-190,my-190,380,380);loopTime++;
  }
  brain?.paint(elapsed,media.matches);
 }
 function frame(now:number){
  if(disposed)return;
  if(!document.hidden){
   if(previousFrame!==undefined)elapsed+=Math.min(now-previousFrame,100);
   previousFrame=now;
   if(now-last>35){last=now;paint();}
  }else previousFrame=undefined;
  raf=requestAnimationFrame(frame);
 }
 function begin(){
  if(started||disposed||document.hidden)return;
  started=true;runIntro();watchScroll();paint();
  if(!media.matches)raf=requestAnimationFrame(frame);
 }
 size();
 // Wait for fonts (bounded) and a visible tab so the first opening is actually seen.
 let readyTimer:ReturnType<typeof setTimeout>;
 const deadline=new Promise<void>(resolve=>{readyTimer=setTimeout(resolve,450);timers.add(readyTimer);});
 Promise.race([document.fonts?.ready||Promise.resolve(),deadline]).then(()=>{
  clearTimeout(readyTimer);timers.delete(readyTimer);begin();
 });
 document.addEventListener('visibilitychange',()=>{previousFrame=undefined;if(!document.hidden){begin();if(media.matches)paint();}},{signal:events.signal});
 root.querySelector('#replayIntro')?.addEventListener('click',()=>{
  window.scrollTo({top:0,behavior:'smooth'});runIntro();
 },{signal:events.signal});
 window.addEventListener('resize',()=>{size();paint();},{passive:true,signal:events.signal});
 window.addEventListener('pointermove',(e:PointerEvent)=>{
  if(e.pointerType==='touch')return;
  pointer.tx=e.clientX;pointer.ty=e.clientY;
  root.style.setProperty('--mouse-x',e.clientX+'px');root.style.setProperty('--mouse-y',e.clientY+'px');
  if(media.matches)paint();
 },{passive:true,signal:events.signal});
 media.addEventListener('change',()=>{
  clearAssembly();cancelAnimationFrame(raf);raf=0;previousFrame=undefined;watchScroll();paint();
  if(started&&!media.matches)raf=requestAnimationFrame(frame);
 },{signal:events.signal});
 return ()=>{
  if(disposed)return;disposed=true;events.abort();clearAssembly();cancelAnimationFrame(raf);
  observer?.disconnect();brain?.destroy();root.style.removeProperty('--mouse-x');root.style.removeProperty('--mouse-y');
 };
}
