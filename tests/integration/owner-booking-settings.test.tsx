// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import BusinessSettings from '@/components/BusinessSettings';
import type {ImportDraft} from '@/lib/import-draft';

vi.mock('next/navigation',()=>({useRouter:()=>({refresh:vi.fn()})}));

const initial={slug:'makeup',name:'Makeup studio',category:'Beauty & makeup',description:'',instructions:'',
 timezone:'Asia/Manila',open_time:'09:00',close_time:'17:00',open_days:[1,2,3,4,5],revision:1};
const old={id:'dental',name:'Dental cleaning',description:'Old service',duration_minutes:30,price:'500',currency:'PHP',
 pricing:'fixed' as const,price_note:'',active:false};
const drafts:ImportDraft['services']=[
 {name:'Basic Daytime Makeup',description:'A natural and fresh look',price:null,currency:null,duration_minutes:null,
  price_mode:'starts_at',duration_mode:'range',price_text:'Starting at $150 plus travel fees',duration_text:'45–60 minutes'},
 {name:'Glamour Makeup',description:'Evening makeup',price:200,currency:'USD',duration_minutes:60,
  price_mode:'exact',duration_mode:'exact',price_text:'USD 200',duration_text:'60 minutes'},
];
const ready={hours:true,service:false,staff:true,staff_names:['Stylist'],staff_scheduled:true};
let mount:HTMLDivElement,root:ReturnType<typeof createRoot>;
const fetcher=vi.fn(async (_url:string,_init:RequestInit)=>Response.json({ok:true}));
beforeEach(()=>{
 mount=document.createElement('div');
 document.body.append(mount);
 root=createRoot(mount);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 vi.stubGlobal('fetch',fetcher);
 fetcher.mockClear();
});
afterEach(async()=>{
 await act(async()=>root.unmount());
 mount.remove();
 vi.unstubAllGlobals();
});

it('reviews a booking with a suggested reserve time and no price or calendar form when the calendar is ready',async()=>{
 await act(async()=>root.render(<BusinessSettings initial={initial} initialServices={[old]} apiBase="/api/owner" section="services"
  websiteServices={drafts} preferredService="Basic Daytime Makeup" bookingCalendar={ready}/>));
 const form=mount.querySelector('form')!;
 expect(form.querySelector('select')?.value).toBe('Basic Daytime Makeup');
 expect(form.querySelector<HTMLSelectElement>('select[aria-describedby]')?.value).toBe('60');
 expect(form.textContent).toContain('45–60 minutes');
 expect(form.textContent).toContain('Starting at $150 plus travel fees');
 expect(form.textContent).toContain('You confirm the final price');
 expect(form.querySelectorAll('input:not([type=checkbox])')).toHaveLength(0);
 expect([...mount.querySelectorAll('details')].every(section=>!section.open)).toBe(true);
 expect(mount.textContent).toContain('Inactive services (1)');
 expect(fetcher).not.toHaveBeenCalled();
 expect(form.checkValidity()).toBe(true);
 await act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(fetcher.mock.calls[0][0]).toBe('/api/owner/booking-setup');
 const payload=JSON.parse(String(fetcher.mock.calls[0][1].body));
 expect(payload).toMatchObject({slug:initial.slug,revision:1,service_name:'Basic Daytime Makeup',duration_minutes:60});
 expect(payload).not.toHaveProperty('hours');
 expect(payload).not.toHaveProperty('price');
 expect(mount.textContent).toContain('Basic Daytime Makeup is ready for customer bookings.');
});

it('collects the local time zone and availability in the same setup for a solo business',async()=>{
 const calendar={hours:false,service:false,staff:false,staff_names:[],staff_scheduled:false};
 await act(async()=>root.render(<BusinessSettings initial={initial} initialServices={[]} apiBase="/api/owner" section="services"
  websiteServices={[drafts[0]]} bookingCalendar={calendar}/>));
 const form=mount.querySelector('form')!;
 expect(form.textContent).toContain('When can you take appointments?');
 expect(form.checkValidity()).toBe(false);
 const zone=[...form.querySelectorAll('select')].find(field=>field.options[0].text==='Choose your time zone')!;
 await act(async()=>{
  zone.value='America/Los_Angeles';
  zone.dispatchEvent(new Event('change',{bubbles:true}));
 });
 expect(form.checkValidity()).toBe(true);
 await act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toMatchObject({duration_minutes:60,
  hours:{timezone:'America/Los_Angeles',open_time:'09:00',close_time:'17:00',open_days:[1,2,3,4,5]}});
});

it('enables multiple website services with a single calendar confirmation',async()=>{
 const calendar={hours:false,service:false,staff:false,staff_names:[],staff_scheduled:false};
 await act(async()=>root.render(<BusinessSettings initial={initial} initialServices={[]} apiBase="/api/owner" section="services"
  websiteServices={drafts} bookingCalendar={calendar}/>));
 const form=mount.querySelector('form')!;
 expect(form.textContent).toContain('Enable 2 services');
 expect(form.textContent).toContain('Basic Daytime Makeup');
 expect(form.textContent).toContain('Glamour Makeup');
 const zone=form.querySelector('select')!;
 await act(async()=>{
  zone.value='America/Los_Angeles';
  zone.dispatchEvent(new Event('change',{bubbles:true}));
 });
 expect(form.checkValidity()).toBe(true);
 await act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(fetcher).toHaveBeenCalledTimes(1);
 expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toMatchObject({
  services:[{service_name:'Basic Daytime Makeup',duration_minutes:60},{service_name:'Glamour Makeup',duration_minutes:60}],
  hours:{timezone:'America/Los_Angeles',open_time:'09:00',close_time:'17:00',open_days:[1,2,3,4,5]},
 });
});
