// @vitest-environment jsdom
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
const component=readFileSync('components/marketing/HaloDeskLanding.tsx','utf8');
const markup=JSON.parse(component.match(/const landingMarkup = (".*");/)![1]);
const script=readFileSync('public/halodesk-marketing/app.js','utf8');
const host=window as unknown as Window&{HaloDeskPreview:{analyze:(value:unknown)=>Promise<void>};haloDeskAppCleanup?:()=>void;haloDeskImportCleanup?:()=>void};
beforeEach(()=>{document.body.innerHTML='<div id="hd-marketing">'+markup+'</div>';window.eval(script);});
afterEach(()=>{host.haloDeskImportCleanup?.();host.haloDeskAppCleanup?.();vi.unstubAllGlobals();document.body.replaceChildren();document.body.style.overflow='';});
it('offers an upload action for Facebook access errors without fabricating a preview',async()=>{
 vi.stubGlobal('fetch',vi.fn());
 window.eval(readFileSync('public/halodesk-marketing/file-import.js','utf8'));
 const review=vi.fn();document.addEventListener('halodesk:review',review,{once:true});
 await host.HaloDeskPreview.analyze({url:'https://facebook.com/Page'});
 const button=document.querySelector<HTMLButtonElement>('#formError button')!;expect(button.textContent).toBe('Upload files instead');
 expect(document.querySelector<HTMLAnchorElement>('#formError a')?.getAttribute('href')).toContain('/connect/facebook?source=');expect(fetch).not.toHaveBeenCalled();
 expect((document.getElementById('importDrawer') as HTMLElement).hidden).toBe(true);button.click();
 expect((document.getElementById('importDrawer') as HTMLElement).hidden).toBe(false);expect(review).not.toHaveBeenCalled();
});
it('offers only the clearly labeled fictional example when the server is disabled',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({code:'PREVIEW_DISABLED',error:'Live analysis is turned off.'},{status:503})));
 await host.HaloDeskPreview.analyze({url:'https://studio-one.com'});
 const button=document.querySelector<HTMLButtonElement>('#formError button')!;expect(button.textContent).toBe('Try an example');button.click();
 expect(document.getElementById('demoStatus')!.textContent).toBe('Sample demo · Fictional business');
 expect(document.getElementById('demoBusiness')!.textContent).toBe('Example business');
 expect(document.getElementById('readyStrip')!.hidden).toBe(true);
});
it('offers owner sign-in from both the website card and file drawer',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({code:'PREVIEW_OWNER_REQUIRED',error:'Sign in first.'},{status:401})));
 window.eval(readFileSync('public/halodesk-marketing/file-import.js','utf8'));
 await host.HaloDeskPreview.analyze({url:'https://studio-one.com'});
 expect(document.querySelector('#formError a')?.getAttribute('href')).toBe('/owner/login');
 await host.HaloDeskPreview.analyze(new FormData());
 expect(document.querySelector('#importResults a')?.getAttribute('href')).toBe('/owner/login');
 expect(document.getElementById('readyStrip')!.hidden).toBe(true);
});
it.each([
 [504,'text/html','HaloDesk took too long to respond.'],
 [502,'text/html','HaloDesk is temporarily unavailable.'],
 [200,'text/html','HaloDesk returned an unexpected response.'],
 [200,'application/json','HaloDesk returned an unexpected response.'],
])('shows a retryable error for HTTP %s with an invalid response body',async(status,contentType,message)=>{
 const html='<HTML><HEAD>Gateway error</HEAD><BODY>Internal detail</BODY></HTML>';
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(html,{status,headers:{'Content-Type':contentType}})));
 await host.HaloDeskPreview.analyze({url:'https://studio-one.com'});
 const error=document.getElementById('formError')!;
 expect(error.hidden).toBe(false);
 expect(error.textContent).toContain(message);
 expect(error.textContent).not.toMatch(/Unexpected token|Gateway error|Internal detail/);
 expect((document.getElementById('generateBtn') as HTMLButtonElement).disabled).toBe(false);
 expect(document.getElementById('analysisFeedback')!.hidden).toBe(true);
 expect(document.getElementById('readyStrip')!.hidden).toBe(true);
 if(status===504)expect(error.querySelector('button')?.textContent).toBe('Upload screenshots or files');
});
it('renders clickable product links and discards non-HTTP destinations',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({reply:'Heto po ang sample.',remaining:4,links:[
  {label:'Angge',url:'https://studio-one.com/products/angge'},
  {label:'Unsafe link',url:'javascript:alert(1)'},
 ]})));
 document.dispatchEvent(new CustomEvent('halodesk:approved',{detail:{draft:{business:{name:'Studio One'},products:[{name:'Angge'}]}}}));
 document.querySelector<HTMLInputElement>('#chatMessage')!.value='May sample ba kayo ng leggings?';
 document.querySelector('#chatForm')!.dispatchEvent(new Event('submit',{cancelable:true}));
 await vi.waitFor(()=>{
  const link=document.querySelector<HTMLAnchorElement>('#messages a');
  expect(link?.textContent).toBe('Angge');
  expect(link?.href).toBe('https://studio-one.com/products/angge');
  expect(link?.rel).toBe('noopener noreferrer');
 });
 expect(document.querySelectorAll('#messages a')).toHaveLength(1);
});
