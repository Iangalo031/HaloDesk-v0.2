// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import StockAlertForm from '@/components/StockAlertForm';
import StockAlertsManager from '@/components/StockAlertsManager';
let root:Root|undefined;
afterEach(()=>{if(root)act(()=>root!.unmount());root=undefined;document.body.replaceChildren();vi.unstubAllGlobals();});
async function mount(component:React.ReactNode){vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);const div=document.createElement('div');document.body.append(div);root=createRoot(div);await act(async()=>root!.render(component));return div;}
it('requires checkbox consent, saves email outside chat, and cancels only on click',async()=>{
 const requests:any[]=[];
 vi.stubGlobal('fetch',vi.fn(async (_url:string,options:any)=>{const body=JSON.parse(options.body);requests.push(body);return Response.json(body.action==='cancel'?{ok:true}:{status:'pending',cancel_token:'cancel-token'});}));
 const div=await mount(<StockAlertForm slug="hardware" session="session" offer={{token:'offer-token',product:'Hammer',variant:'red grip',language:'en'}} onDismiss={()=>{}}/>);
 const form=div.querySelector('form')!,input=div.querySelector<HTMLInputElement>('input[type=email]')!;
 expect((div.querySelector('button') as HTMLButtonElement).disabled).toBe(true);
 await act(async()=>{const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!;set.call(input,'customer@example.org');input.dispatchEvent(new Event('input',{bubbles:true}));});
 await act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));expect(requests).toHaveLength(0);
 await act(async()=>div.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
 await act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(requests).toHaveLength(1);expect(requests[0]).toMatchObject({email:'customer@example.org',consent:true,token:'offer-token'});
 expect(div.textContent).toContain('Request saved.');expect(div.textContent).toContain('not a reservation');
 await act(async()=>div.querySelector<HTMLButtonElement>('button')!.click());
 expect(requests[1]).toEqual({action:'cancel',token:'cancel-token'});expect(div.textContent).toContain('Request cancelled.');
});
it('does not claim a save when the API rejects the request',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({error:'This offer expired.'},{status:409})));
 const div=await mount(<StockAlertForm slug="hardware" session="session" offer={{token:'offer-token',product:'Hammer',variant:'',language:'en'}} onDismiss={()=>{}}/>);
 await act(async()=>{const input=div.querySelector<HTMLInputElement>('input[type=email]')!;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'customer@example.org');input.dispatchEvent(new Event('input',{bubbles:true}));});
 await act(async()=>div.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
 await act(async()=>div.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(div.textContent).toContain('This offer expired.');expect(div.textContent).not.toContain('Request saved.');
});
it('requires the owner stock confirmation before submitting an email send',async()=>{
 const requests:any[]=[];
 const data={enabled:true,mailConfigured:true,setupRequired:false,requests:[{id:'req-1',product:'Hammer',variant:'red grip',email:'customer@example.org',status:'pending',consent_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),error_code:null}]};
 vi.stubGlobal('fetch',vi.fn(async (_url:string,options:any)=>{if(options?.method==='POST'){requests.push(JSON.parse(options.body));return Response.json({status:'submitted'});}return Response.json(data);}));
 const div=await mount(<StockAlertsManager slug="hardware"/>);
 const send=Array.from(div.querySelectorAll('button')).find(b=>b.textContent==='Send availability email')!;
 expect(send.disabled).toBe(true);expect(requests).toHaveLength(0);
 await act(async()=>div.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());expect(send.disabled).toBe(false);
 await act(async()=>send.click());expect(requests[0]).toMatchObject({id:'req-1',confirmed:true,action:'notify'});
 expect(div.textContent).toContain('Inbox delivery is not yet confirmed.');
});
