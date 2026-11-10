// @vitest-environment jsdom
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
vi.mock('@/components/marketing/marketing-motion',()=>({startMarketingMotion:()=>()=>{}}));
vi.mock('@/components/marketing/PublicKnowledgeReview',()=>({default:()=>null}));
import HaloDeskLanding from '@/components/marketing/HaloDeskLanding';
let root:Root;
beforeEach(()=>{vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);document.body.innerHTML='<div id="mount"></div>';root=createRoot(document.getElementById('mount')!);});
afterEach(()=>{act(()=>root.unmount());document.body.replaceChildren();vi.unstubAllGlobals();});
it('queues an early website submission until both interaction scripts load, then submits exactly once',async()=>{
 await act(async()=>root.render(<HaloDeskLanding/>));
 const form=document.getElementById('previewForm') as HTMLFormElement;
 const submitted=vi.fn((event:Event)=>event.preventDefault());form.addEventListener('submit',submitted);
 (document.getElementById('businessUrl') as HTMLInputElement).value='https://facebook.com/Business';
 await act(async()=>form.requestSubmit());expect(submitted).not.toHaveBeenCalled();expect(document.getElementById('formError')?.textContent).toBe('Preparing HaloDesk…');
 await act(async()=>document.querySelector<HTMLScriptElement>('script[src="/halodesk-marketing/app.js"]')!.dispatchEvent(new Event('load')));
 expect(submitted).not.toHaveBeenCalled();
 await act(async()=>document.querySelector<HTMLScriptElement>('script[src="/halodesk-marketing/file-import.js"]')!.dispatchEvent(new Event('load')));
 expect(submitted).toHaveBeenCalledTimes(1);expect((document.getElementById('businessUrl') as HTMLInputElement).value).toBe('https://facebook.com/Business');
});

it('keeps social sign-in in the save dialog and permits OAuth without making an early preview request',async()=>{
 await act(async()=>root.render(<HaloDeskLanding googleEnabled facebookEnabled signupEnabled/>));
 const nav=document.querySelector('#hd-marketing .nav')!;
 expect(nav.querySelector<HTMLAnchorElement>('.nav-sign-in')?.getAttribute('href')).toBe('/owner/login');
 expect(nav.querySelector<HTMLAnchorElement>('.nav-start-free')?.getAttribute('href')).toBe('#urlCard');
 expect(document.querySelector('.hero .landing-account')).toBeNull();
 expect(document.querySelector<HTMLAnchorElement>('#pricing a.btn')?.getAttribute('href')).toBe('#urlCard');
 expect(document.querySelector('#savePreviewDialog .landing-account')).not.toBeNull();
 expect(document.querySelector('#hd-marketing .landing-account')?.textContent).toContain('No separate registration.');
 for(const provider of ['google','facebook']){
  const form=document.querySelector<HTMLFormElement>(`.landing-account form[action="/api/auth/${provider}/start"]`)!;
  expect(form.method).toBe('post');expect(form.querySelector<HTMLInputElement>('input[name=intent]')?.value).toBe('login');
  expect(form.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');expect(form.querySelector('button')?.disabled).toBe(false);
  const submit=vi.fn((event:Event)=>event.preventDefault());form.addEventListener('submit',submit);
  await act(async()=>form.requestSubmit());expect(submit).toHaveBeenCalledOnce();
 }
 expect(document.getElementById('formError')?.textContent).not.toBe('Preparing HaloDesk…');
});

it('disables unavailable providers while preserving visible icons, labels, and email sign-in',async()=>{
 await act(async()=>root.render(<HaloDeskLanding/>));
 const area=document.querySelector('.landing-account')!;
 expect([...area.querySelectorAll('button')].every(button=>button.disabled)).toBe(true);
 expect(area.querySelectorAll('svg')).toHaveLength(2);
 expect(area.textContent).toContain('Continue with Google');expect(area.textContent).toContain('Continue with Facebook');
 expect(area.querySelector('a')?.getAttribute('href')).toBe('/owner/login');
 expect(document.querySelector('.nav-sign-in')?.textContent).toBe('Sign in');
});

it('also prevents a native reload before React has hydrated, while ignoring owner login forms',async()=>{
 const {createRequire}=await import('node:module'),{JSDOM}=createRequire(import.meta.url)('jsdom');
 const {marketingBootstrap}=await import('@/lib/marketing-boot');
 const isolated=new JSDOM('<form id="previewForm"><input value="https://facebook.com/Business"></form><div id="formError" hidden></div><form id="owner-login"></form>',{runScripts:'outside-only'});
 try{
  isolated.window.eval(marketingBootstrap);
  const form=isolated.window.document.getElementById('previewForm')!,called=vi.fn((e:Event)=>e.preventDefault());form.addEventListener('submit',called);
  const event=new isolated.window.Event('submit',{bubbles:true,cancelable:true});form.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);expect(called).not.toHaveBeenCalled();expect(isolated.window.__haloDeskMarketingBoot.pending).toBe(form);
  const ownerCalled=vi.fn(),ownerForm=isolated.window.document.getElementById('owner-login')!;ownerForm.addEventListener('submit',ownerCalled);ownerForm.dispatchEvent(new isolated.window.Event('submit',{bubbles:true,cancelable:true}));expect(ownerCalled).toHaveBeenCalledTimes(1);
  isolated.window.__haloDeskMarketingBoot.ready=true;form.dispatchEvent(new isolated.window.Event('submit',{bubbles:true,cancelable:true}));expect(called).toHaveBeenCalledTimes(1);
 }finally{isolated.window.close();}
});
