// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import BusinessSettings from '@/components/BusinessSettings';
import type {ImportDraft} from '@/lib/import-draft';

vi.mock('next/navigation',()=>({useRouter:()=>({refresh:vi.fn()})}));

it('opens the selected website draft directly and keeps inactive services in a collapsed section',async()=>{
 const mount=document.createElement('div');
 document.body.append(mount);
 const root=createRoot(mount);
 const initial={slug:'makeup',name:'Makeup studio',category:'Beauty & makeup',description:'',instructions:'',
  timezone:'America/Los_Angeles',open_time:'09:00',close_time:'17:00',open_days:[1,2,3,4,5],revision:1};
 const old={id:'dental',name:'Dental cleaning',description:'Old service',duration_minutes:30,price:'500',currency:'PHP',active:false};
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const drafts:ImportDraft['services']=[
  {name:'Bridal Makeup',description:'Makeup for brides',price:null,currency:'USD',duration_minutes:null,
   price_mode:'range',duration_mode:'range',price_text:'USD 350–600',duration_text:'90–120 minutes'},
  {name:'Glamour Makeup',description:'Evening makeup',price:200,currency:'USD',duration_minutes:60,
   price_mode:'exact',duration_mode:'exact',price_text:'USD 200',duration_text:'60 minutes'},
 ];
 const fetcher=vi.fn();
 vi.stubGlobal('fetch',fetcher);
 try{
  await act(async()=>root.render(<BusinessSettings initial={initial} initialServices={[old]} apiBase="/api/owner" section="services"
   websiteServices={drafts} preferredService="Glamour Makeup"/>));
  const inactive=mount.querySelector('details')!;
  expect(inactive.open).toBe(false);
  expect(inactive.querySelector('summary')?.textContent).toBe('Inactive services (1)');
  expect(inactive.querySelector('input')?.value).toBe('Dental cleaning');
  expect(fetcher).not.toHaveBeenCalled();
  expect(mount.textContent).toContain('Website booking drafts');
  const bookingForm=mount.querySelector<HTMLFormElement>('.add-service')!;
  const fields=bookingForm.querySelectorAll('input');
  expect(fields[0].value).toBe('Glamour Makeup');
  expect(fields[2].value).toBe('60');
  expect(fields[3].value).toBe('200');
  expect(bookingForm.checkValidity()).toBe(true);
  const picker=mount.querySelector('select')!;
  await act(async()=>{
   picker.value='Bridal Makeup';
   picker.dispatchEvent(new Event('change',{bubbles:true}));
  });
  expect(fields[0].value).toBe('Bridal Makeup');
  expect(fields[2].value).toBe('');
  expect(fields[3].value).toBe('');
  expect(bookingForm.checkValidity()).toBe(false);
  expect(mount.textContent).toContain('USD 350–600 · 90–120 minutes');
  expect(inactive.open).toBe(false);
 }finally{
  await act(async()=>root.unmount());
  mount.remove();
  vi.unstubAllGlobals();
 }
});
