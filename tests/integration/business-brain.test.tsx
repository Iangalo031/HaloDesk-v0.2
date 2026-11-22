// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import SmartImport from '@/components/SmartImport';
import BusinessSettings from '@/components/BusinessSettings';
import PublicKnowledgeReview from '@/components/marketing/PublicKnowledgeReview';
import BusinessBrainHub from '@/components/BusinessBrainHub';
import SidePanel from '@/components/SidePanel';
import BusinessDataSync from '@/components/BusinessDataSync';
import {validateImport} from '@/lib/import-draft';

const refresh=vi.hoisted(()=>vi.fn());
vi.mock('next/navigation',()=>({useRouter:()=>({refresh})}));

let root:Root|undefined;
afterEach(()=>{
  if(root)act(()=>root?.unmount());
  root=undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  refresh.mockClear();
  window.history.replaceState(null,'',window.location.pathname);
});

it('loads catalog data only when its Brain tab is opened and preserves the section while opening a product',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const fetcher=vi.fn(async(_url:string)=>Response.json({total:1,page:1,partial:false,publishedAt:null,products:[{
    name:'Studio Set',url:'https://example.org/products/set',category:'Apparel',description:'Training wear.',details:{sizes:['M'],colors:['White']},
  }]}));
  vi.stubGlobal('fetch',fetcher);
  const mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
  await act(async()=>root?.render(<BusinessBrainHub slug="test-shop" timezone="Asia/Manila" informational={[]} syncEnabled summary={{
    products:1,services:0,answers:0,pages:0,pending:0,pendingImports:0,pendingSync:0,suggestions:0,channels:0,
    partial:false,publishedAt:null,website:null,media:null,facts:[],sourcePages:[],
  }}/>));
  expect(fetcher).not.toHaveBeenCalled();
  const tab=[...mount.querySelectorAll<HTMLButtonElement>('[role=tab]')].find(button=>button.textContent==='Products & services')!;
  await act(async()=>tab.click());
  expect(fetcher).toHaveBeenCalledOnce();expect(String(fetcher.mock.calls[0][0])).toContain('/api/owner/catalog?slug=test-shop');
  expect(tab.getAttribute('aria-selected')).toBe('true');
  const item=[...mount.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent?.includes('Studio Set'))!;
  item.focus();await act(async()=>item.click());
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('Listed colorsWhite');
  expect(mount.hasAttribute('inert')).toBe(true);
  await act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
  expect(document.querySelector('[role=dialog]')).toBeNull();expect(document.activeElement).toBe(item);
  expect(mount.hasAttribute('inert')).toBe(false);expect(tab.getAttribute('aria-selected')).toBe('true');
  expect(fetcher).toHaveBeenCalledOnce();
});

it('configures a new website before starting its scan through the primary action',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const actions:string[]=[];
  vi.stubGlobal('fetch',vi.fn(async(_url:string,request:RequestInit={})=>{
    const body=request.body?JSON.parse(String(request.body)):null;
    if(body)actions.push(body.action);
    return Response.json({settings:body?{website_url:'https://example.org/',frequency:'manual',approved:false}:null,
      run:body?.action==='start'?{status:'queued',source:'website',checked:0,discovered:0,product_count:0}:null,
      published:{product_count:0,website_at:null,catalog_at:null,limited:false},review:null,local_worker:false});
  }));
  const mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
  await act(async()=>root?.render(<BusinessDataSync slug="test-shop" timezone="Asia/Manila"/>));
  const input=mount.querySelector<HTMLInputElement>('input')!;
  await act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'https://example.org/');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await act(async()=>mount.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  expect(actions).toEqual(['configure','start']);
  expect(mount.textContent).toContain('Queued');expect(mount.querySelector<HTMLInputElement>('input')?.disabled).toBe(true);
});

it('keeps keyboard focus inside review panels and restores the trigger when they close',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
  let opened=true;
  const render=()=>root?.render(<><button id="trigger">Open guide</button><SidePanel open={opened} title="Guide" onClose={()=>{opened=false;render();}}>
    <a id="last" href="https://example.org/">Product page</a></SidePanel></>);
  // Render the trigger first so focus restoration has a real connected target.
  opened=false;await act(async()=>render());mount.querySelector<HTMLButtonElement>('#trigger')!.focus();
  opened=true;await act(async()=>render());
  const close=document.querySelector<HTMLButtonElement>('[aria-label="Close Guide"]')!,last=document.querySelector<HTMLAnchorElement>('#last')!;
  expect(document.activeElement).toBe(close);
  await act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true})));
  expect(document.activeElement).toBe(last);
  await act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true})));
  expect(document.activeElement).toBe(close);
  await act(async()=>close.click());expect(document.activeElement?.id).toBe('trigger');expect(document.body.style.overflow).not.toBe('hidden');
});

it('shows published service drafts alongside the website sync and links to their prefilled booking form',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({
    settings:{website_url:'https://example.org/',frequency:'manual',approved:true},
    run:{status:'published',source:'website',checked:3,discovered:3,product_count:0},
    published:{product_count:0,website_at:'2026-11-16T00:00:00Z',catalog_at:null,limited:false,galleries:[],
      booking:{status:'ready',suggestions:[{name:'Glamour Makeup',price:200,currency:'USD',duration_minutes:60}]}},
    review:null,local_worker:false,
  })));
  const mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
  await act(async()=>root?.render(<BusinessDataSync slug="makeup" timezone="America/Los_Angeles"/>));
  expect(mount.querySelector('a[href="/owner/makeup/settings#services"]')?.textContent).toBe('Set up bookings ↗');
  const summary=[...mount.querySelectorAll('summary')].find(node=>node.textContent==='Services found · 1');
  expect(summary?.parentElement?.textContent).toContain('USD 200 · 60 minutes');
  expect(summary?.parentElement?.querySelector('a')?.getAttribute('href'))
   .toBe('/owner/makeup/settings?service=Glamour%20Makeup#services');
});

it('keeps drafts in a review drawer, supports closing and resuming, and publishes only after approval',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const requests:{method?:string;body?:BodyInit|null}[]=[];
  vi.stubGlobal('fetch',vi.fn(async (_url:string,request:RequestInit={})=>{
    requests.push(request);
    if(!request.method)return Response.json({jobs:[]});
    if(request.method==='POST')return Response.json({job_id:'test-import',revision:1,status:'review',filename:'menu.csv',
      questions:[{id:'first',kind:'clarify',question:'Is the consultation price fixed?'},{id:'second',kind:'clarify',question:'What is the Tuesday schedule?'}]});
    return Response.json({job_id:'test-import',status:'applied',filename:'menu.csv',message:'Saved the approved details.'});
  }));
  const mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
  await act(async()=>root?.render(<SmartImport slug="test-shop"/>));
  expect(mount.textContent).not.toContain('Setup Copilot');expect(document.querySelector('[role=dialog]')).toBeNull();
  const input=mount.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(input,'files',{value:[new File(['Service,Price'],'menu.csv',{type:'text/csv'})]});
  await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})));
  await act(async()=>mount.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  expect(requests.find(r=>r.method==='POST')?.body).toBeInstanceOf(FormData);
  let panel=document.querySelector<HTMLElement>('[role=dialog]')!;
  expect(panel.textContent).toContain('Is the consultation price fixed?');
  await act(async()=>panel.querySelector<HTMLButtonElement>('[aria-label="Close Review imported details"]')!.click());
  expect(document.querySelector('[role=dialog]')).toBeNull();expect(mount.textContent).toContain('Your draft is saved');
  await act(async()=>[...mount.querySelectorAll('button')].find(button=>button.textContent==='Review draft →')!.click());
  panel=document.querySelector<HTMLElement>('[role=dialog]')!;
  const publish=[...panel.querySelectorAll('button')].find(button=>button.textContent==='Publish business details →')!;
  expect(publish.disabled).toBe(true);
  await act(async()=>panel.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());expect(publish.disabled).toBe(false);
  await act(async()=>publish.click());
  expect(JSON.parse(String(requests.find(r=>r.method==='PATCH')?.body))).toMatchObject({action:'finish',confirmed:true,revision:1});
  expect(document.querySelector('[role=dialog]')).toBeNull();expect(mount.textContent).toContain('Details published');expect(refresh).toHaveBeenCalledOnce();
});

it('shows the preset for an existing custom category and saves it independently of hours',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const save=vi.fn(async (_url:string,_request:RequestInit)=>Response.json({ok:true}));
  vi.stubGlobal('fetch',save);
  const mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
  await act(async()=>root?.render(<BusinessSettings apiBase="/api/owner" initial={{
    slug:'makeup-studio',name:'Maple Studio',category:'Makeup Artist',description:'',instructions:'',
    timezone:'Asia/Manila',open_time:'09:00',close_time:'17:00',open_days:[],
  }} initialServices={[]}/>));
  expect(mount.textContent).toContain('Beauty & makeup preset.');
  const button=[...mount.querySelectorAll('button')].find(el=>el.textContent==='Save AI receptionist settings')!;
  await act(async()=>button.click());
  expect(JSON.parse(String(save.mock.calls[0][1].body))).toEqual({section:'receptionist',category:'Makeup Artist',instructions:''});
  expect(mount.textContent).toContain('AI receptionist settings saved.');
});

it('applies the chosen preview category only after the knowledge review is confirmed',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  document.body.innerHTML='<div id="mount"></div><div id="knowledgeReviewRoot"></div>';
  root=createRoot(document.getElementById('mount')!);
  const scan={draft:validateImport({business:{name:'Pace Apparel'}}),sources:[],excerpt:'',reviewed:false,
    revision:1,expires_at:'',receptionist_profile:'retail'};
  const request=vi.fn(async (_url:string,_options:RequestInit)=>({...scan,reviewed:true,revision:2,receptionist_profile:'general'}));
  vi.stubGlobal('HaloDeskPreview',{request});
  await act(async()=>root?.render(<PublicKnowledgeReview/>));
  await act(async()=>document.dispatchEvent(new CustomEvent('halodesk:review',{detail:scan})));
  const target=document.getElementById('knowledgeReviewRoot')!;
  const select=target.querySelector('select')!;
  expect(select.value).toBe('retail');
  const checkbox=target.querySelector<HTMLInputElement>('.knowledge-consent input')!;
  const approve=[...target.querySelectorAll('button')].find(button=>button.textContent?.includes('Use reviewed details'))!;
  await act(async()=>checkbox.click());
  await act(async()=>{
    select.value='general';
    select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  expect(approve.disabled).toBe(true);
  expect(request).not.toHaveBeenCalled();
  await act(async()=>checkbox.click());
  await act(async()=>approve.click());
  expect(JSON.parse(String(request.mock.calls[0][1].body))).toMatchObject({receptionist_profile:'general',reviewed:true,revision:1});
});


it('lets an owner retry a failed source-status load without losing the saved website or reading server instructions',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const fetcher=vi.fn().mockResolvedValueOnce(Response.json({error:'Service unavailable. Check server configuration and try again. No data was published.'},{status:503}))
    .mockResolvedValueOnce(Response.json({settings:{website_url:'https://example.org/',frequency:'manual',approved:true},published:{product_count:0,galleries:[]},review:null,local_worker:false}));
  vi.stubGlobal('fetch',fetcher);
  const mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
  await act(async()=>root?.render(<BusinessDataSync slug="my-shop" timezone="Asia/Manila"/>));
  expect(mount.textContent).toContain('Your saved information is unchanged');
  expect(mount.textContent).not.toContain('server configuration');
  const retry=[...mount.querySelectorAll('button')].find(button=>button.textContent==='Try again')!;
  await act(async()=>retry.click());
  expect(mount.querySelector<HTMLInputElement>('input[placeholder="https://yourbusiness.com"]')?.value).toBe('https://example.org/');
  expect(mount.textContent).not.toContain('We couldn’t load');
});
