(() => {
  window.haloDeskAppCleanup?.();
  const controller=new AbortController();window.haloDeskAppCleanup=()=>controller.abort();
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  async function requestPreview(path, options, fallback) {
    let response;
    try {
      response = await fetch(path, options);
    } catch {
      throw Error('Could not reach HaloDesk. Check your connection and try again.');
    }
    const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim() ?? '';
    const data = /^application\/(?:json|[\w.+-]+\+json)$/i.test(contentType)
      ? await response.json().catch(() => null)
      : null;
    if (response.ok && data && typeof data === 'object' && !Array.isArray(data)) return data;
    if (!response.ok && typeof data?.error === 'string' && data.error.trim()) {
      const error = Error(data.error);
      error.code = data.code;
      error.status = response.status;
      throw error;
    }
    if ([408, 504].includes(response.status)) {
      throw Object.assign(Error('HaloDesk took too long to respond. Please try again.'), {code:'PREVIEW_TIMEOUT'});
    }
    if (response.status === 429) throw Object.assign(Error('The preview request limit was reached. Please try again later.'), {status:429});
    if (response.status === 413) throw Error('The preview request was too large. Choose a smaller file and try again.');
    if (response.status >= 500) throw Error('HaloDesk is temporarily unavailable. Please try again in a moment.');
    if (response.ok) throw Error('HaloDesk returned an unexpected response. Refresh the page and try again.');
    throw Error(fallback);
  }
  const scenarios = {
    dental:{name:'Willow Dental Studio',intro:'Hi! Welcome to Willow Dental Studio. I can help with our services, business hours and appointment requests.',qs:['How much is a cleaning?','Are you open Saturday?','Can I book a visit?'],answers:[{re:/clean|prophylaxis|price|cost/i,text:'Dental cleaning starts at $75 in this example. Exact treatment prices can depend on an assessment.',topic:'Service pricing',action:'Offer a consultation if needed'},{re:/hours|open|saturday|sunday|today/i,text:'Our sample opening hours are Monday–Saturday, 9 AM–6 PM. Sunday is closed.',topic:'Opening hours',action:'No action needed'},{re:/book|appointment|visit|tomorrow|schedule/i,text:'I can help request an appointment. Choose one of the example times below:',topic:'Appointment request',action:'Staff should confirm the requested time',slots:true}]},
    salon:{name:'Aura Hair Studio',intro:'Hello! Welcome to Aura Hair Studio. Ask about hair services, prices or appointments.',qs:['How much is a haircut?','Are you open today?','Can I book hair color?'],answers:[{re:/haircut|price|cost/i,text:'A haircut starts at $25 in this example. Exact prices vary by service.',topic:'Salon pricing',action:'No action needed'},{re:/hours|open|today|sunday|saturday/i,text:'Our example salon is open daily, 10 AM–8 PM.',topic:'Opening hours',action:'No action needed'},{re:/book|appointment|color|schedule/i,text:'We can take a booking request for color services. Choose an example time:',topic:'Appointment request',action:'Staff should confirm the request',slots:true}]},
    auto:{name:'Northline Auto Care',intro:'Hi! Welcome to Northline Auto Care. I can help with services, inspections and appointments.',qs:['How much is diagnostics?','Are you open Saturday?','Can I book a service?'],answers:[{re:/diagnos|price|cost|oil/i,text:'Diagnostics start at $45 in this example. A final repair estimate may require inspection.',topic:'Service pricing',action:'Offer inspection if requested'},{re:/hours|open|saturday|sunday/i,text:'Our example hours are Monday–Saturday, 8 AM–5 PM. Sunday is closed.',topic:'Opening hours',action:'No action needed'},{re:/book|service|appointment|tomorrow/i,text:'Sure! I can help request a service appointment. Here are example times:',topic:'Appointment request',action:'Staff should confirm the requested time',slots:true}]}
  };
  const marketingEvent=stage=>document.dispatchEvent(new CustomEvent('halodesk:marketing',{detail:{stage}}));
  const state={scenario:'dental',messages:[],human:false,requestedSlot:null,lastTopic:'General inquiry',lastAction:'None',preview:null,busy:false,mode:'sample',testMode:{enabled:false,active:false}};
  function ownerSignInLink(text, newTab){
    const link=document.createElement('a');
    link.className='example-link';
    link.href='/owner/login';
    link.textContent=text;
    if(newTab){link.target='_blank';link.rel='noopener noreferrer';}
    return link;
  }
  const testControl=document.createElement('div');
  testControl.className='preview-test-mode';
  testControl.hidden=true;
  const testSignIn=ownerSignInLink('Test mode ↗',true);
  const testStatus=document.createElement('span');
  testStatus.setAttribute('aria-live','polite');
  testControl.append(testSignIn,testStatus);
  $('#urlHint').after(testControl);
  controller.signal.addEventListener('abort',()=>testControl.remove(),{once:true});
  let testStatusRequest=0;
  async function refreshTestMode(){
    const request=++testStatusRequest;
    try{
      const info=await requestPreview('/api/preview/test-mode',{cache:'no-store',signal:controller.signal},'Test mode status is unavailable.');
      if(controller.signal.aborted||request!==testStatusRequest)return;
      const enabled=info.enabled===true,active=enabled&&info.active===true;
      const becameActive=active&&!state.testMode.active;
      state.testMode={enabled,active};
      testControl.hidden=!enabled;
      testControl.classList.toggle('is-active',active);
      testSignIn.hidden=active;
      testStatus.textContent=active?'Test mode active · Invited owner':'Sign in as an invited owner, then return to this tab.';
      $('#generateBtn .submit-full').textContent=active?'Test my AI':'Try my AI';
      $('#generateBtn').setAttribute('aria-label',active?'Run an owner test scan':'Generate your AI demo');
      const error=$('#formError');
      if(becameActive&&['PREVIEW_GUEST_SCAN_LIMIT','PREVIEW_OWNER_REQUIRED'].includes(error.dataset.previewError))error.hidden=true;
    }catch{/* An unavailable status check should leave the preview form usable. */}
  }
  void refreshTestMode();
  listen(window,'focus',()=>{if(state.testMode.enabled)void refreshTestMode();});
  function getScenario(){return scenarios[state.scenario];}
  function addMessage(role,content,links,products,galleries){
    const el=document.createElement('div');el.className='message '+role;el.textContent=content;
    if(role==='ai'&&window.HaloDeskMessageRenderer)window.HaloDeskMessageRenderer(el,content,links,products,galleries);
    else if(role==='ai'&&Array.isArray(links))for(const link of links.slice(0,4)){
      if(typeof link?.label!=='string'||typeof link.url!=='string')continue;
      try{
        const url=new URL(link.url);
        if(!['https:','http:'].includes(url.protocol)||url.username||url.password)continue;
        const a=document.createElement('a');a.className='message-link';a.href=url.href;a.textContent=link.label;a.target='_blank';a.rel='noopener noreferrer';el.append(a);
      }catch{}
    }
    $('#messages').append(el);state.messages.push({role,text:content});$('#messages').scrollTop=$('#messages').scrollHeight;
  }
  function status(text){$('#demoStatus').textContent=text;}
  const previewLabel=()=>state.preview?.test_mode?'Test mode':'AI';
  function resetChat(){state.messages=[];state.human=false;$('#messages').replaceChildren();$('#summaryOverlay').hidden=true;$('#quickActions').replaceChildren();
    const real=state.mode==='reviewed';$('#savePreviewBtn').hidden=!real;$('#demoBusiness').textContent=real?(state.preview.draft.business.name||'Your business'):'Example business';
    const category=real&&state.preview.receptionist_profile_label;
    $('.drawer-context span:last-child').textContent=real?(category?'Reviewed knowledge · '+category:'Reviewed knowledge'):'Scripted example';status(real?previewLabel()+' · Reviewed private preview':'Sample demo · Fictional business');
    $('#takeoverBtn').textContent=real?'About human takeover':'Human takeover';
    addMessage('ai',real?'Hi! Ask me about the products, services, or policies you reviewed.':getScenario().intro);
    const questions=real?(state.preview.suggested_questions??['What can you tell me about this business?']):getScenario().qs;
    for(const q of questions){const btn=document.createElement('button');btn.textContent=q;listen(btn,'click',()=>send(q));$('#quickActions').append(btn);}
  }
  async function send(text){const q=(text??$('#chatMessage').value).trim();if(!q||state.busy)return;addMessage('user',q);$('#chatMessage').value='';
    if(state.mode!=='reviewed'){const found=getScenario().answers.find(a=>a.re.test(q));addMessage('ai',found?found.text:'This is a fictional sample. Import your website or files for a real AI preview.');return;}
    state.busy=true;$('#chatForm button').disabled=true;status('AI is finding reviewed facts…');
    try{const data=await requestPreview('/api/preview/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:q})},'Reply unavailable. Please try again.');addMessage('ai',data.reply,data.links,data.product_cards,data.gallery_cards);marketingEvent('preview_answer_received');status(`${previewLabel()} · ${data.remaining} preview messages left`);}
    catch(e){addMessage('system',e.message||'Reply unavailable.');status(e.code==='PREVIEW_SESSION_LIMIT'?previewLabel()+' · 0 preview messages left':'Preview needs attention');}finally{state.busy=false;$('#chatForm button').disabled=false;}
  }
  function openDemo(){if(state.mode==='unreviewed'){if(state.preview)window.HaloDeskPreview.review(state.preview);else{$('#formError').textContent='Complete a website or file import first.';$('#formError').hidden=false;}return;}if(!state.messages.length)resetChat();$('#demoBackdrop').hidden=false;$('#demoDrawer').hidden=false;document.body.style.overflow='hidden';$('#chatMessage').focus();}
  function closeDemo(){if($('#savePreviewDialog').open)$('#savePreviewDialog').close();document.body.style.overflow='';$('#demoDrawer').hidden=true;$('#demoBackdrop').hidden=true;$('#summaryOverlay').hidden=true;$('#openChatLive').focus();}
  listen($('#openChatHotspot'),'click',openDemo);listen($('#openChatLive'),'click',openDemo);listen($('#openChatFromReady'),'click',openDemo);listen($('#closeDrawer'),'click',closeDemo);listen($('#demoBackdrop'),'click',closeDemo);
  listen($('#savePreviewBtn'),'click',()=>{marketingEvent('preview_save_opened');$('#savePreviewDialog').showModal();});listen($('#closeSavePreview'),'click',()=>$('#savePreviewDialog').close());
  listen(document,'keydown',e=>{if($('#savePreviewDialog').open)return;if(e.key==='Escape'&&!$('#demoDrawer').hidden)closeDemo();});listen($('#chatForm'),'submit',e=>{e.preventDefault();send();});
  listen($('#takeoverBtn'),'click',()=>{if(state.mode==='reviewed'){addMessage('system','No staff member is contacted in this private preview. For live customers, use Human takeover in your owner inbox.');return;}state.human=!state.human;status('Simulated human takeover · Example');addMessage('system','This demonstrates the handoff control. No real person has joined.');});
  async function openSummary(){if(state.busy)return;const wrap=$('#summaryDetails');wrap.replaceChildren();$('#summaryOverlay').hidden=false;
    if(state.mode==='reviewed'){state.busy=true;wrap.textContent='Summarizing this conversation…';try{const data=await requestPreview('/api/preview/summary',{method:'POST'},'Summary unavailable. Please try again.');wrap.replaceChildren();for(const [key,value] of Object.entries(data.summary)){const d=document.createElement('div'),b=document.createElement('strong'),v=document.createElement('span');b.textContent=key.replaceAll('_',' ');v.textContent=value;d.append(b,v);wrap.append(d);}}catch(e){wrap.textContent=e.message;}finally{state.busy=false;}}
    else{wrap.textContent='Scripted example conversation. No real booking or staff action occurred.';}
  }
  listen($('#summaryBtn'),'click',openSummary);listen($('#closeSummary'),'click',()=>$('#summaryOverlay').hidden=true);listen($('#startAgain'),'click',async()=>{if(state.mode==='reviewed'){try{await requestPreview('/api/preview/chat',{method:'DELETE'},'Could not restart this preview. Please try again.');}catch(e){$('#summaryDetails').textContent=e.message;return;}}resetChat();});
  function facebookLink(raw){try{const url=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw),host=url.hostname.toLowerCase().replace(/\.$/,'');if(url.username||url.password||url.port||!['facebook.com','facebook.net','fb.com','fb.me','fb.watch'].some(d=>host===d||host.endsWith('.'+d)))return '';url.hostname=host;url.search='';url.hash='';return url.toString();}catch{return '';}}
  function facebookConnectionPrompt(url){state.mode='unreviewed';state.preview=null;state.messages=[];$('#readyStrip').hidden=true;$('#facebookOwnerSetup')?.remove();const error=$('#formError');error.hidden=false;error.textContent='Connect your Facebook Page first. Facebook will verify your owner sign-in and let you choose which Page to authorize. You will review the information before using it. ';
    const connect=document.createElement('a');connect.className='example-link';connect.href='/connect/facebook?source='+encodeURIComponent(url);connect.textContent='Connect Facebook Page';const upload=document.createElement('button');upload.type='button';upload.className='example-link';upload.textContent='Upload files instead';listen(upload,'click',()=>document.dispatchEvent(new CustomEvent('halodesk:open-import')));error.append(connect,document.createTextNode(' · '),upload);
  }
  async function resumePreviousPreview(){
    if(state.busy)return;
    if(state.preview){openDemo();return;}
    state.busy=true;
    try{
      const previous=await requestPreview('/api/preview',{cache:'no-store'},'Could not reopen the previous preview.');
      if(!previous.reviewed){window.HaloDeskPreview.review(previous);return;}
      state.preview=previous;state.mode='reviewed';state.messages=[];$('#readyStrip').hidden=false;openDemo();
    }catch(e){$('#formError').textContent=e.message;}
    finally{state.busy=false;}
  }
  window.HaloDeskPreview={
    request:requestPreview,
    review(data){state.preview=data;state.mode=data.reviewed?'reviewed':'unreviewed';document.dispatchEvent(new CustomEvent('halodesk:open-import'));document.dispatchEvent(new CustomEvent('halodesk:review',{detail:data}));},
    async analyze(payload){if(state.busy)return;if(!(payload instanceof FormData)&&facebookLink(payload.url)){facebookConnectionPrompt(facebookLink(payload.url));return;}state.busy=true;marketingEvent('preview_started');$('#formError').hidden=true;$('#analysisFeedback').hidden=false;$('#analysisText').textContent='Reading public business information and extracting facts…';$('#analysisBar').style.width='45%';$('#generateBtn').disabled=true;
      try{
        const files=payload instanceof FormData;
        const data=await requestPreview('/api/preview',{
          method:'POST',
          headers:files?undefined:{'Content-Type':'application/json'},
          body:files?payload:JSON.stringify({...payload,consent:true,...(state.testMode.active?{test_mode:true}:{})}),
        },'Could not analyze this source. Please try again.');
        $('#facebookOwnerSetup')?.remove();$('#readyStrip').hidden=true;state.messages=[];this.review(data);
      }
      catch(e){const error=$('#formError');error.textContent=e.message;error.dataset.previewError=e.code??'';error.hidden=false;
        const signInAvailable=['PREVIEW_OWNER_REQUIRED','PREVIEW_GUEST_SCAN_LIMIT'].includes(e.code);
        if(e.code==='FACEBOOK_CONNECTION_REQUIRED'){const connect=document.createElement('a');connect.className='example-link';connect.href='/connect/facebook';connect.textContent='Connect Facebook Page';error.append(document.createTextNode(' '),connect);}if(!(payload instanceof FormData)&&['FACEBOOK_CONNECTION_REQUIRED','WEBSITE_UNAVAILABLE','MARKETPLACE_CATALOG_REQUIRED','PREVIEW_TIMEOUT'].includes(e.code)){const button=document.createElement('button');button.type='button';button.className='example-link';button.textContent='Upload screenshots or files';listen(button,'click',()=>document.dispatchEvent(new CustomEvent('halodesk:open-import')));error.append(document.createTextNode(' '),button);}
        else if(signInAvailable){const text=state.testMode.enabled?'Open Test mode ↗':e.code==='PREVIEW_GUEST_SCAN_LIMIT'?'Sign in as an invited owner':'Sign in to HaloDesk';error.append(document.createTextNode(' '),ownerSignInLink(text,state.testMode.enabled));}
        else if(['PREVIEW_DISABLED','PREVIEW_NOT_CONFIGURED','PREVIEW_BETA_REQUIRED'].includes(e.code)){const button=document.createElement('button');button.type='button';button.className='example-link';button.textContent='Try an example';listen(button,'click',()=>$('#exampleBtn').click());error.append(document.createTextNode(' '),button);}
        if(e.status===429){const resume=document.createElement('button');resume.type='button';resume.className='example-link';resume.textContent='Resume previous preview';listen(resume,'click',resumePreviousPreview);error.append(document.createTextNode(' '),resume);}
        if(state.testMode.active&&['PREVIEW_OWNER_REQUIRED','PREVIEW_BETA_REQUIRED','PREVIEW_TEST_DISABLED'].includes(e.code))void refreshTestMode();
        document.dispatchEvent(new CustomEvent('halodesk:import-error',{detail:{message:e.message,signIn:signInAvailable}}));}
      finally{state.busy=false;$('#analysisFeedback').hidden=true;$('#generateBtn').disabled=false;}
    }
  };
  listen(document,'halodesk:approved',e=>{marketingEvent('preview_reviewed');state.preview=e.detail;state.mode='reviewed';state.messages=[];$('#readyStrip').hidden=false;if(e.detail.source_provider==='facebook'&&!$('#facebookOwnerSetup')){const setup=document.createElement('a');setup.id='facebookOwnerSetup';setup.href='/owner/facebook';setup.className='example-link';setup.textContent='Continue owner setup ↗';$('#readyStrip').append(setup);}document.dispatchEvent(new CustomEvent('halodesk:close-import'));openDemo();});
  listen($('#previewForm'),'submit',e=>{e.preventDefault();const url=$('#businessUrl').value.trim();if(!url){$('#formError').textContent='Enter your business website or upload a file.';$('#formError').hidden=false;return;}window.HaloDeskPreview.analyze({url});});
  listen($('#exampleBtn'),'click',()=>{state.mode='sample';state.preview=null;state.messages=[];$('#readyStrip').hidden=true;openDemo();});
  $$('[data-focus-url]').forEach(b=>listen(b,'click',()=>{document.querySelector('.hero').scrollIntoView({behavior:'smooth'});setTimeout(()=>$('#businessUrl').focus(),300);}));
  const detail={setup:{number:'01 / INSTANT SETUP',title:'One URL. A business-aware AI.',desc:'Start with your website. Review the details before publishing.',label:'Try the setup'},handoff:{number:'02 / HUMAN TAKEOVER',title:'A human, one click away.',desc:'Take over a live chat, reply with context, and return to AI when ready.',label:'Try a takeover'},summary:{number:'03 / AI SUMMARIES',title:'The whole conversation, in seconds.',desc:'See the request, outcome and next step without reading the full transcript.',label:'See a summary'}};let activeChapter='setup';function selectChapter(key){activeChapter=key;const d=detail[key];$('#detailKicker').textContent=d.number;$('#detailTitle').textContent=d.title;$('#detailDescription').textContent=d.desc;$('#detailAction').firstChild.textContent=d.label+' ';$('#chapterDetail').animate([{opacity:.55,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:230});}$$('[data-chapter]').forEach(b=>listen(b,'click',()=>selectChapter(b.dataset.chapter)));listen($('#detailAction'),'click',()=>{if(activeChapter==='setup'){$('[data-focus-url]').click();return;}openDemo();if(activeChapter==='handoff')$('#takeoverBtn').click();if(activeChapter==='summary')openSummary();});
  listen($('#mobileMenu'),'click',()=>{const next=$('#mobileLinks').hidden;$('#mobileLinks').hidden=!next;$('#mobileMenu').setAttribute('aria-expanded',String(next));});$$('#mobileLinks a').forEach(a=>listen(a,'click',()=>{$('#mobileLinks').hidden=true;$('#mobileMenu').setAttribute('aria-expanded','false');}));

  listen(document,'halodesk:import-ready',async()=>{const params=new URLSearchParams(location.search);if(params.get('upload')==='1'){document.dispatchEvent(new CustomEvent('halodesk:open-import'));return;}if(params.get('review')!=='facebook')return;
    try{const data=await requestPreview('/api/preview',{cache:'no-store'},'Sign in to the owner account that imported this Page.');window.HaloDeskPreview.review(data);}catch(e){$('#formError').textContent=e.message;$('#formError').hidden=false;}
  });

  // Typography switcher is a prototype comparison aid, not part of the final marketing UI.
  $$('[data-type-choice]').forEach(button => listen(button,'click', () => {
    $('#hd-marketing').dataset.type = button.dataset.typeChoice;
    $$('[data-type-choice]').forEach(item => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-pressed', String(active));
    });
  }));

  // Pricing is a design-only preview; these amounts are illustrative, not active checkout rates.
  const priceToggles = document.querySelectorAll('[data-billing]');
  priceToggles.forEach(button => listen(button,'click', () => {
    const period = button.dataset.billing;
    priceToggles.forEach(b => {
      const active = b === button;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('.price-number').forEach(price => {
      price.textContent = '$' + price.dataset[period];
    });
    document.querySelectorAll('.plan-billing-detail').forEach((detail, i) => {
      detail.textContent = i === 0 ? 'Free to explore' : period === 'monthly' ? 'Monthly billing' : 'Billed annually';
    });
    document.getElementById('billingCaption').textContent = period === 'monthly' ? 'Illustrative prices — no checkout' : 'Yearly plan — monthly equivalent shown';
  }));
})();
