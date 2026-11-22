// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import AIUsageSettings from '@/components/AIUsageSettings';
const usage={plan:'legacy',status:'active',daily_requests:80,daily_limit:100,monthly_requests:200,monthly_limit:1000,
 daily_resets_at:'2026-11-23T00:00:00Z',monthly_resets_at:'2026-12-01T00:00:00Z',timezone:'Asia/Manila',
 limits:{daily:100,monthly:1000,revision:2},platform_caps:{daily:150,monthly:4650},billing_enabled:false};
let mount:HTMLDivElement,root:ReturnType<typeof createRoot>;
const fetcher=vi.fn();
beforeEach(()=>{
 mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('fetch',fetcher);fetcher.mockReset();
});
afterEach(async()=>{await act(async()=>root.unmount());mount.remove();vi.unstubAllGlobals();});
it('shows remaining usage, warns before saving a pause, and keeps usage after save',async()=>{
 fetcher.mockResolvedValueOnce(Response.json(usage)).mockResolvedValueOnce(Response.json({...usage,daily_limit:0,limits:{...usage.limits,daily:0,revision:3}}));
 await act(async()=>root.render(<AIUsageSettings slug="my-shop"/>));
 expect(mount.textContent).toContain('approaching your AI limit');
 expect(mount.textContent).toContain('20 requests left');
 const input=mount.querySelector<HTMLInputElement>('input[type=number]')!;
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'0');input.dispatchEvent(new Event('input',{bubbles:true}));});
 expect(mount.textContent).toContain('as soon as you save');
 await act(async()=>mount.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 const sent=JSON.parse(fetcher.mock.calls[1][1].body);
 expect(sent).toMatchObject({slug:'my-shop',daily:0,monthly:1000,revision:2});
 expect(mount.textContent).toContain('Your existing usage has been kept');
 expect(mount.textContent).toContain('AI usage limit reached');
 expect(mount.querySelector('progress')?.getAttribute('aria-label')).toBe('Today AI usage');
});
it('recovers from a failed load without telling a nontechnical owner to edit server configuration',async()=>{
 fetcher.mockRejectedValueOnce(Error('Network connection interrupted')).mockResolvedValueOnce(Response.json(usage));
 await act(async()=>root.render(<AIUsageSettings slug="my-shop"/>));
 expect(mount.querySelector('[role=alert]')).not.toBeNull();
 await act(async()=>mount.querySelector('button')!.click());
 expect(mount.textContent).toContain('Your usage limits');
 expect(mount.textContent).not.toContain('migration');
});
it('preserves entered limits after a rejected save and offers an explicit reload',async()=>{
 fetcher.mockResolvedValueOnce(Response.json(usage)).mockResolvedValueOnce(Response.json({error:'These limits changed in another window.'},{status:409}));
 await act(async()=>root.render(<AIUsageSettings slug="my-shop"/>));
 const input=mount.querySelector<HTMLInputElement>('input[type=number]')!;
 await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'90');input.dispatchEvent(new Event('input',{bubbles:true}));});
 await act(async()=>mount.querySelector('form')!.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
 expect(input.value).toBe('90');expect(mount.textContent).toContain('another window');
 expect(mount.textContent).toContain('Reload usage and limits');
});
