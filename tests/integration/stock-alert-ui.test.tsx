// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import StockAlertForm from '@/components/StockAlertForm';
import StockAlertsManager from '@/components/StockAlertsManager';
let root:Root|undefined;
afterEach(()=>{if(root)act(()=>root!.unmount());root=undefined;document.body.replaceChildren();vi.unstubAllGlobals();});
async function mount(component:React.ReactNode){vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);const div=document.createElement('div');document.body.append(div);root=createRoot(div);await act(async()=>root!.render(component));return div;}
it('opts in to one alert in the original chat and cancels only on click',async()=>{
 const requests:any[]=[];
 const expiry=new Date(Date.now()+86400000).toISOString(),saved=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async (_url:string,options:any)=>{const body=JSON.parse(options.body);requests.push(body);return Response.json(body.action==='cancel'?{ok:true}:{status:'pending',cancel_token:'cancel-token',expires_at:expiry});}));
 const div=await mount(<StockAlertForm slug="hardware" session="session" offer={{token:'offer-token',product:'Hammer',variant:'red grip',language:'en'}} onDismiss={()=>{}} onSaved={saved}/>);
 expect(div.querySelector('input')).toBeNull();
 expect(requests).toHaveLength(0);
 await act(async()=>div.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(requests).toEqual([{action:'subscribe',slug:'hardware',session_id:'session',token:'offer-token',consent:true}]);
 expect(div.textContent).toContain('Request saved.');
 expect(saved).toHaveBeenCalledExactlyOnceWith(expiry);
 await act(async()=>div.querySelector<HTMLButtonElement>('button')!.click());
 expect(requests[1]).toEqual({action:'cancel',token:'cancel-token'});expect(div.textContent).toContain('Request cancelled.');
});
it('does not claim a save when the API rejects the request',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({error:'This offer expired.'},{status:409})));
 const div=await mount(<StockAlertForm slug="hardware" session="session" offer={{token:'offer-token',product:'Hammer',variant:'',language:'en'}} onDismiss={()=>{}}/>);
 await act(async()=>div.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(div.textContent).toContain('This offer expired.');expect(div.textContent).not.toContain('Request saved.');
});
it('requires stock confirmation in a modal before posting to chat',async()=>{
 const requests:any[]=[];
 const showModal=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'showModal');
 const close=Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'close');
 Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value(){this.setAttribute('open','');}});
 Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value(){this.removeAttribute('open');}});
 const data={enabled:true,setupRequired:false,requests:[{id:'req-1',product:'Hammer',variant:'red grip',delivery_channel:'web',reply_window_open:false,
   status:'pending',consent_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),error_code:null}]};
 vi.stubGlobal('fetch',vi.fn(async (_url:string,options:any)=>{if(options?.method==='POST'){requests.push(JSON.parse(options.body));return Response.json({status:'posted'});}return Response.json(data);}));
 try{
  const div=await mount(<StockAlertsManager slug="hardware"/>);
  const edit=Array.from(div.querySelectorAll('button')).find(b=>b.textContent==='Send in chat')!;
  await act(async()=>edit.click());
  const modal=div.querySelector('dialog[open]')!;
  const send=Array.from(modal.querySelectorAll('button')).find(b=>b.textContent==='Send alert')!;
  expect(send.disabled).toBe(true);expect(requests).toHaveLength(0);
  await act(async()=>modal.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());expect(send.disabled).toBe(false);
  await act(async()=>send.click());expect(requests[0]).toMatchObject({id:'req-1',confirmed:true,action:'notify'});
  expect(div.textContent).toContain('Posted in the customer’s chat.');
 }finally{
  if(root)act(()=>root!.unmount());root=undefined;
  for(const [name,descriptor] of [['showModal',showModal],['close',close]] as const){
   if(descriptor)Object.defineProperty(HTMLDialogElement.prototype,name,descriptor);
   else Reflect.deleteProperty(HTMLDialogElement.prototype,name);
  }
 }
});
