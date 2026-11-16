// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {renderToStaticMarkup} from 'react-dom/server';
import HaloDeskLanding from '@/components/marketing/HaloDeskLanding';
import BusinessBrainOverview from '@/components/marketing/BusinessBrainOverview';
import LandingProductDemo from '@/components/marketing/LandingProductDemo';

let root:Root,mount:HTMLDivElement;
beforeEach(()=>{vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);vi.stubGlobal('fetch',vi.fn());vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));mount=document.createElement('div');document.body.append(mount);root=createRoot(mount);});
afterEach(()=>{act(()=>root.unmount());document.body.replaceChildren();vi.unstubAllGlobals();});

it('provides one website form, working section destinations and an optional product tour',()=>{
  mount.innerHTML=renderToStaticMarkup(<HaloDeskLanding googleEnabled facebookEnabled signupEnabled/>);
  expect(mount.querySelectorAll('#previewForm')).toHaveLength(1);
  expect(mount.querySelector('.hero .landing-account')).toBeNull();
  expect(mount.querySelector('.nav-start-free')?.getAttribute('href')).toBe('#urlCard');
  for(const link of mount.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))expect(mount.querySelector(link.getAttribute('href')!)).not.toBeNull();
  const tour=mount.querySelector<HTMLDetailsElement>('details:has(#productTour)')!;expect(tour.open).toBe(false);
  expect(mount.querySelector('#businessBrain')).toBeNull();expect(mount.querySelector('#businessBrainOverview')).not.toBeNull();
});

it('labels pilot and planned pricing and gives visitors a working free-preview action',()=>{
  mount.innerHTML=renderToStaticMarkup(<HaloDeskLanding/>);
  expect(mount.querySelector('.price-number')).toBeNull();expect(mount.querySelector('a[href="/login"]')).toBeNull();
  const plans = mount.querySelector('#plans')!;
  expect(plans.textContent).toContain('$19');
  expect(plans.textContent).toContain('Proposed pilot');
  expect(plans.textContent).toContain('Separate Sales and Support queues (planned)');
  expect(plans.querySelector('a')?.getAttribute('href')).toBe('#urlCard');
  expect(mount.querySelectorAll('#faq details')).toHaveLength(5);expect([...mount.querySelectorAll<HTMLDetailsElement>('#faq details')].every(el=>!el.open)).toBe(true);
  expect(mount.querySelector('footer #replayIntro')).not.toBeNull();
  expect(mount.querySelector('.hero #urlHint')?.textContent).toContain('Public info sent for AI analysis');
});

it('lets visitors inspect a clearly labeled sample without making an AI or website request',async()=>{
  await act(async()=>root.render(<LandingProductDemo tour={<p>Product tour</p>}/>));
  expect(mount.textContent).toContain('Scripted sample · Fictional salon');expect(mount.textContent).toContain('A haircut starts at $25.');
  const buttons=[...mount.querySelectorAll<HTMLButtonElement>('button')];
  await act(async()=>buttons.find(el=>el.textContent==='Opening hours')!.click());
  expect(mount.textContent).toContain('10 AM to 8 PM');expect(mount.querySelectorAll('button[aria-pressed=true]')).toHaveLength(1);
  expect(mount.textContent).toContain('Use your website for a real AI preview.');expect(fetch).not.toHaveBeenCalled();
});

it('connects the selected benefit to its actual brain area without mounting the full walkthrough',async()=>{
  await act(async()=>root.render(<BusinessBrainOverview/>));
  const benefits=[...mount.querySelectorAll<HTMLButtonElement>('[aria-label="Explore Business Brain benefits"] button[aria-pressed]')];
  expect(mount.querySelector('[data-active=true]')?.getAttribute('data-zone')).toBe('sources');
  await act(async()=>benefits[1].click());expect(mount.querySelector('[data-active=true]')?.getAttribute('data-zone')).toBe('team');
  await act(async()=>benefits[2].click());expect(mount.querySelector('[data-active=true]')?.getAttribute('data-zone')).toBe('updates');
  expect(mount.querySelectorAll('[data-active=true]')).toHaveLength(1);expect(mount.querySelector('[data-brain-runway]')).toBeNull();expect(fetch).not.toHaveBeenCalled();
});

it('opens the complete walkthrough only on request and removes it when closed',async()=>{
  await act(async()=>root.render(<BusinessBrainOverview/>));
  const toggle=mount.querySelector<HTMLButtonElement>('[aria-controls=brainWalkthrough]')!;
  await act(async()=>toggle.click());await vi.waitFor(()=>expect(mount.querySelector('#businessBrain')).not.toBeNull());
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  await act(async()=>toggle.click());expect(mount.querySelector('#businessBrain')).toBeNull();expect(toggle.getAttribute('aria-expanded')).toBe('false');expect(fetch).not.toHaveBeenCalled();
});
