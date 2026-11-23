// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import OwnerLogin from '@/components/OwnerLogin';
import {GoogleOwnerAction,GoogleOwnerMessage} from '@/components/GoogleOwnerAction';
vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn(),refresh:vi.fn()})}));
let mount:HTMLDivElement,root:ReturnType<typeof createRoot>;
beforeEach(()=>{mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);});
afterEach(async()=>{await act(async()=>root.unmount());mount.remove();vi.unstubAllGlobals();});
it('puts Google before optional existing sign-in methods and retains their native form actions',async()=>{
 await act(async()=>root.render(<OwnerLogin googleEnabled facebookEnabled signupEnabled/>));
 const form=mount.querySelector('form')!;
 expect(form.action).toContain('/api/auth/google/start');expect(form.method).toBe('post');expect(form.querySelector('input')?.value).toBe('login');
 expect(mount.querySelector('details')?.open).toBe(false);
 expect(mount.querySelector('form[action="/api/auth/facebook/start"]')).not.toBeNull();
 expect(mount.querySelector('input[autocomplete="current-password"]')).not.toBeNull();
});
it('opens the existing-login fallback when Google needs an explicit account link',async()=>{
 await act(async()=>root.render(<OwnerLogin googleEnabled facebookEnabled googleStatus="link_required"/>));
 expect(mount.querySelector('details')?.open).toBe(true);expect(mount.textContent).toContain('Link Google account');
});
it('keeps a missing Google setup understandable without showing an active Google button or credentials',async()=>{
 await act(async()=>root.render(<OwnerLogin googleSetupPending/>));
 expect(mount.textContent).toContain('Google sign-in is being set up');
 expect(mount.querySelector('form[action="/api/auth/google/start"]')).toBeNull();
 expect(mount.querySelector('details')?.open).toBe(true);
 expect(mount.textContent).not.toContain('GOOGLE_CLIENT_SECRET');
});
it('prevents duplicate native Google submissions and becomes usable again on browser return',async()=>{
 await act(async()=>root.render(<GoogleOwnerAction/>));
 const form=mount.querySelector('form')!;
 const first=new Event('submit',{bubbles:true,cancelable:true});await act(async()=>form.dispatchEvent(first));
 expect(first.defaultPrevented).toBe(false);expect(mount.querySelector('button')?.disabled).toBe(true);
 const second=new Event('submit',{bubbles:true,cancelable:true});await act(async()=>form.dispatchEvent(second));
 expect(second.defaultPrevented).toBe(true);
 await act(async()=>window.dispatchEvent(new Event('pageshow')));
 expect(mount.querySelector('button')?.disabled).toBe(false);
});
it('shows a safe diagnostic reference without rendering an unknown status or invalid reference',async()=>{
 await act(async()=>root.render(<GoogleOwnerMessage status="unavailable" reference="abc123abc123abcd"/>));
 expect(mount.textContent).toContain('Reference: abc123abc123abcd');
 await act(async()=>root.render(<GoogleOwnerMessage status="unknown" reference="<secret>"/>));
 expect(mount.textContent).toBe('');
});
