// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import SmartImport from '@/components/SmartImport';
import {suggestedReceptionistInstructions} from '@/lib/receptionist-style';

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

it('suggests the shared tone plus category-specific instructions',()=>{
  const clinic=suggestedReceptionistInstructions('Dental clinic');
  expect(clinic).toBe('Be polite, concise, and helpful. Never diagnose medical conditions. For urgent medical issues, advise professional care.');
  const retail=suggestedReceptionistInstructions('Online apparel store');
  expect(retail).toContain('Be polite, concise, and helpful.');
  expect(retail).toContain('verified product details');
  expect(retail).not.toContain('diagnose');
  expect(suggestedReceptionistInstructions('Hair Salon')).toContain('verified service menu');
  expect(suggestedReceptionistInstructions('Automotive repair')).toContain('turnaround times');
});
