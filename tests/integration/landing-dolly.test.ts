// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {startLandingDolly,scrollLandingTo} from '@/components/marketing/landing-dolly';
type DollyOptions=NonNullable<Parameters<NonNullable<Parameters<typeof startLandingDolly>[1]>>[0]>;

let root:HTMLElement,surface:HTMLElement,media:EventTarget&{matches:boolean},cleanup:(()=>void)|undefined;
let notify:IntersectionObserverCallback;
const observe=vi.fn(),disconnect=vi.fn();
const engine=()=>({scrollTo:vi.fn(),destroy:vi.fn(),stop:vi.fn(),start:vi.fn()});
beforeEach(()=>{
  document.body.innerHTML='<main id="hd-marketing"><div data-landing-dolly-surface="story"></div><button>Next scene</button></main>';
  root=document.querySelector('main')!;surface=root.firstElementChild as HTMLElement;
  media=Object.assign(new EventTarget(),{matches:false});
  vi.stubGlobal('matchMedia',()=>media);
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}});
  vi.stubGlobal('IntersectionObserver',class{constructor(callback:IntersectionObserverCallback){notify=callback;}observe=observe;disconnect=disconnect;});
  Object.defineProperty(document,'hidden',{configurable:true,value:false});
  vi.stubGlobal('scrollTo',vi.fn());
});
afterEach(()=>{cleanup?.();cleanup=undefined;document.body.removeAttribute('style');document.body.replaceChildren();vi.unstubAllGlobals();vi.restoreAllMocks();observe.mockClear();disconnect.mockClear();});

it('smooths the document while leaving native touch and nested controls usable',()=>{
  const scroller=engine(),factory=vi.fn((_options:DollyOptions)=>scroller);cleanup=startLandingDolly(root,factory);
  expect(root.dataset.dollyScroll).toBe('smooth');
  const options=factory.mock.calls[0]![0];
  expect(options).toMatchObject({autoRaf:true,smoothWheel:true,syncTouch:false,anchors:true,lerp:.12});
  const excluded=['<textarea/>','<input/>','<select/>','<div role="dialog"><span/></div>','<div data-native-scroll><span/></div>'];
  for(const html of excluded){const holder=document.createElement('div');holder.innerHTML=html;expect(options.prevent?.((holder.querySelector('span')??holder.firstElementChild!) as HTMLElement)).toBe(true);}
  expect(options.prevent?.(surface)).toBe(false);
  document.body.style.overflow='hidden';expect(options.prevent?.(surface)).toBe(true);
});

it('synchronizes direct chapter jumps with smooth-scroll inertia and releases the adapter on cleanup',()=>{
  const scroller=engine();cleanup=startLandingDolly(root,()=>scroller);
  scrollLandingTo(root.querySelector('button')!,1800);
  expect(scroller.scrollTo).toHaveBeenCalledExactlyOnceWith(1800,{immediate:true});expect(window.scrollTo).not.toHaveBeenCalled();
  cleanup();cleanup=undefined;scrollLandingTo(root,400);
  expect(window.scrollTo).toHaveBeenCalledWith({top:400,behavior:'instant'});expect(scroller.destroy).toHaveBeenCalledOnce();
});

it('uses native scrolling for reduced motion and handles a preference change without keeping a stale engine',()=>{
  media.matches=true;const scroller=engine(),factory=vi.fn(()=>scroller);cleanup=startLandingDolly(root,factory);
  expect(root.dataset.dollyScroll).toBe('native');expect(factory).not.toHaveBeenCalled();expect(observe).not.toHaveBeenCalled();
  media.matches=false;media.dispatchEvent(new Event('change'));expect(factory).toHaveBeenCalledOnce();expect(root.dataset.dollyScroll).toBe('smooth');
  media.matches=true;media.dispatchEvent(new Event('change'));expect(scroller.destroy).toHaveBeenCalledOnce();expect(root.dataset.dollyScroll).toBe('native');
  scrollLandingTo(root,120);expect(window.scrollTo).toHaveBeenCalledWith({top:120,behavior:'instant'});
});

it('suspends scrolling behind a dialog or hidden page and resumes on return',async()=>{
  const scroller=engine();cleanup=startLandingDolly(root,()=>scroller);expect(scroller.start).toHaveBeenCalledOnce();
  document.body.style.overflow='hidden';await Promise.resolve();expect(scroller.stop).toHaveBeenCalledOnce();
  document.body.style.overflow='';await Promise.resolve();expect(scroller.start).toHaveBeenCalledTimes(2);
  Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));expect(scroller.stop).toHaveBeenCalledTimes(2);
  cleanup();cleanup=undefined;document.dispatchEvent(new Event('visibilitychange'));expect(scroller.stop).toHaveBeenCalledTimes(2);
});

it('replays a section camera entrance in either direction only after it has left the viewport',()=>{
  cleanup=startLandingDolly(root,()=>engine());expect(observe).toHaveBeenCalledWith(surface);
  const enter=(top:number,bottom:number,intersects:boolean)=>notify([{target:surface,isIntersecting:intersects,boundingClientRect:new DOMRect(0,top,100,bottom-top),intersectionRect:new DOMRect(),intersectionRatio:intersects?1:0,rootBounds:null,time:0}],{} as IntersectionObserver);
  enter(500,1200,true);expect(surface.dataset.dollyEntered).toBe('true');expect(surface.dataset.dollyFrom).toBe('below');
  enter(100,800,false);expect(surface.dataset.dollyEntered).toBe('true');
  enter(-900,-100,false);expect(surface.dataset.dollyEntered).toBeUndefined();
  enter(-200,600,true);expect(surface.dataset.dollyFrom).toBe('above');
  cleanup();cleanup=undefined;expect(surface.dataset.dollyEntered).toBeUndefined();expect(root.dataset.dollyScroll).toBeUndefined();expect(disconnect).toHaveBeenCalled();
});

it('keeps content and native chapter navigation available if smooth-scroll observers are unavailable',()=>{
  vi.stubGlobal('ResizeObserver',undefined);vi.stubGlobal('IntersectionObserver',undefined);
  const factory=vi.fn(()=>engine());cleanup=startLandingDolly(root,factory);
  expect(factory).not.toHaveBeenCalled();expect(root.dataset.dollyScroll).toBe('native');expect(surface.dataset.dollyEntered).toBeUndefined();
  scrollLandingTo(root,500);expect(window.scrollTo).toHaveBeenCalledWith({top:500,behavior:'instant'});
});
