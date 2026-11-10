// @vitest-environment jsdom
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {createRequire} from 'node:module';
const {JSDOM}=createRequire(import.meta.url)('jsdom');
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {startMarketingMotion} from '@/components/marketing/marketing-motion';
import {brainPulse} from '@/components/marketing/brain-circuit';
import {brainArtwork,brainRoutes} from '@/components/marketing/brain-paths';
const component=readFileSync('components/marketing/HaloDeskLanding.tsx','utf8');
const markup=JSON.parse(component.match(/const landingMarkup = (".*");/)![1]);
const reference=readFileSync('tests/fixtures/approved-v12.6-motion.js','utf8');
const rect={x:10,y:20,left:10,top:20,right:510,bottom:100,width:500,height:80,toJSON(){return {};}};
let cleanup:(()=>void)|undefined,hidden=false,media:MediaQueryList;
beforeEach(()=>{
 vi.useFakeTimers();hidden=false;
 document.body.innerHTML='<div id="hd-marketing">'+markup+'</div>';
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
 Object.defineProperty(document,'fonts',{configurable:true,value:{ready:Promise.resolve()}});
 media=Object.assign(new EventTarget(),{matches:false,media:'(prefers-reduced-motion: reduce)'}) as unknown as MediaQueryList;
 vi.stubGlobal('matchMedia',()=>media);vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
 vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue(rect);
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
});
afterEach(()=>{cleanup?.();cleanup=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();document.body.replaceChildren();});
async function start(){cleanup=startMarketingMotion(document.getElementById('hd-marketing')!);await vi.advanceTimersByTimeAsync(0);}
function assemblySnapshot(doc:Document){return [...doc.querySelectorAll<HTMLElement>('[data-assemble]')].map(el=>({delay:el.style.getPropertyValue('--assemble-delay'),classes:el.className,pixels:[...el.querySelectorAll<HTMLElement>(':scope > .pixel-field > .pixel')].map(p=>p.style.cssText)}));}
describe('approved v12.6 first-opening animation',()=>{
 it('preserves all approved keyframes, scan colors, durations, and mobile/reduced-motion rules',()=>{
  const css=readFileSync('components/marketing/halodesk-landing.css','utf8');
  const motion=css.slice(css.indexOf('/* HaloDesk v12 —'),css.indexOf('/* v12.6 —'));
  const unscoped=motion.replaceAll('#hd-marketing.grid-playing','body.grid-playing').replaceAll('#hd-marketing ','');
  expect(unscoped.replace(/\s+/g,'')).toBe(readFileSync('tests/fixtures/approved-v12.6-motion.css','utf8').replace(/\s+/g,''));
  expect(css).not.toContain('hdResolve');expect(css).not.toContain('.motion-outline');
 });
 it('matches the uploaded original particle positions, counts, stagger, and target order',async()=>{
  const baseline=new JSDOM('<body>'+markup+'</body>',{runScripts:'outside-only',pretendToBeVisual:true});
  baseline.window.matchMedia=(()=>({matches:false})) as typeof baseline.window.matchMedia;
  baseline.window.HTMLCanvasElement.prototype.getContext=(()=>null) as typeof baseline.window.HTMLCanvasElement.prototype.getContext;
  baseline.window.HTMLElement.prototype.getBoundingClientRect=()=>rect;
  baseline.window.eval(reference);
  try{await start();expect(assemblySnapshot(document)).toEqual(assemblySnapshot(baseline.window.document));}
  finally{baseline.window.close();}
  expect(document.querySelectorAll('.pixel-field')).toHaveLength(8);
  expect(document.querySelectorAll('.motion-traces,.motion-outline,.motion-wire')).toHaveLength(0);
 });
 it('waits for a hidden tab to become visible, so its first reveal is not lost',async()=>{
  hidden=true;await start();expect(document.querySelectorAll('.pixel-field')).toHaveLength(0);
  hidden=false;document.dispatchEvent(new Event('visibilitychange'));expect(document.querySelectorAll('.pixel-field')).toHaveLength(8);
 });
 it('cleans up Strict Mode mount/unmount/mount and leaves just one registered brain layer',async()=>{
  const first=startMarketingMotion(document.getElementById('hd-marketing')!);first();await start();
  expect(document.querySelectorAll('.hero-visual>.hd-brain-circuit')).toHaveLength(1);
  expect(document.querySelectorAll('.pixel-field')).toHaveLength(8);
  cleanup!();expect(document.querySelectorAll('.pixel-field,.hd-brain-circuit,.assembling')).toHaveLength(0);
 });
 it('replays the same assembly and always removes temporary animation state',async()=>{
  await start();const initial=assemblySnapshot(document);
  await vi.advanceTimersByTimeAsync(2800);expect(document.querySelectorAll('.pixel-field,.assembling,.grid-playing')).toHaveLength(0);
  document.getElementById('replayIntro')!.click();expect(assemblySnapshot(document)).toEqual(initial);
  expect(window.scrollTo).toHaveBeenCalledWith({top:0,behavior:'smooth'});
  expect(document.querySelectorAll('#businessUrl')).toHaveLength(1);
  expect((document.getElementById('businessUrl') as HTMLInputElement).disabled).toBe(false);
 });
 it('reveals below-fold content once on intersection, using the approved threshold',async()=>{
  let callback:IntersectionObserverCallback|undefined;
  const observe=vi.fn(),unobserve=vi.fn();
  const Observer=vi.fn(function(this:any,cb:IntersectionObserverCallback){callback=cb;this.observe=observe;this.unobserve=unobserve;this.disconnect=vi.fn();});
  vi.stubGlobal('IntersectionObserver',Observer);await start();
  expect(Observer).toHaveBeenCalledWith(expect.any(Function),{rootMargin:'0px 0px -10% 0px',threshold:.13});
  expect(observe).toHaveBeenCalledTimes(document.querySelectorAll('[data-scroll-assemble]').length);
  const target=document.querySelector<HTMLElement>('.chapter-art-shell')!;
  callback!([{target,isIntersecting:true} as unknown as IntersectionObserverEntry],{} as IntersectionObserver);
  expect(target.querySelectorAll('.pixel').length).toBeGreaterThan(0);expect(unobserve).toHaveBeenCalledWith(target);
  await vi.advanceTimersByTimeAsync(1400);callback!([{target,isIntersecting:true} as unknown as IntersectionObserverEntry],{} as IntersectionObserver);
  expect(target.querySelectorAll('.pixel')).toHaveLength(0);
 });
 it('honors reduced motion on initial load, replay, and preference changes',async()=>{
  Object.defineProperty(media,'matches',{value:true,writable:true,configurable:true});await start();
  document.getElementById('replayIntro')!.click();expect(document.querySelectorAll('.pixel-field')).toHaveLength(0);
  expect(document.querySelector('.hd-brain-circuit')?.getAttribute('visibility')).toBe('hidden');
  Object.defineProperty(media,'matches',{value:false});media.dispatchEvent(new Event('change'));
  document.getElementById('replayIntro')!.click();expect(document.querySelectorAll('.pixel-field')).toHaveLength(8);
  Object.defineProperty(media,'matches',{value:true});media.dispatchEvent(new Event('change'));
  expect(document.querySelectorAll('.pixel-field,.assembling')).toHaveLength(0);
 });
});
// Independent grayscale crop of the approved raster: checks bright pathway contrast,
// including interpolated pulse positions, rather than merely testing bounding boxes.
const raster=readFileSync('tests/fixtures/brain-source.pgm');
const pixels=raster.subarray(raster.indexOf(Buffer.from('\n255\n'))+5);
function light(x:number,y:number){return pixels[Math.max(0,Math.min(117,y-10))*255+Math.max(0,Math.min(254,x-260))];}
function ridgeContrast(point:readonly [number,number]){
 const x=Math.floor(point[0]),y=Math.floor(point[1]);let center=0,outer=0,count=0;
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)center=Math.max(center,light(x+dx,y+dy));
 for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++)if(Math.hypot(dx,dy)>=3){outer+=light(x+dx,y+dy);count++;}
 return center-outer/count;
}
describe('brain pathways registered to the actual source image',()=>{
 it('binds calibration to the unchanged source artwork and contain sizing',async()=>{
  expect(createHash('sha256').update(readFileSync('public/halodesk-marketing/assets/hero-backdrop.webp')).digest('hex')).toBe(brainArtwork.sha256);
  await start();expect(document.querySelector('.hd-brain-circuit')?.getAttribute('viewBox')).toBe('0 0 997 463');
  expect(document.querySelector('.hd-brain-circuit')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
  expect(document.querySelectorAll('.neuron-tracks')).toHaveLength(0);
 });
 it('travels upward one branch at a time and samples the actual curved ridge',()=>{
  for(let i=0;i<brainRoutes.length;i++){
   expect(brainPulse(i*2400).point).toEqual(brainRoutes[i].points[0]);
   const end=brainPulse(i*2400+2100);expect(end.point[1]).toBeLessThan(brainPulse(i*2400).point[1]);
   expect(end.point[0]).toBeCloseTo(brainRoutes[i].points.at(-1)![0]);
   const contrast=[];for(let t=0;t<=2100;t+=15)contrast.push(ridgeContrast(brainPulse(i*2400+t).point));
   expect(contrast.filter(c=>c>8).length/contrast.length).toBeGreaterThan(.95);
  }
  expect(brainPulse(0)).toEqual(brainPulse(12000));expect(brainPulse(2300).visible).toBe(false);
 });
});
