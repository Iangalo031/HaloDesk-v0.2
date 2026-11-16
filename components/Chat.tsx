'use client';
import StockAlertForm from './StockAlertForm';
import CustomerLiveChat from './CustomerLiveChat';
import {liveChatStatuses, type LiveChatStatus} from '@/lib/live-chat-model';
import { useEffect,useRef,useState } from 'react';
import AssistantMessage from './AssistantMessage';
import type {MessageMedia} from '@/lib/product-media';
import {profileForCategory} from '@/lib/receptionist-style';
type Entry={role:'assistant'|'user'|'staff',content:string}&MessageMedia;
type PublicService={name:string;price:string;currency:string;duration_minutes:number};
const chatSessionId=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const stockChatKey=(slug:string)=>'halodesk-stock-chat-'+slug;
function savedStockChat(slug:string):{session:string;expiresAt:number}|null{
  try{
    const key=stockChatKey(slug),raw=localStorage.getItem(key);
    if(!raw)return null;
    const saved=JSON.parse(raw);
    if(typeof saved.session==='string'&&chatSessionId.test(saved.session)&&Number.isFinite(saved.expiresAt)&&saved.expiresAt>Date.now())return saved;
    localStorage.removeItem(key);
  }catch{/* The chat still works when browser storage is restricted. */}
  return null;
}
export default function Chat({slug,name,category,description,services,embedded=false}:{slug:string;name:string;category:string;description:string;services:PublicService[];embedded?:boolean}){
  const retail=profileForCategory(category)==='retail',clinic=profileForCategory(category)==='clinic';
  const welcome:Entry={role:'assistant',content:`Hi! Welcome to ${name}. I can help with ${retail?'products, sizes, colors, and shop policies':services.length?'services, business details, and appointments':'services and business details'}. What would you like to know?`};
  const [messages,setMessages]=useState<Entry[]>([welcome]);
  const [input,setInput]=useState(''),[busy,setBusy]=useState(false),[session,setSession]=useState(''),[mode,setMode]=useState<'ai'|'human'>('ai'),[pending,setPending]=useState<{token:string;values:{service_name:string;date:string;start_time:string;customer_name:string;customer_phone:string}}|null>(null);
  const [supportStatus,setSupportStatus]=useState<LiveChatStatus>('idle');
  const [filipino,setFilipino]=useState(false);
  const [dismissedStock,setDismissedStock]=useState<string[]>([]);
  const [stockOffer,setStockOffer]=useState<{token:string;product:string;variant:string;language:'en'|'fil'}|null>(null);
  const bottom=useRef<HTMLDivElement|null>(null);
  const transcriptRevision=useRef({key:'',revision:''});
  useEffect(()=>{
    const key=`halodesk-session-${slug}`;
    let id=savedStockChat(slug)?.session??'';
    try{
      id=id||sessionStorage.getItem(key)||crypto.randomUUID();
      sessionStorage.setItem(key,id);
    }catch{id=id||crypto.randomUUID();}
    setSession(id);
  },[slug]);
  function rememberStockChat(expiresAt:string){
    const expires=new Date(expiresAt).getTime();
    if(!Number.isFinite(expires)||expires<=Date.now())return;
    try{
      const saved=savedStockChat(slug);
      localStorage.setItem(stockChatKey(slug),JSON.stringify({session,expiresAt:Math.max(expires,saved?.session===session?saved.expiresAt:0)}));
    }catch{/* The original tab still receives the alert. */}
  }
  useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth',block:'end'});},[messages,busy]);
  useEffect(()=>{
    if(!session||busy)return;
    let stopped=false,polling=false;
    async function sync(){
      if(polling||document.visibilityState==='hidden')return;
      polling=true;
      const key=slug+':'+session,cursor=transcriptRevision.current.key===key?transcriptRevision.current.revision:'';
      try{const r=await fetch(`/api/chat/session?slug=${encodeURIComponent(slug)}&session_id=${encodeURIComponent(session)}${cursor?'&revision='+cursor:''}`,{cache:'no-store'});
        if(!r.ok)return;const data=await r.json();if(stopped)return;
        setMode(data.mode==='human'?'human':'ai');
        if(typeof data.revision==='string')transcriptRevision.current={key,revision:data.revision};
        if(!data.unchanged&&Array.isArray(data.messages))setMessages(data.messages.length?data.messages:[welcome]);
      }catch{/* Temporary connection errors should not erase the chat. */}finally{polling=false;}
    }
    void sync();const timer=setInterval(()=>{if(!busy)void sync();},8000);
    return ()=>{stopped=true;clearInterval(timer);};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[session,slug,busy]);
  async function send(value?:string,confirmation?:string){
    const text=(value??input).trim();if(!text||busy||!session)return;
    if(/\b(?:po|ba|paano|pwede|gusto|makausap|totoong|magkano|saan|may|naman|kayo)\b/i.test(text))setFilipino(true);
    setInput('');setBusy(true);setMessages(prev=>[...prev,{role:'user',content:text}]);
    try{const res=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,session_id:session,message:text,booking_confirmation:confirmation,dismissed_stock_products:dismissedStock})});
      const result=await res.json();if(!res.ok)throw new Error(result.error||'Could not connect.');
      if(liveChatStatuses.includes(result.live_chat_status))setSupportStatus(result.live_chat_status);
      setPending(result.pending_booking||null);
      if(result.pending_stock_alert)setStockOffer(result.pending_stock_alert);
      setMode(result.mode==='human'?'human':'ai');
      if(result.reply)setMessages(prev=>[...prev,{role:'assistant',content:result.reply,product_cards:result.product_cards,gallery_cards:result.gallery_cards}]);
    }catch(e){setMessages(prev=>[...prev,{role:'assistant',content:`Sorry, ${e instanceof Error?e.message:'something went wrong'}. Please contact the business directly.`}]);}
    finally{setBusy(false);}
  }
  return <div className={`chat-shell ${embedded?'chat-embedded':''}`}>
    <header className="chat-header"><span className="chat-avatar">✳</span><div><strong>{name}</strong><small><span className="pulse-dot"/> {mode==='human'?'Live staff conversation':'AI receptionist · Available online'}</small></div><span className="chat-header-menu">✦</span></header>
    {!embedded&&<div className="business-summary"><div className="eyebrow">WELCOME TO {category.toUpperCase()}</div><h1>How can we help today?</h1><p>{description}</p><div className="service-tags">{services.slice(0,4).map(s=><button key={s.name} type="button" onClick={()=>send(`Can you tell me about ${s.name}?`)} disabled={busy||!session}>{s.name}</button>)}</div></div>}
    {mode==='human'&&<div className="human-notice">A team member has joined. Your messages go to the business staff, not the AI.</div>}
    <div className="messages" aria-live="polite">{messages.map((msg,i)=><div className={`chat-line ${msg.role==='user'?'from-user':'from-ai'}`} key={i}>{msg.role!=='user'&&<div className="line-avatar">{msg.role==='staff'?'👤':'✳'}</div>}<div className="message-bubble">{msg.role==='staff'&&<strong className="chat-staff-label">Business staff</strong>}{msg.role==='assistant'?<AssistantMessage content={msg.content} products={msg.product_cards} galleries={msg.gallery_cards}/>:msg.content}</div></div>)}
      {busy&&<div className="chat-line from-ai"><div className="line-avatar">✳</div><div className="message-bubble"><div className="typing"><i/><i/><i/></div></div></div>}<div ref={bottom}/></div>
    {pending&&mode==='ai'&&<div className="usage-notice"><strong>Review appointment</strong><p>{pending.values.service_name} · {pending.values.date} · {pending.values.start_time}</p><p>{pending.values.customer_name} · {pending.values.customer_phone}</p><button className="btn" disabled={busy} onClick={()=>void send('Confirm the displayed booking',pending.token)}>Confirm booking</button><button className="btn btn-secondary" disabled={busy} onClick={()=>setPending(null)}>Cancel request</button><small>Nothing is booked until confirmation succeeds. This request expires in 5 minutes.</small></div>}
    {stockOffer&&mode==='ai'&&<StockAlertForm key={stockOffer.token} offer={stockOffer} slug={slug} session={session} onSaved={rememberStockChat}
      onDismiss={()=>{setDismissedStock(v=>[...new Set([...v,stockOffer.product])].slice(-10));setStockOffer(null);}}/>}
    <CustomerLiveChat slug={slug} session={session} mode={mode} status={supportStatus}
      onStatus={status=>{
        setSupportStatus(status);
        if(status!=='idle'&&status!=='active')setMode('ai');
      }} onAgentJoined={()=>{setMode('human');setPending(null);setStockOffer(null);}}
      filipino={filipino} retail={retail} disabled={busy}/>
    <form className="chat-compose" onSubmit={e=>{e.preventDefault();void send();}}><input aria-label="Message" value={input} onChange={e=>setInput(e.target.value)} placeholder={mode==='human'?'Message the team…':retail?'Ask about products, sizes or colors…':services.length?'Ask a question or book an appointment…':'Ask a question about the business…'} maxLength={1600} disabled={busy}/><button type="submit" disabled={busy||!input.trim()||!session} aria-label="Send message">➤</button></form>
    <div className="chat-disclaimer">AI can make mistakes. Confirm important details with the business.{clinic?' Avoid sharing sensitive medical details.':''} <a href="/privacy" target="_blank" rel="noreferrer">Privacy</a></div>
  </div>;
}
