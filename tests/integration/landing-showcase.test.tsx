// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import BusinessBrainShowcase from '@/components/marketing/BusinessBrainShowcase';
import LandingDesignReview from '@/components/marketing/LandingDesignReview';
import HaloDeskLanding from '@/components/marketing/HaloDeskLanding';
import {marketingSections} from '@/lib/marketing-sections';
import {brainSceneDurations,brainChapterAtScroll,brainChapterOffset} from '@/components/marketing/business-brain-chapters';

let root:Root,mount:HTMLDivElement,y=0,reduced=false;
const disconnect=vi.fn();
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.useFakeTimers();y=0;reduced=false;
  Object.defineProperty(document,'hidden',{configurable:true,value:false});
  Object.defineProperty(window,'innerHeight',{configurable:true,value:900});
  Object.defineProperty(window,'scrollY',{configurable:true,get:()=>y});
  vi.stubGlobal('matchMedia',()=>({get matches(){return reduced;},addEventListener:vi.fn(),removeEventListener:vi.fn()}));
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect=disconnect;});
  vi.stubGlobal('fetch',vi.fn());
  vi.spyOn(window,'getComputedStyle').mockReturnValue({top:'16px'} as CSSStyleDeclaration);
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockImplementation(function(this:HTMLElement){
    if(this.hasAttribute('data-brain-runway'))return new DOMRect(0,500-y,1200,3000);
    if(this.hasAttribute('data-brain-stage'))return new DOMRect(0,Math.min(2700-y,Math.max(16,500-y)),1200,800);
    return new DOMRect(0,0,1200,100);
  });
  vi.stubGlobal('scrollTo',vi.fn((options:ScrollToOptions)=>{y=options.top??y;window.dispatchEvent(new Event('scroll'));}));
  mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
});
afterEach(()=>{act(()=>root.unmount());document.body.replaceChildren();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();disconnect.mockClear();});
const tabs=()=>[...mount.querySelectorAll<HTMLButtonElement>('[role=tab]')];
const panel=()=>mount.querySelector('[role=tabpanel]');
const section=()=>mount.querySelector<HTMLElement>('#businessBrain')!;
const beat=()=>mount.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow');
const advance=(ms:number)=>act(async()=>{vi.advanceTimersByTime(ms);});
async function render(ready=true){await act(async()=>root.render(<BusinessBrainShowcase/>));if(ready)await mediaReady();}
async function mediaReady(){await act(async()=>mount.querySelector('img')!.dispatchEvent(new Event('load')));}
async function scroll(travel:number){y=484+travel;await act(async()=>window.dispatchEvent(new Event('scroll')));await advance(20);}
async function click(label:string){const button=[...mount.querySelectorAll<HTMLButtonElement>('button')].find(node=>node.textContent?.trim()===label||node.getAttribute('aria-label')===label)!;await act(async()=>button.click());await advance(20);}
async function finish(){for(const ms of brainSceneDurations)await advance(ms);}

it('plays the brain first as soon as it is visible and decoded, without automatically changing chapters',async()=>{
  await render(false);expect(section().dataset.chapter).toBe('0');expect(panel()).toBeNull();expect(section().dataset.moving).toBe('false');
  await mediaReady();expect(section().dataset.moving).toBe('true');expect(section().dataset.clipStatus).toBe('playing');
  await advance(30000);expect(section().dataset.chapter).toBe('0');expect(panel()).toBeNull();
  expect(section().dataset.moving).toBe('true');expect(mount.querySelector('input[type=range]')).toBeNull();
  const image=mount.querySelector('img[data-brain-art]')!;expect(image.getAttribute('src')).toBe('/halodesk-marketing/assets/business-brain-hd-v2.webp');expect(image.getAttribute('width')).toBe('1659');
});

it('skips the unfinished brain introduction on the first chapter scroll and starts Sync immediately',async()=>{
  await render();await advance(200);await scroll(120);
  expect(section().dataset.chapter).toBe('1');expect(beat()).toBe('0');expect(section().dataset.clipStatus).toBe('playing');
  expect(panel()?.querySelector('[data-visual=source-flow]')?.getAttribute('data-running')).toBe('true');
});

it('plays the complete Sync animation after one scroll, with no additional scrolling',async()=>{
  await render();await scroll(120);expect(beat()).toBe('0');
  await advance(brainSceneDurations[0]);expect(beat()).toBe('1');expect(panel()?.textContent).toContain('Reading the latest source');
  await advance(brainSceneDurations[1]);expect(beat()).toBe('2');expect(panel()?.textContent).toContain('New facts pass through review');
  await advance(brainSceneDurations[2]);expect(beat()).toBe('3');expect(panel()?.textContent).toContain('Latest snapshot refreshed');
  await advance(brainSceneDurations[3]);expect(section().dataset.clipStatus).toBe('complete');
  await advance(20000);expect(section().dataset.chapter).toBe('1');expect(beat()).toBe('3');expect(vi.getTimerCount()).toBe(0);expect(fetch).not.toHaveBeenCalled();
});

it('does not scrub or restart an animation when scroll moves within the same chapter',async()=>{
  await render();await scroll(120);await advance(brainSceneDurations[0]);expect(beat()).toBe('1');
  await scroll(300);expect(beat()).toBe('1');await advance(brainSceneDurations[1]);expect(beat()).toBe('2');
  await scroll(160);expect(beat()).toBe('2');expect(section().dataset.chapter).toBe('1');
});

it('cancels an unfinished scene on the next scroll and gives the new scene its own full animation',async()=>{
  await render();await scroll(120);await advance(400);await scroll(900);
  expect(section().dataset.chapter).toBe('2');expect(beat()).toBe('0');expect(panel()?.textContent).toContain('What styles do you create?');
  await advance(450);expect(beat()).toBe('0');
  await advance(350);expect(beat()).toBe('1');expect(panel()?.textContent).toContain('We create natural, glamour and creative looks.');
  await scroll(1700);expect(section().dataset.chapter).toBe('3');expect(beat()).toBe('0');
  await finish();expect(panel()?.textContent).toContain('KNOWLEDGE IMPROVED');expect(section().dataset.chapter).toBe('3');
});

it('replays a previous chapter from its beginning when scrolling back, rather than rewinding its frames',async()=>{
  await render();await scroll(1700);await finish();expect(beat()).toBe('3');
  await scroll(950);expect(section().dataset.chapter).toBe('2');expect(beat()).toBe('0');
  expect(panel()?.textContent).not.toContain('Verified answer adopted');await finish();expect(panel()?.textContent).toContain('Verified answer adopted');
  await scroll(200);expect(section().dataset.chapter).toBe('1');expect(beat()).toBe('0');
});

it('permits fast skips and keeps exactly one feature panel mounted',async()=>{
  await render();await scroll(2100);expect(section().dataset.chapter).toBe('3');expect(beat()).toBe('0');
  expect(mount.querySelectorAll('[role=tabpanel]')).toHaveLength(1);expect(panel()?.querySelector('[data-visual=knowledge-cycle]')).not.toBeNull();
  await scroll(10);expect(section().dataset.chapter).toBe('0');expect(panel()).toBeNull();
});

it('uses scene-level Previous/Next and Replay without a frame slider or Next step controls',async()=>{
  await render();await click('Explore Business Sync');expect(section().dataset.chapter).toBe('1');
  expect(window.scrollTo).toHaveBeenLastCalledWith({top:484+brainChapterOffset(1,2200),behavior:'instant'});
  await click('Next scene');expect(section().dataset.chapter).toBe('2');expect(beat()).toBe('0');await finish();
  await click('Replay current scene');expect(beat()).toBe('0');expect(section().dataset.clipStatus).toBe('playing');
  await click('Previous scene');expect(section().dataset.chapter).toBe('1');expect(beat()).toBe('0');
  expect(mount.textContent).not.toContain('Next step');expect(mount.querySelector('input[type=range]')).toBeNull();
});

it('pauses playback and motion, then starts the newly selected chapter even if the previous scene was paused',async()=>{
  await render();await scroll(120);await click('Pause');expect(section().dataset.moving).toBe('false');
  await advance(20000);expect(beat()).toBe('0');await click('Resume');await advance(brainSceneDurations[0]);expect(beat()).toBe('1');
  await click('Pause');await scroll(900);expect(section().dataset.clipStatus).toBe('playing');expect(beat()).toBe('0');
});

it('suspends hidden playback and resumes the same scene on return',async()=>{
  await render();await scroll(120);Object.defineProperty(document,'hidden',{configurable:true,value:true});
  await act(async()=>document.dispatchEvent(new Event('visibilitychange')));await advance(10000);expect(beat()).toBe('0');expect(section().dataset.moving).toBe('false');
  Object.defineProperty(document,'hidden',{configurable:true,value:false});
  await act(async()=>document.dispatchEvent(new Event('visibilitychange')));await advance(20);await advance(brainSceneDurations[0]);expect(beat()).toBe('1');
});

it('gates autoplay on media readiness even if the visitor skips ahead before the image loads',async()=>{
  await render(false);await scroll(1700);await advance(15000);expect(beat()).toBe('0');
  await mediaReady();await advance(brainSceneDurations[0]);expect(beat()).toBe('1');
});

it('retains local sample schedules through chapter changes without making API requests',async()=>{
  await render();await scroll(120);const select=mount.querySelector('select')!;
  expect([...select.options].map(o=>o.value)).toEqual(['manual','daily','every_other_day','weekly','monthly']);
  await act(async()=>{select.value='weekly';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await scroll(900);await scroll(120);expect(mount.querySelector('select')?.value).toBe('weekly');
  expect(mount.textContent).toContain('Owner review is the default');expect(fetch).not.toHaveBeenCalled();
});

it('supports keyboard shortcuts for whole chapters and a direct route back to the brain',async()=>{
  await render();await scroll(120);tabs()[0].focus();
  await act(async()=>tabs()[0].dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true})));await advance(20);
  expect(section().dataset.chapter).toBe('3');expect(beat()).toBe('0');
  await click('Show Brain scene');expect(section().dataset.chapter).toBe('0');expect(panel()).toBeNull();
});

it('provides a static reduced-motion overview and an autoplaying short-screen chapter view',async()=>{
  reduced=true;await render();expect(section().dataset.mode).toBe('steps');expect(section().dataset.clipStatus).toBe('static');
  await click('Explore Business Sync');expect(beat()).toBe('3');expect(panel()?.textContent).toContain('Latest snapshot refreshed');expect(vi.getTimerCount()).toBe(0);
  reduced=false;Object.defineProperty(window,'innerHeight',{configurable:true,value:640});await act(async()=>window.dispatchEvent(new Event('resize')));await advance(20);
  await click('Next scene');expect(section().dataset.mode).toBe('steps');expect(beat()).toBe('0');await advance(brainSceneDurations[0]);expect(beat()).toBe('1');
  expect(window.scrollTo).not.toHaveBeenCalled();
});

it('coalesces native scroll events and releases all timers and observers on unmount',async()=>{
  await render();await scroll(120);await act(async()=>{for(let i=0;i<15;i++)window.dispatchEvent(new Event('scroll'));});
  expect(vi.getTimerCount()).toBe(2);await act(async()=>root.unmount());expect(disconnect).toHaveBeenCalled();expect(vi.getTimerCount()).toBe(0);root=createRoot(mount);
});

it('keeps a stable chapter around boundaries while allowing direct skips',()=>{
  expect(brainChapterAtScroll(80,2200,0)).toBe(0);expect(brainChapterAtScroll(100,2200,0)).toBe(1);
  expect(brainChapterAtScroll(80,2200,1)).toBe(1);expect(brainChapterAtScroll(60,2200,1)).toBe(0);
  expect(brainChapterAtScroll(800,2200,1)).toBe(1);expect(brainChapterAtScroll(820,2200,1)).toBe(2);
  expect(brainChapterAtScroll(785,2200,2)).toBe(2);expect(brainChapterAtScroll(760,2200,2)).toBe(1);
  expect(brainChapterAtScroll(2100,2200,0)).toBe(3);expect(brainChapterAtScroll(Number.NaN,2200)).toBe(0);
});

it('shows one clearly named knowledge area for each selected feature and keeps it stable through playback',async()=>{
  await render();const zones=()=>mount.querySelector('svg[data-brain-zones]')!;
  expect(zones().querySelectorAll('[data-active=true]')).toHaveLength(0);
  await scroll(120);expect(zones().querySelector('[data-active=true]')?.getAttribute('data-zone')).toBe('sources');
  expect(zones().getAttribute('aria-label')).toContain('Business Data Sync');expect(mount.textContent).toContain('Source knowledge');
  const anchor=zones().querySelector('[data-zone-anchor=sources]')!;
  const point=[anchor.getAttribute('cx'),anchor.getAttribute('cy')];
  await finish();expect(zones().querySelector('[data-zone=sources]')?.getAttribute('data-received')).toBe('true');
  expect([anchor.getAttribute('cx'),anchor.getAttribute('cy')]).toEqual(point);
  await click('Next scene');expect(zones().querySelectorAll('[data-active=true]')).toHaveLength(1);
  expect(zones().querySelector('[data-active=true]')?.getAttribute('data-zone')).toBe('team');expect(zones().getAttribute('aria-label')).toContain('Adopt answers');
  await click('Next scene');expect(zones().querySelector('[data-active=true]')?.getAttribute('data-zone')).toBe('updates');
  expect(zones().getAttribute('aria-label')).toContain('Continuous improvement');
  await click('Show Brain scene');expect(zones().querySelectorAll('[data-active=true]')).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
});

it('begins source reading within 800 milliseconds and completes the feature in about five seconds',async()=>{
  await render();await scroll(120);
  await advance(800);expect(beat()).toBe('1');expect(panel()?.textContent).toContain('Reading the latest source');
  await advance(1100);expect(beat()).toBe('2');
  await advance(1450);expect(beat()).toBe('3');expect(panel()?.textContent).toContain('Latest snapshot refreshed');
  await advance(1650);expect(section().dataset.clipStatus).toBe('complete');expect(section().dataset.chapter).toBe('1');
});

it('provides the focused portable preview with real entry links and no story chooser',async()=>{
  await act(async()=>root.render(<LandingDesignReview standalone/>));
  expect(mount.querySelector('[aria-label="Choose a story design"]')).toBeNull();
  expect(mount.textContent).toContain('Your original hero and story stay.');
  expect(mount.querySelector('a[href="https://halodesk-ai.com/#urlCard"]')).not.toBeNull();
  expect(mount.textContent).toContain('one at a time');expect(fetch).not.toHaveBeenCalled();
});

it('retains approved hero geometry and assets while server-rendering the shorter marketing flow',()=>{
  const source=readFileSync('components/marketing/HaloDeskLanding.tsx','utf8');
  const markup=JSON.parse(source.match(/const landingMarkup = (".*");/)![1]);
  const hero=markup.slice(markup.indexOf('<section aria-labelledby="heroTitle"'),markup.indexOf('<section aria-label="Key benefits"'));
  const visualTemplate=(html:string)=>{const div=document.createElement('div');div.innerHTML=html;
    for(const svg of div.querySelectorAll('svg.hd-inline-arrow'))svg.replaceWith(document.createTextNode('↗'));
    for(const svg of div.querySelectorAll('svg.hd-inline-upload'))svg.replaceWith(document.createTextNode('↥'));
    div.querySelector('.lead')!.textContent='';div.querySelector('#exampleBtn')?.remove();div.querySelector('.url-footer .dot')?.remove();
    div.querySelector('#openChatLive')!.innerHTML='';div.querySelector('#openChatHotspot')!.setAttribute('aria-label','Open preview');
    return div.innerHTML.replace(/<!--[\s\S]*?-->/g,'').replace(/>\s+</g,'><').replace(/\s+/g,' ').trim();};
  expect(visualTemplate(hero)).toBe(visualTemplate(readFileSync('tests/fixtures/approved-v0.9.14-hero.html','utf8')));
  const baselineCss=readFileSync('tests/fixtures/approved-v0.9.14-hero-css.sha256','utf8').trim();
  expect(createHash('sha256').update(readFileSync('components/marketing/halodesk-landing.css')).digest('hex')).toBe(baselineCss);
  const sections=marketingSections(markup);
  expect(sections.story).toContain('/halodesk-marketing/assets/chapters.webp');
  expect(sections.benefits).toContain('Your team stays in control.');
  const html=renderToStaticMarkup(<HaloDeskLanding/>),doc=document.createElement('div');doc.innerHTML=html;
  expect(doc.querySelectorAll('#businessUrl')).toHaveLength(1);expect(doc.querySelector('#hd-marketing>.site-shell>main .hero')).not.toBeNull();
  expect(doc.querySelectorAll('#businessBrainOverview')).toHaveLength(1);expect(doc.querySelector('#businessBrain')).toBeNull();
  expect(doc.querySelector('#businessBrainOverview img')?.getAttribute('src')).toBe('/halodesk-marketing/assets/business-brain-hd-v2.webp');
  expect(doc.querySelector('.hero .landing-account')).toBeNull();expect(doc.querySelector('#savePreviewDialog .landing-account')).not.toBeNull();
  expect(doc.querySelector('#demoDrawer')?.getAttribute('hidden')).not.toBeNull();
});
