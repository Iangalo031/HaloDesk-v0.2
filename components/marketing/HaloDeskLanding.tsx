'use client';

import { useEffect,useLayoutEffect,useRef,useMemo } from 'react';
import {startMarketingMotion} from './marketing-motion';
import type {MarketingBoot} from '@/lib/marketing-boot';
import {renderAssistantMessage} from '@/lib/chat-message';
import './halodesk-landing.css';
import PublicKnowledgeReview from './PublicKnowledgeReview';
import {landingSocialSignIn,type SocialSignInSettings} from '@/lib/social-sign-in';
import {marketingSections} from '@/lib/marketing-sections';
import BusinessBrainShowcase from './BusinessBrainShowcase';
import LandingDollySurface from './LandingDollySurface';
import {startLandingDolly} from './landing-dolly';
import 'lenis/dist/lenis.css';

/**
 * Approved HaloDesk v12.6 marketing homepage.
 * Visual markup and effects are sourced from the approved landing prototype.
 * Website and file imports use the review workflow; the labeled example stays a sample.
 */
const landingMarkup = "<canvas aria-hidden=\"true\" class=\"tech-grid\" id=\"techGrid\"></canvas>\n<div aria-hidden=\"true\" class=\"grid-softlight\"></div>\n<div aria-hidden=\"true\" class=\"grid-intro-scan\"></div>\n<div class=\"site-shell\">\n<button aria-label=\"Replay intro animation\" class=\"replay-intro\" id=\"replayIntro\" type=\"button\">↻ <span>Replay intro</span></button>\n<header class=\"nav\" data-assemble=\"\" data-assemble-delay=\"0.12\" id=\"top\">\n<a aria-label=\"HaloDesk AI home\" class=\"brand\" href=\"#top\"><span class=\"brand-icon\">✳</span><span>HaloDesk</span><span class=\"ai-pill\">AI</span></a>\n<nav aria-label=\"Main navigation\" class=\"desktop-links\"><a href=\"#urlCard\">Product</a><a href=\"#story\">How it works</a><a href=\"#businessBrain\">Business Brain</a><a href=\"#pricing\">Pricing</a></nav>\n<div class=\"nav-actions\"><a class=\"login\" href=\"#urlCard\">See demo</a><a class=\"nav-sign-in\" href=\"/owner/login\">Sign in</a><a class=\"btn btn-small primary nav-start-free\" href=\"/owner/login\">Start free <span>↗</span></a><button aria-expanded=\"false\" aria-label=\"Open navigation\" class=\"mobile-menu\" id=\"mobileMenu\">☰</button></div>\n</header>\n<div class=\"mobile-links\" hidden=\"\" id=\"mobileLinks\"><a href=\"#urlCard\">Product</a><a href=\"#story\">How it works</a><a href=\"#businessBrain\">Business Brain</a><a href=\"#pricing\">Pricing</a><a href=\"/owner/login\">Sign in / Start free</a></div>\n<main>\n<section aria-labelledby=\"heroTitle\" class=\"hero\">\n<div class=\"hero-content\">\n<div class=\"eyebrow\" data-assemble=\"\" data-assemble-delay=\"0.30\"><span class=\"eyebrow-mark\"></span> AI CHATBOT FOR BUSINESSES</div>\n<h1 data-assemble=\"\" data-assemble-delay=\"0.48\" id=\"heroTitle\">Paste your<br/><span class=\"headline-editorial\">business website.</span><br/><span class=\"subline\">Meet your AI.</span></h1>\n<p class=\"lead\" data-assemble=\"\" data-assemble-delay=\"0.67\">The simplest way to launch your AI receptionist. Enter your website and preview how HaloDesk could answer customers and handle bookings.</p>\n<div class=\"url-action\" data-assemble=\"\" data-assemble-delay=\"0.90\" id=\"urlCard\">\n<label class=\"input-label\" for=\"businessUrl\">Paste your business website</label>\n<form class=\"url-form\" id=\"previewForm\" novalidate=\"\"><span aria-hidden=\"true\" class=\"link-icon\">↗</span><input aria-describedby=\"urlHint\" autocomplete=\"url\" id=\"businessUrl\" inputmode=\"url\" placeholder=\"yourbusiness.com\" type=\"text\"/><button aria-label=\"Generate your AI demo\" class=\"submit-url\" id=\"generateBtn\" type=\"submit\"><span class=\"submit-full\">Try my AI</span><span class=\"submit-arrow\">→</span></button></form>\n<div class=\"url-footer\" id=\"urlHint\"><span class=\"mini-check\">✓</span> Public info sent for AI analysis · Review before use <span class=\"dot\">·</span> <button class=\"example-link\" id=\"exampleBtn\" type=\"button\">Try an example</button></div>\n<div aria-live=\"polite\" class=\"inline-feedback\" hidden=\"\" id=\"analysisFeedback\"><div class=\"pulse-dot\"></div><span id=\"analysisText\">Reading your website…</span><div class=\"tiny-progress\"><span id=\"analysisBar\"></span></div></div>\n<div class=\"ready-strip\" hidden=\"\" id=\"readyStrip\"><div class=\"ready-title\"><span>✓</span> Reviewed AI preview ready</div><div class=\"ready-tags\"><span>Services</span><span>FAQs</span><span>Opening hours</span></div><button id=\"openChatFromReady\" type=\"button\">Try your chatbot <span>↗</span></button></div>\n<div aria-live=\"polite\" class=\"error\" hidden=\"\" id=\"formError\"></div>\n</div>\n<button class=\"secondary-import\" id=\"openFileFromHero\" type=\"button\"><span aria-hidden=\"true\">↥</span> Or upload business files <span aria-hidden=\"true\">↗</span></button>\n<div class=\"trust-points\" data-assemble=\"\" data-assemble-delay=\"1.17\"><span><b>✓</b> No code</span><span><b>✓</b> Made for your business</span><span><b>✓</b> Human handoff</span></div>\n<!-- landing-social-sign-in -->\n</div>\n<div class=\"visual-wrap\" data-assemble=\"\" data-assemble-delay=\"0.64\" id=\"visualWrap\">\n<div class=\"visual-glow\"></div>\n<div aria-hidden=\"true\" class=\"hero-visual\"></div>\n<section aria-label=\"Upload business files to preview AI setup\" class=\"file-hero-panel\" id=\"fileHeroPanel\">\n<div class=\"fh-top\"><span aria-hidden=\"true\" class=\"fh-symbol\">▧</span><div><span class=\"fh-eyebrow\">AN EASIER WAY TO GET STARTED</span><h2>Upload your files.</h2><p>Let AI learn your business.</p></div></div>\n<button aria-label=\"Choose business files to upload\" class=\"fh-drop\" id=\"fileDropTarget\" type=\"button\">\n<span aria-hidden=\"true\" class=\"fh-upicon\">↑</span>\n<strong>Drop files here</strong>\n<span>or click to browse</span>\n<span class=\"fh-types\">PDF <i>·</i> Word <i>·</i> Excel <i>·</i> CSV <i>·</i> Images</span>\n</button>\n<div aria-hidden=\"true\" class=\"fh-flow\"><span>01 Upload</span><b>›</b><span>02 Analyze</span><b>›</b><span>03 Review</span></div>\n<div class=\"fh-bottom\"><span class=\"fh-status-dot\"></span><span id=\"filePanelStatus\">Turn documents into AI knowledge</span></div>\n</section>\n<div aria-hidden=\"true\" class=\"hero-phone\"></div>\n<button aria-label=\"Open HaloDesk chatbot live demo\" class=\"phone-click\" id=\"openChatHotspot\"></button>\n<button class=\"live-flag\" id=\"openChatLive\" type=\"button\"><span class=\"live-dot\"></span> LIVE INTERACTIVE DEMO <span aria-hidden=\"true\">↗</span></button>\n</div>\n<div aria-hidden=\"true\" class=\"hero-bottom\"><div class=\"sweep sweep-a\"></div><div class=\"sweep sweep-b\"></div></div>\n</section>\n<section aria-label=\"Key benefits\" class=\"value-strip\" data-assemble=\"\" data-assemble-delay=\"1.33\"><div><span class=\"value-mark\">01</span> A website is enough to begin.</div><span class=\"value-divider\"></span><div><span class=\"value-mark\">02</span> See your own AI answer.</div><span class=\"value-divider\"></span><div><span class=\"value-mark\">03</span> Step in whenever you want.</div></section>\n<section aria-labelledby=\"storyTitle\" class=\"story\" id=\"story\">\n<div class=\"story-head\" data-scroll-assemble=\"\"><div><div class=\"eyebrow\">THE PRODUCT IN THREE MOMENTS</div><h2 id=\"storyTitle\">Less setup.<br/><span class=\"accent\">More conversations.</span></h2></div><p>Everything unfolds naturally. No complicated configuration before you can see how it works.</p></div>\n<div class=\"chapter-art-shell\" data-scroll-assemble=\"\"><img alt=\"Three cinematic HaloDesk product scenes: website setup, human handoff and AI chat summaries\" class=\"chapter-art\" src=\"/halodesk-marketing/assets/chapters.webp\"/><button aria-label=\"Explore instant website setup\" class=\"art-zone zone-one\" data-chapter=\"setup\"></button><button aria-label=\"Explore human takeover\" class=\"art-zone zone-two\" data-chapter=\"handoff\"></button><button aria-label=\"Explore AI summaries\" class=\"art-zone zone-three\" data-chapter=\"summary\"></button></div>\n<div class=\"chapter-mobile\">\n<button data-chapter=\"setup\"><small>01 — IMPORT</small><strong>Instant setup from your website</strong><span>↗</span></button>\n<button data-chapter=\"handoff\"><small>02 — CONTROL</small><strong>Human takeover when it matters</strong><span>↗</span></button>\n<button data-chapter=\"summary\"><small>03 — CLARITY</small><strong>AI summaries after every chat</strong><span>↗</span></button>\n</div>\n<div aria-live=\"polite\" class=\"chapter-detail\" data-scroll-assemble=\"\" id=\"chapterDetail\" role=\"status\"><div><span class=\"detail-kicker\" id=\"detailKicker\">01 / INSTANT SETUP</span><h3 id=\"detailTitle\">One URL. A business-aware AI.</h3><p id=\"detailDescription\">Your public website information becomes the starting point for an AI receptionist. Review what it found before using it with customers.</p></div><button class=\"btn detail-btn\" id=\"detailAction\">Try the setup <span>↗</span></button></div>\n</section>\n<section aria-labelledby=\"pricingTitle\" class=\"pricing-section\" id=\"pricing\">\n<div aria-hidden=\"true\" class=\"pricing-decoration pricing-decoration-one\"></div>\n<div aria-hidden=\"true\" class=\"pricing-decoration pricing-decoration-two\"></div>\n<div class=\"pricing-header\" data-scroll-assemble=\"\">\n<div class=\"pricing-copy\">\n<div class=\"eyebrow\">SIMPLE, FLEXIBLE PRICING</div>\n<h2 id=\"pricingTitle\">Start free.<br/><span>Grow on your terms.</span></h2>\n<p>Experience your business AI first. Upgrade when you're ready for more conversations and automation.</p>\n</div>\n<div class=\"billing-area\">\n<span class=\"billing-label\">BILLING</span>\n<div aria-label=\"Choose monthly or annual billing\" class=\"billing-switch\" role=\"group\">\n<button aria-pressed=\"true\" class=\"is-active\" data-billing=\"monthly\" type=\"button\">Monthly</button>\n<button aria-pressed=\"false\" data-billing=\"annual\" type=\"button\">Yearly</button>\n</div>\n<span class=\"billing-caption\" id=\"billingCaption\">Illustrative prices — no checkout</span>\n</div>\n</div>\n<div class=\"plans\">\n<article class=\"plan-card\" data-scroll-assemble=\"\">\n<div class=\"plan-heading\"><span>01 / EXPLORE</span><h3>Free</h3></div>\n<p class=\"plan-description\">See how HaloDesk fits your business.</p>\n<div class=\"plan-price\"><span class=\"price-number\" data-annual=\"0\" data-monthly=\"0\">$0</span><span class=\"price-period\">/ month</span></div>\n<div class=\"plan-billing-detail\">Free to explore</div>\n<div class=\"plan-rule\"></div>\n<ul class=\"plan-features\"><li>30 AI conversations</li><li>Website-to-AI preview</li><li>One business workspace</li></ul>\n<a class=\"plan-button\" href=\"/owner/login\">Try HaloDesk free <span>↗</span></a>\n</article>\n<article class=\"plan-card plan-featured\" data-scroll-assemble=\"\">\n<div aria-hidden=\"true\" class=\"plan-ribbon\"></div>\n<div class=\"plan-heading\"><span>02 / BUILD</span><h3>Growth</h3></div>\n<p class=\"plan-description\">Your everyday AI front desk.</p>\n<div class=\"plan-price\"><span class=\"price-number\" data-annual=\"39\" data-monthly=\"49\">$49</span><span class=\"price-period\">/ month</span></div>\n<div class=\"plan-billing-detail\">Monthly billing</div>\n<div class=\"plan-rule\"></div>\n<ul class=\"plan-features\"><li>1,200 AI conversations / month</li><li>Booking requests &amp; human takeover</li><li>AI summaries &amp; knowledge review</li></ul>\n<button class=\"plan-button\" data-focus-url=\"\" type=\"button\">Experience Growth <span>↗</span></button>\n</article>\n<article class=\"plan-card\" data-scroll-assemble=\"\">\n<div class=\"plan-heading\"><span>03 / SCALE</span><h3>Scale</h3></div>\n<p class=\"plan-description\">More conversations. More teamwork.</p>\n<div class=\"plan-price\"><span class=\"price-number\" data-annual=\"109\" data-monthly=\"129\">$129</span><span class=\"price-period\">/ month</span></div>\n<div class=\"plan-billing-detail\">Monthly billing</div>\n<div class=\"plan-rule\"></div>\n<ul class=\"plan-features\"><li>5,000 AI conversations / month</li><li>Team workflows &amp; notifications</li><li>Priority support</li></ul>\n<button class=\"plan-button\" data-focus-url=\"\" type=\"button\">Explore Scale <span>↗</span></button>\n</article>\n</div>\n<p class=\"pricing-disclaimer\">Prototype pricing for design review only. Plans, quotas, and rates are not finalized; no billing or checkout is connected.</p>\n</section>\n<section class=\"final-cta\" data-scroll-assemble=\"\" id=\"footer\"><div class=\"eyebrow\">TRY IT FOR YOURSELF</div><h2>See what HaloDesk could do<br/>for your business.</h2><button class=\"btn primary\" data-focus-url=\"\">Paste your website <span>↗</span></button><small>Private website and file preview. Review facts before use. Billing stays disabled.</small></section>\n</main>\n<footer class=\"hd-portal-footer\" aria-label=\"HaloDesk portal links\">\n  <span>HaloDesk AI · Your business, reviewed knowledge</span>\n  <div><a href=\"/owner/login\">Owner portal</a><a href=\"/login\">Admin login</a><a href=\"/privacy\">Privacy</a><a href=\"/data-deletion\">Data deletion</a></div>\n</footer>\n</div>\n<input accept=\".pdf,.docx,.xlsx,.csv,.txt,.json,.png,.jpg,.jpeg,.webp\" hidden=\"\" id=\"businessFileInput\" multiple=\"\" type=\"file\"/>\n<div class=\"import-backdrop\" hidden=\"\" id=\"importBackdrop\"></div>\n<section aria-labelledby=\"importDrawerTitle\" aria-modal=\"true\" class=\"import-drawer\" hidden=\"\" id=\"importDrawer\" role=\"dialog\">\n<header class=\"import-head\"><div><span class=\"fh-eyebrow\">BUSINESS KNOWLEDGE</span><h2 id=\"importDrawerTitle\">Import your files</h2><p>Upload your menus, price lists, documents, or images.</p></div><button aria-label=\"Close file importer\" id=\"closeImportDrawer\" type=\"button\">×</button></header>\n<div aria-label=\"Browse or drop files\" class=\"import-zone\" id=\"importDropZone\" role=\"button\" tabindex=\"0\"><div class=\"import-zone-icon\">↑</div><strong>Drop your files here</strong><span>PDF · DOCX · XLSX · CSV · TXT · JPG / PNG / WebP</span><button id=\"browseFiles\" type=\"button\">Browse files</button></div>\n<div aria-live=\"polite\" class=\"import-results\" id=\"importResults\"><p class=\"import-placeholder\">Choose one document (2 MB) or up to three images (2.5 MB each, 5.5 MB total).</p></div>\n<div id=\"knowledgeReviewRoot\"></div>\n<p class=\"import-disclaimer\">Your selected business content is sent to the configured AI for analysis. Submit only information you may use; avoid private customer records. Review before use. Nothing is published automatically.</p>\n</section>\n<div class=\"demo-backdrop\" hidden=\"\" id=\"demoBackdrop\"></div>\n<section aria-labelledby=\"demoTitle\" aria-modal=\"true\" class=\"demo-drawer\" hidden=\"\" id=\"demoDrawer\" role=\"dialog\">\n<header class=\"drawer-head\"><div class=\"drawer-brand\"><span class=\"brand-icon\">✳</span><div><strong id=\"demoTitle\">HaloDesk AI</strong><span class=\"drawer-status\" id=\"demoStatus\"><i></i> Your preview assistant</span></div></div><button aria-label=\"Close chatbot demo\" class=\"close-drawer\" id=\"closeDrawer\">×</button></header>\n<div class=\"drawer-context\"><span class=\"context-label\" id=\"demoBusiness\">Example dental studio</span><span class=\"context-dot\">·</span><span>Sample knowledge</span></div>\n<div aria-live=\"polite\" class=\"drawer-messages\" id=\"messages\"></div>\n<div class=\"quick-actions\" id=\"quickActions\"></div>\n<div class=\"drawer-footer\"><form id=\"chatForm\"><input aria-label=\"Customer message\" autocomplete=\"off\" id=\"chatMessage\" placeholder=\"Ask a question as a customer…\"/><button aria-label=\"Send chat message\" type=\"submit\">➤</button></form><div class=\"drawer-options\"><button id=\"takeoverBtn\">Human takeover</button><button id=\"summaryBtn\">Finish &amp; summarize</button></div></div>\n<div class=\"summary-overlay\" hidden=\"\" id=\"summaryOverlay\"><div class=\"summary-header\"><span>✳ AI CONVERSATION SUMMARY</span><button aria-label=\"Close summary\" id=\"closeSummary\">×</button></div><h3>Conversation at a glance.</h3><div id=\"summaryDetails\"></div><button class=\"btn primary\" id=\"startAgain\">Start another conversation ↗</button><p>Summary of this preview conversation. No real booking or staff handoff occurs here.</p></div>\n</section>";

export default function HaloDeskLanding({googleEnabled=false,facebookEnabled=false,signupEnabled=false}:Partial<SocialSignInSettings>={}) {
  const markup=useMemo(()=>landingMarkup.replace('<!-- landing-social-sign-in -->',landingSocialSignIn({googleEnabled,facebookEnabled,signupEnabled})),[googleEnabled,facebookEnabled,signupEnabled]);
  const sections=useMemo(()=>marketingSections(markup),[markup]);
  const island=(html:string)=><div style={{display:'contents'}} dangerouslySetInnerHTML={{__html:html}}/>;
  const root=useRef<HTMLDivElement>(null);
  const interactionsReady=useRef(false),pendingSubmit=useRef<HTMLFormElement|null>(null);
  useLayoutEffect(()=>{const boot=(window as Window&{__haloDeskMarketingBoot?:MarketingBoot}).__haloDeskMarketingBoot;if(boot)boot.ready=false;if(root.current)return startMarketingMotion(root.current);},[]);
  useEffect(()=>{if(root.current)return startLandingDolly(root.current);},[]);
  useEffect(() => {
    window.HaloDeskMessageRenderer=renderAssistantMessage;
    let cancelled = false;
    const loadedScripts: HTMLScriptElement[] = [];
    const sources = [
      '/halodesk-marketing/app.js',
      '/halodesk-marketing/file-import.js',
    ];
    async function initialize() {
      // Decorative motion starts with the React layout effect, independently of these features.
      for (const src of sources) {
        if (cancelled) return;
        try {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.async = false;
            script.dataset.halodeskMarketing = 'true';
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Unable to load ' + src));
            loadedScripts.push(script);
            document.body.appendChild(script);
          });
        } catch (error) {
          console.error('HaloDesk marketing initialization:', error);
          const feedback=root.current?.querySelector<HTMLElement>('#formError');
          if(feedback){feedback.hidden=false;feedback.textContent='HaloDesk controls could not load. Refresh this page and try again.';}
          return;
        }
      }
      if(cancelled)return;
      interactionsReady.current=true;
      const boot=(window as Window&{__haloDeskMarketingBoot?:MarketingBoot}).__haloDeskMarketingBoot;
      if(boot)boot.ready=true;
      const queued=boot?.pending||pendingSubmit.current;pendingSubmit.current=null;if(boot)boot.pending=null;
      if(queued?.isConnected){const feedback=root.current?.querySelector<HTMLElement>('#formError');if(feedback)feedback.hidden=true;queued.requestSubmit();}
    }
    void initialize();
    return () => {
      cancelled = true;
      interactionsReady.current=false;pendingSubmit.current=null;
      const boot=(window as Window&{__haloDeskMarketingBoot?:MarketingBoot}).__haloDeskMarketingBoot;if(boot){boot.ready=false;boot.pending=null;}
      // Restore scrolling when navigating away while a preview drawer is open.
      document.body.style.overflow = '';
      document.body.classList.remove('grid-playing');
      (window as any).haloDeskAppCleanup?.();
      (window as any).haloDeskImportCleanup?.();
      loadedScripts.forEach((script) => script.remove());
    };
  }, []);
  return (
    <>
    <div
      ref={root}
      id="hd-marketing"
      onSubmitCapture={event=>{
        if(interactionsReady.current)return;
        const form=event.target;
        if(form instanceof HTMLFormElement&&form.id==='previewForm'){
          event.preventDefault();event.stopPropagation();
          pendingSubmit.current=form;
          const feedback=root.current?.querySelector<HTMLElement>('#formError');
          if(feedback){feedback.hidden=false;feedback.textContent='Preparing HaloDesk…';}
        }
      }}
      data-type="jakarta"
    >
      {island(sections.background)}
      <div className="site-shell">
        {island(sections.navigation)}
        <main>
          {island(sections.hero)}
          <BusinessBrainShowcase/>
          <LandingDollySurface name="story">{island(sections.story)}</LandingDollySurface>
          <LandingDollySurface name="pricing-and-next-step">{island(sections.closing)}</LandingDollySurface>
        </main>
        {island(sections.footer)}
      </div>
      {island(sections.overlays)}
    </div>
    <PublicKnowledgeReview/>
    </>
  );
}
