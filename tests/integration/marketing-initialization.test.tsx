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
