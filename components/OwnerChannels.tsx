'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import styles from './owner-channels.module.css';
type Provider='messenger'|'instagram'|'whatsapp';
type Channel={id:string;provider:Provider;external_id:string;display_name:string;expires_at:string;subscribed:boolean;auto_reply:boolean};
type Status={channels:Channel[];readiness:{configured:boolean;messenger:boolean;instagram:boolean;whatsapp:boolean};events:{provider:Provider;display_name:string;status:string;error:string;created_at:string}[];failures:{provider:Provider;error:string}[];messengerCalendar?:{hours:boolean;service:boolean;staff:boolean}};
type Signup={state:string;appId:string;version:string;configId:string};
type MetaSDK={init:(settings:Record<string,unknown>)=>void;login:(callback:(response:{authResponse?:{code?:string}})=>void,options:Record<string,unknown>)=>void};
declare global{interface Window{FB?:MetaSDK}}
const deliveryLabels:Record<string,string>={queued:'Queued',sending:'Sending',sent:'Accepted by Meta',failed:'Failed',delivery_unknown:'Unconfirmed — check the channel'};
const labels:Record<Provider,string>={messenger:'Facebook Messenger',instagram:'Instagram',whatsapp:'WhatsApp Business'};
let sdkPromise:Promise<void>|undefined;
function loadSDK(){
 if(window.FB)return Promise.resolve();
 if(!sdkPromise)sdkPromise=new Promise<void>((resolve,reject)=>{const script=document.createElement('script');script.src='https://connect.facebook.net/en_US/sdk.js';script.async=true;script.crossOrigin='anonymous';script.onload=()=>resolve();script.onerror=()=>{sdkPromise=undefined;script.remove();reject(Error('Meta could not load. Check your connection and allow the Meta login popup.'));};document.head.append(script);});
 return sdkPromise;
}
export default function OwnerChannels({slug,authorized,error}:{slug:string;authorized?:string;error?:string}){
 const [status,setStatus]=useState<Status|null>(null),[notice,setNotice]=useState(error?'Meta did not grant all required permissions. Authorize the channel again.':''),[busy,setBusy]=useState(''),[reviewed,setReviewed]=useState(false),[assets,setAssets]=useState<{provider:'messenger'|'instagram';items:{id:string;name:string}[]}|null>(null),[selection,setSelection]=useState(''),[signup,setSignup]=useState<Signup|null>(null),[pin,setPin]=useState(''),[register,setRegister]=useState(false);
 const active=useRef(false),cleanup=useRef<()=>void>(()=>{});
 const refresh=useCallback(async()=>{const r=await fetch('/api/owner/channels?slug='+encodeURIComponent(slug),{cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error||'Could not load channels.');setStatus(data);},[slug]);
 useEffect(()=>{void refresh().catch(e=>setNotice(e.message));const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh().catch(()=>{});},10000);return()=>{clearInterval(timer);cleanup.current();};},[refresh]);
 async function request(path:string,body:Record<string,unknown>,method='POST'){
  const r=await fetch(path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...body})});const data=await r.json();if(!r.ok)throw Error(data.error||'The request could not finish.');return data;
 }
 async function listAssets(provider:'messenger'|'instagram'){
  setBusy(provider);setNotice('');
  try{const r=await fetch(`/api/owner/channels?slug=${encodeURIComponent(slug)}&action=assets&provider=${provider}`,{cache:'no-store'});const data=await r.json();if(!r.ok)throw Error(data.error);setAssets({provider,items:data.assets});setSelection(data.assets[0]?.id||'');if(!data.assets.length)setNotice('No authorized Pages were returned. Use Authorize with Meta and choose your business Page.');}catch(e){setNotice(e instanceof Error?e.message:'Could not load accounts.');}finally{setBusy('');}
 }
 useEffect(()=>{if(authorized==='messenger'||authorized==='instagram')void listAssets(authorized);},[authorized]);
 async function mutate(body:Record<string,unknown>,method='POST'){
  setBusy('save');setNotice('');
  try{await request('/api/owner/channels',body,method);setAssets(null);await refresh();setNotice(method==='DELETE'?'Channel disconnected.':method==='PATCH'?'Reply setting updated.':'Account connected. Review the business information, then enable AI replies.');}catch(e){setNotice(e instanceof Error?e.message:'Could not save.');}finally{setBusy('');}
 }
 async function prepareWhatsApp(){
  setBusy('whatsapp');setNotice('');
  try{const settings=await request('/api/owner/channels/whatsapp',{action:'start'});await loadSDK();if(!window.FB)throw Error('Meta login did not load.');window.FB.init({appId:settings.appId,version:settings.version,cookie:false,xfbml:false});setSignup(settings);}catch(e){setNotice(e instanceof Error?e.message:'WhatsApp setup failed.');}finally{setBusy('');}
 }
 function launchWhatsApp(){
  if(!signup||!window.FB||active.current)return;active.current=true;setBusy('whatsapp');setNotice('');
  let settled=false,codeTimer:ReturnType<typeof setTimeout>|undefined;let code='',ids:{wabaId:string;phoneId:string;coexistence:boolean}|null=null,saving=false;
  const timer=setTimeout(()=>finish('Meta signup timed out. You can start again.'),180000);
  function finish(message?:string){if(settled)return;settled=true;clearTimeout(timer);clearTimeout(codeTimer);window.removeEventListener('message',onMessage);active.current=false;setBusy('');setSignup(null);setPin('');if(message)setNotice(message);}
  cleanup.current=()=>{settled=true;clearTimeout(timer);clearTimeout(codeTimer);window.removeEventListener('message',onMessage);active.current=false;};
  async function complete(){if(settled||!code||!ids||saving)return;saving=true;try{await request('/api/owner/channels/whatsapp',{action:'finish',state:signup!.state,code,...ids,pin:register?pin:''});await refresh();finish('WhatsApp connected. Send a test message after enabling replies to confirm delivery.');}catch(e){finish(e instanceof Error?e.message:'Could not finish connecting WhatsApp.');}}
  function onMessage(event:MessageEvent){
   if(!['https://www.facebook.com','https://web.facebook.com','https://business.facebook.com'].includes(event.origin)||!active.current||settled)return;
   try{const payload=typeof event.data==='string'?JSON.parse(event.data):event.data;if(payload?.type!=='WA_EMBEDDED_SIGNUP')return;
    if(payload.event==='FINISH'||payload.event==='FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'){
     const data=payload.data||{},wabaId=data.waba_id||data.messaging_account_ids?.[0]||data.waba_ids?.[0],phoneId=data.phone_number_id;
     if(!/^\d{1,40}$/.test(String(wabaId||''))||!/^\d{1,40}$/.test(String(phoneId||''))){finish('Meta did not return a selected phone number. Complete phone verification in WhatsApp Manager, then reconnect.');return;}
     ids={wabaId:String(wabaId),phoneId:String(phoneId),coexistence:payload.event==='FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'||data.is_on_biz_app===true};void complete();
    }else if(payload.event==='CANCEL')finish('WhatsApp signup was canceled.');else if(payload.event==='ERROR')finish('Meta could not complete signup. Check the selected WhatsApp account and try again.');
   }catch{/* Ignore unrelated or malformed postMessages. */}
  }
  window.addEventListener('message',onMessage);
  window.FB.login(response=>{if(settled||!active.current)return;code=response.authResponse?.code||'';if(!code){finish('Meta signup was canceled or returned no authorization.');return;}void complete();codeTimer=setTimeout(()=>{if(!settled&&active.current&&!ids)finish('Meta returned authorization without a selected phone. Complete phone setup and reconnect.');},8000);},{config_id:signup.configId,response_type:'code',override_default_response_type:true,auth_type:'rerequest',extras:{setup:{}}});
 }
 return <div className={styles.page}>
  <section className={styles.intro}><div><span className={styles.eyebrow}>CONNECT YOUR RECEPTIONIST</span><h2>One business brain. Your customer channels.</h2><p>Review your business information and test the web chatbot first. Then connect an account and explicitly enable its replies. A connected account alone does not switch the AI on.</p></div><div className={styles.steps}><Link href={`/owner/${slug}/brain`}>1. Review business information ↗</Link><Link href={`/b/${slug}`} target="_blank" rel="noopener">2. Test your AI receptionist ↗</Link><span>3. Connect and enable a channel</span></div></section>
  {notice&&<p className={styles.notice} role="status">{notice}</p>}
  {!status?<p>Loading your channels…</p>:<>
   {!status.readiness.configured&&<p className={styles.notice}>Channel setup is pending on this HaloDesk installation. Your administrator needs to configure the Meta app and webhook before connections can open.</p>}
   <div className={styles.grid}>{(['messenger','instagram','whatsapp'] as Provider[]).map(provider=><section className={styles.card} key={provider}>
    <div className={styles.cardHead}><span className={`${styles.icon} ${styles[provider]}`} aria-hidden="true">{provider==='messenger'?'↗':provider==='instagram'?'◎':'◉'}</span><span className={styles.pill}>{status.channels.some(c=>c.provider===provider)?'Connected':status.readiness[provider]?'Ready to connect':'Setup pending'}</span></div>
    <h3>{labels[provider]}</h3><p>{provider==='messenger'?'Reply to people who message your Facebook Page.':provider==='instagram'?'Connect a professional Instagram account linked to your Facebook Page.':'Connect your WhatsApp Business account through Meta Embedded Signup.'}</p>
    {provider==='whatsapp'?<><label className={styles.check}><input type="checkbox" checked={register} onChange={e=>setRegister(e.target.checked)}/>Register a newly verified Cloud API number</label>{register&&<label className={styles.pin}>Your 6-digit registration PIN<input type="password" value={pin} maxLength={6} inputMode="numeric" autoComplete="off" onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/></label>}<button className="btn btn-secondary" disabled={!!busy||!status.readiness.whatsapp||register&&pin.length!==6} onClick={()=>signup?launchWhatsApp():void prepareWhatsApp()}>{busy==='whatsapp'?'Connecting…':signup?'Continue with Meta →':'Prepare WhatsApp connection'}</button></>:<><form action="/api/auth/facebook/start" method="post"><input type="hidden" name="intent" value="channels"/><input type="hidden" name="provider" value={provider}/><input type="hidden" name="slug" value={slug}/><button className="btn btn-secondary" disabled={!!busy||!status.readiness[provider]}>Continue with Facebook</button></form><button className={styles.textButton} disabled={!!busy||!status.readiness[provider]} onClick={()=>void listAssets(provider)}>Already authorized? Choose your Page</button></>}
    {status.channels.filter(c=>c.provider===provider).map(channel=><div className={styles.connected} key={channel.id}><strong>{channel.display_name}</strong><small>{new Date(channel.expires_at)<=new Date()?'Access expired — reconnect':channel.auto_reply?'AI replies are on':'AI replies are off'}</small><div className={styles.channelActions}><button disabled={!!busy||!channel.auto_reply&&!reviewed} onClick={()=>void mutate({id:channel.id,enabled:!channel.auto_reply,reviewed},'PATCH')}>{channel.auto_reply?'Pause AI':'Enable AI replies'}</button><button disabled={!!busy} onClick={()=>void mutate({id:channel.id},'DELETE')}>Disconnect</button></div></div>)}
    {provider==='messenger'&&status.channels.some(channel=>channel.provider==='messenger')&&status.messengerCalendar&&
      <div className={styles.connected}>
        <strong>Appointment calendar</strong>
        {status.messengerCalendar.hours&&status.messengerCalendar.service&&status.messengerCalendar.staff
          ?<small>Ready to check available times and offer booking reviews.</small>
          :<small>Add missing calendar details.{' '}
            {!status.messengerCalendar.hours&&<Link className="table-link" href={`/owner/${slug}/settings#hours`}>Confirm business hours. </Link>}
            {!status.messengerCalendar.service&&<Link className="table-link" href={`/owner/${slug}/settings#services`}>Add a bookable service. </Link>}
            {!status.messengerCalendar.staff&&<Link className="table-link" href={`/owner/${slug}/staff`}>Set staff hours.</Link>}
          </small>}
      </div>}
   </section>)}</div>
   {assets&&<section className={styles.selector}><h3>Choose your {assets.provider==='instagram'?'linked Facebook Page':'Facebook Page'}</h3><p>{assets.provider==='instagram'?'HaloDesk will verify the professional Instagram account linked to the selected Page.':'Only Pages returned by your authorization are listed.'}</p><label htmlFor="channel-account">Business Page</label><select id="channel-account" value={selection} onChange={e=>setSelection(e.target.value)}><option value="">Choose an account</option>{assets.items.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select><button className="btn" disabled={!selection||!!busy} onClick={()=>void mutate({provider:assets.provider,pageId:selection})}>Connect selected account</button></section>}
   <label className={`${styles.check} ${styles.review}`}><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/><span>I reviewed my business information and tested the chatbot. Enable AI replies only when I choose it for a channel.</span></label>
   <section className={styles.activity}><div><h3>Check your first message</h3><p>After connecting, message the business account from a customer account. AI conversations appear in <Link href={`/owner/${slug}/conversations`}>AI Chats</Link>. Requests to speak to a person appear in <Link href={`/owner/${slug}/live-chat`}>Live Chat</Link>.</p></div>{status.events.length?<ul>{status.events.map((event,i)=><li key={i}><strong>{labels[event.provider]} · {event.display_name}</strong><span>{deliveryLabels[event.status]||event.status}{event.error?' · '+event.error:''}</span></li>)}</ul>:<p>No outgoing channel messages yet.</p>}{status.failures.map((failure,i)=><p className={styles.notice} key={i}>{labels[failure.provider]}: {failure.error}</p>)}</section>
   <p className={styles.footnote}>If Facebook says the connection is unavailable for your account, contact the HaloDesk team; public access may still need Meta approval. Instagram requires a professional account. WhatsApp uses the Business Platform. Meta may require app permissions and business approval before external customers can connect. Replies here support customer-initiated conversations within 24 hours; phone calls, group chats, and proactive campaigns are outside this connection flow.</p>
  </>}
 </div>;
}
