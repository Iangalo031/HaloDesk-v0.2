// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import SmartImport from '@/components/SmartImport';
import BusinessSettings from '@/components/BusinessSettings';
import PublicKnowledgeReview from '@/components/marketing/PublicKnowledgeReview';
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
});

it('shows one question, hides the review form by default, and publishes only after explicit approval',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const requests:{method?:string;body?:BodyInit|null}[]=[];
  vi.stubGlobal('fetch',vi.fn(async (_url:string,request:RequestInit={})=>{
    requests.push(request);
    if(!request.method)return Response.json({jobs:[]});
    if(request.method==='POST')return Response.json({
      job_id:'test-import',revision:1,status:'review',filename:'menu.csv',
      questions:[
        {id:'first',kind:'clarify',question:'Is the consultation price fixed?'},
        {id:'second',kind:'clarify',question:'What is the Tuesday schedule?'},
      ],
    });
    return Response.json({job_id:'test-import',status:'applied',filename:'menu.csv',message:'Saved the approved details.'});
  }));
  const mount=document.createElement('div');
  document.body.append(mount);
  root=createRoot(mount);
  await act(async()=>root?.render(<SmartImport slug="test-shop"/>));
  expect(mount.textContent).toContain('Add business information');
  expect(mount.textContent).toContain('Setup Copilot');
  const input=mount.querySelector<HTMLInputElement>('input[type=file]')!;
  Object.defineProperty(input,'files',{value:[new File(['Service,Price'],'menu.csv',{type:'text/csv'})]});
  await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})));
  await act(async()=>mount.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  expect(requests.find(r=>r.method==='POST')?.body).toBeInstanceOf(FormData);
  expect(mount.textContent).toContain('Is the consultation price fixed?');
  expect(mount.textContent).not.toContain('What is the Tuesday schedule?');
  const review=[...mount.querySelectorAll<HTMLDetailsElement>('details')].find(el=>el.querySelector('summary')?.textContent==='Review and approve details')!;
  expect(review.open).toBe(false);
  review.open=true;
  const publish=[...review.querySelectorAll('button')].find(el=>el.textContent==='Publish verified details')!;
  expect(publish.disabled).toBe(true);
  await act(async()=>review.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
  expect(publish.disabled).toBe(false);
  await act(async()=>publish.click());
  expect(JSON.parse(String(requests.find(r=>r.method==='PATCH')?.body))).toMatchObject({action:'finish',confirmed:true,revision:1});
  expect(mount.textContent).toContain('Import published');
  expect(refresh).toHaveBeenCalledOnce();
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
