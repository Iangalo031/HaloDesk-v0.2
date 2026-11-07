// @vitest-environment jsdom
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import OwnerChannels from '@/components/OwnerChannels';
import OwnerLogin from '@/components/OwnerLogin';
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),refresh:vi.fn()})}));
vi.mock('next/link',()=>({default:({children,...props}:any)=><a {...props}>{children}</a>}));
let root:Root|undefined,mount:HTMLDivElement;
const state=()=>({channels:[] as any[],readiness:{configured:true,messenger:true,instagram:true,whatsapp:true},events:[] as any[],failures:[]});
beforeEach(()=>{vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);});
afterEach(()=>{if(root)act(()=>root?.unmount());document.body.replaceChildren();delete window.FB;vi.unstubAllGlobals();});
const button=(text:string)=>[...mount.querySelectorAll('button')].find(b=>b.textContent===text)!;
it('offers configured Google/Facebook sign-in and preserves existing password login',async()=>{
 await act(async()=>root?.render(<OwnerLogin googleEnabled facebookEnabled signupEnabled/>));
 expect(mount.querySelector('form[action="/api/auth/google/start"] input')?.getAttribute('value')).toBe('login');
 expect(mount.querySelector('form[action="/api/auth/facebook/start"] input')?.getAttribute('value')).toBe('login');
 expect(mount.querySelector('input[autocomplete="current-password"]')).not.toBeNull();
 expect(mount.textContent).toContain('Gmail or Google Workspace');expect(mount.textContent).toContain('Your business, connected.');
});
it('requires explicit business review before enabling replies and sends the selected workspace/channel',async()=>{
 const data=state();data.channels=[{id:'channel-id',provider:'messenger',external_id:'111',display_name:'My shop page',expires_at:'2099-01-01',auto_reply:false,subscribed:true}];
 const writes:any[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_url:string,request:RequestInit={})=>{if(request.method==='PATCH'){const body=JSON.parse(String(request.body));writes.push(body);data.channels[0].auto_reply=body.enabled;return Response.json({ok:true});}return Response.json(data);}));
 await act(async()=>root?.render(<OwnerChannels slug="my-shop"/>));expect(button('Enable AI replies').disabled).toBe(true);
 expect(mount.textContent).toContain('Facebook Messenger');expect(mount.textContent).toContain('Instagram');expect(mount.textContent).toContain('WhatsApp Business');
 const review=[...mount.querySelectorAll('label')].find(label=>label.textContent?.includes('I reviewed my business information'))!.querySelector('input')!;
 await act(async()=>review.click());expect(button('Enable AI replies').disabled).toBe(false);
 await act(async()=>button('Enable AI replies').click());expect(writes).toEqual([{slug:'my-shop',id:'channel-id',enabled:true,reviewed:true}]);expect(mount.textContent).toContain('AI replies are on');
});
it('uses Meta-owned postMessages plus the separate code callback exactly once for WhatsApp',async()=>{
 const data=state(),requests:any[]=[],login=vi.fn();let callback:((value:any)=>void)|undefined;
 window.FB={init:vi.fn(),login:(cb,options)=>{callback=cb;login(options);}};
 vi.stubGlobal('fetch',vi.fn(async(url:string,request:RequestInit={})=>{
  if(url==='/api/owner/channels/whatsapp'){
   const body=JSON.parse(String(request.body));requests.push(body);
   return Response.json(body.action==='start'?{state:'state-from-server',appId:'123',configId:'456',version:'v99.0'}:{connected:true});
  }
  return Response.json(data);
 }));
 await act(async()=>root?.render(<OwnerChannels slug="my-shop"/>));
 await act(async()=>button('Prepare WhatsApp connection').click());await act(async()=>button('Continue with Meta →').click());
 expect(login.mock.calls[0][0]).toMatchObject({config_id:'456',response_type:'code',extras:{setup:{}}});expect(JSON.stringify(login.mock.calls)).not.toContain('sessionInfoVersion');
 const detail={type:'WA_EMBEDDED_SIGNUP',event:'FINISH',data:{waba_id:'999',phone_number_id:'333'}};
 await act(async()=>{window.dispatchEvent(new MessageEvent('message',{origin:'https://facebook.com.evil.test',data:JSON.stringify(detail)}));callback!({authResponse:{code:'provider-code'}});});
 expect(requests.filter(r=>r.action==='finish')).toHaveLength(0);
 await act(async()=>{window.dispatchEvent(new MessageEvent('message',{origin:'https://www.facebook.com',data:JSON.stringify(detail)}));window.dispatchEvent(new MessageEvent('message',{origin:'https://www.facebook.com',data:JSON.stringify(detail)}));});
 expect(requests.filter(r=>r.action==='finish')).toEqual([{slug:'my-shop',action:'finish',state:'state-from-server',code:'provider-code',wabaId:'999',phoneId:'333',coexistence:false,pin:''}]);expect(mount.textContent).toContain('WhatsApp connected.');
});
it('distinguishes provider acknowledgement from confirmed delivery',async()=>{
 const data=state();data.events=[{provider:'messenger',display_name:'My shop',status:'sent',error:'',created_at:'2026-11-08'}];
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json(data)));
 await act(async()=>root?.render(<OwnerChannels slug="my-shop"/>));expect(mount.textContent).toContain('Accepted by Meta');expect(mount.textContent).not.toContain('Delivered to customer');
});
