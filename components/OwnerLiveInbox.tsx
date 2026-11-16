'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import AssistantMessage from './AssistantMessage';
import type {MessageMedia} from '@/lib/product-media';
type Session={session_id:string;last_id:number;last_role:string;preview:string;latest_at:string;last_customer_at:string|null;mode:'ai'|'human';unread_count:number;channel?:string|null};
type Message={id:string;role:'user'|'assistant'|'staff';content:string;delivery_status?:string;delivery_error?:string;media_status?:string}&MessageMedia;
const photoDelivery:Record<string,string>={sent:'Photos accepted by Meta',sending:'Sending photos',failed:'Photos could not be delivered. The text includes the gallery or product link.',delivery_unknown:'Photo delivery is unconfirmed'};
export default function OwnerLiveInbox({slug,compact=false,view='ai'}:{slug:string;compact?:boolean;view?:'ai'|'manual'}){
 const [sessions,setSessions]=useState<Session[]>([]),[selected,setSelected]=useState(''),[messages,setMessages]=useState<Message[]>([]),[mode,setMode]=useState<'ai'|'human'>('ai'),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[channel,setChannel]=useState<{provider:string;display_name:string}|null>(null);
 const readOnly = view === 'ai';
 const selectedRef=useRef('');selectedRef.current=selected;
 const transcriptRevision=useRef({key:'',revision:''});
 const refresh=useCallback(async()=>{
  try{const r=await fetch(`/api/owner/inbox?slug=${encodeURIComponent(slug)}&view=${view}`,{cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.error);const items:Session[]=j.sessions||[];setSessions(items);
   if(!selectedRef.current&&items.length)setSelected(items[0].session_id);
  }catch(e){setNotice(e instanceof Error?e.message:'Could not reach inbox.');}
 },[slug,view]);
 const loadThread=useCallback(async()=>{
  if(!selected)return;
  const key=slug+':'+selected,cursor=transcriptRevision.current.key===key?transcriptRevision.current.revision:'';
  try{const r=await fetch(`/api/owner/conversations?slug=${encodeURIComponent(slug)}&session_id=${encodeURIComponent(selected)}${cursor?'&revision='+cursor:''}`,{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error);if(selectedRef.current!==selected)return;setChannel(j.channel||null);if(!j.unchanged)setMessages(j.messages||[]);setMode(j.mode==='human'?'human':'ai');
   if(typeof j.revision==='string')transcriptRevision.current={key,revision:j.revision};
   const entry=sessions.find(s=>s.session_id===selected);
   if(entry&&Number(entry.unread_count)>0){await fetch('/api/owner/inbox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,session_id:selected})});}
  }catch(e){setNotice(e instanceof Error?e.message:'Could not load thread.');}
 },[slug,selected,sessions]);
 const loadRef=useRef(loadThread);loadRef.current=loadThread;
 useEffect(()=>{const timer=setInterval(()=>{if(document.visibilityState==='visible')void loadRef.current();},6000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{void refresh();const t=setInterval(()=>{if(document.visibilityState==='visible')void refresh();},4000);return()=>clearInterval(t);},[refresh]);
 // Only reload when a selected thread or message identifier changes, not on every parent render.
 const lastId=sessions.find(s=>s.session_id===selected)?.last_id;
 useEffect(()=>{void loadThread();},[selected,lastId]); // intentional: refresh on new messages
 async function action(which:'takeover'|'release'|'reply'){
  if(!selected)return;setBusy(true);setNotice('');
  try{const r=await fetch('/api/owner/conversations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,session_id:selected,action:which,content:draft})});const j=await r.json();if(!r.ok)throw Error(j.error);if(which==='reply'){setDraft('');if(j.delivery==='queued')setNotice('Reply queued for delivery. Check its delivery status below.');}await refresh();await loadThread();}
  catch(e){setNotice(e instanceof Error?e.message:'Action failed.');}finally{setBusy(false);}
 }
 const active=sessions.filter(s=>s.last_customer_at&&Date.now()-new Date(s.last_customer_at).getTime()<10*60*1000).length;
 const unread=sessions.reduce((sum,s)=>sum+Number(s.unread_count||0),0);
 return <section className={`settings-card v4-inbox ${compact?'v4-inbox-compact':''}`}>
 <div className="v4-inbox-header"><div><h2>{readOnly ? 'AI chat history' : 'Manual and channel chats'}</h2><p>{readOnly ? 'Review answers and open any conversation to save a follow-up.' : 'Reply to previous staff conversations or on a connected channel.'}</p></div><div className="v4-inbox-stats"><span>{active} active (10 min)</span><span>{unread} unread</span></div></div>
 <div className={`v4-inbox-layout${compact?'':' v4-inbox-workspace'}`}><aside className="v4-inbox-list" aria-label="Customer conversations">
  {sessions.length? sessions.slice(0,compact?20:80).map(s=><button key={s.session_id} className={`v4-session ${selected===s.session_id?'selected':''}`} onClick={()=>setSelected(s.session_id)} type="button">
   <span className="v4-session-top"><strong>{s.channel?`${s.channel} · `:''}{s.mode==='human'?'👤 Staff chat':'✦ AI chat'}</strong>{s.unread_count>0&&<em>{s.unread_count} new</em>}</span>
   <small>{String(s.preview||'').slice(0,90)}</small><span className="v4-session-bottom"><span>{s.last_customer_at&&Date.now()-new Date(s.last_customer_at).getTime()<600000?'● Customer active':'Recent conversation'}</span><time>{new Date(s.latest_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time></span>
  </button>):<p className="v4-empty">No customer conversations yet. Open your public chatbot to start a test.</p>}
 </aside><div className="v4-inbox-chat">
  <header className="v4-inbox-chatbar"><span><strong>{selected?(channel?`${channel.display_name} · ${channel.provider}`:'Selected customer chat'):'Choose a conversation'}</strong><small>Mode: {mode==='human'?'Human receptionist':'AI receptionist'}</small></span>
   {selected&&!readOnly&&<span className="v4-inbox-actions">{mode==='ai'?<button type="button" disabled={busy} className="btn" onClick={()=>void action('takeover')}>Take over</button>:<button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>void action('release')}>Return to AI</button>}</span>}
  </header>
  <div className="v4-messages" aria-live="polite">{messages.map(m=><div key={m.id} className={`v4-msg ${m.role==='user'?'customer':'agent'}`}><small>{m.role==='user'?'Customer':m.role==='staff'?'Your team':'AI receptionist'}</small>{m.role==='assistant'?<AssistantMessage content={m.content} products={m.product_cards} galleries={m.gallery_cards}/>:<p>{m.content}</p>}{m.delivery_status&&<small role="status">Delivery: {m.delivery_status==='sent'?'Accepted by Meta':m.delivery_status.replace(/_/g,' ')}{m.delivery_error?' · '+m.delivery_error:''}</small>}{m.media_status&&photoDelivery[m.media_status]&&<small role="status">{photoDelivery[m.media_status]}</small>}</div>)}{!selected&&<p className="v4-empty">Your incoming customer messages will appear here.</p>}</div>
  {!readOnly && <><form className="v4-reply" onSubmit={e=>{e.preventDefault();void action('reply');}}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder={selected?'Reply to customer directly…':'Select a customer conversation'} maxLength={1600} disabled={!selected||busy} aria-label="Write your reply"/><button className="btn" disabled={!selected||!draft.trim()||busy}>Send</button></form>
  <p className="v4-inbox-help">Sending a human reply automatically pauses AI for that conversation.</p></>}
 </div>
 {!compact&&<aside className="v4-inbox-details" aria-label="Conversation details">
  <h3>Conversation details</h3>
  {selected?<><p>{mode==='human'?'Your team is handling this chat.':'The AI receptionist is handling this chat.'}</p><Link className="table-link" href={`/owner/${slug}/conversations/${selected}`}>Open transcript and summary ↗</Link></>:<p>Select a conversation to review its transcript and summary.</p>}
 </aside>}
 </div>{notice&&<p className="v4-warning" role="status">{notice}</p>}
 {compact&&<p style={{marginTop:12}}><Link className="table-link" href={`/owner/${slug}/conversations`}>Open full conversations page ↗</Link></p>}
 </section>;
}
