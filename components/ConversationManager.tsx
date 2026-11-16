'use client';
import LiveChatFollowUpForm from './LiveChatFollowUpForm';
import AssistantMessage from './AssistantMessage';
import type {MessageMedia} from '@/lib/product-media';
import { useCallback,useEffect,useState } from 'react';
type Entry={id:string;role:'user'|'assistant'|'staff';content:string}&MessageMedia;
export default function ConversationManager({slug,session,allowStaffReply=false}:{slug:string;session:string;allowStaffReply?:boolean}){
  const [entries,setEntries]=useState<Entry[]>([]),[mode,setMode]=useState<'ai'|'human'>('ai'),[draft,setDraft]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[summary,setSummary]=useState<Record<string,string>|null>(null);
  const [followUp,setFollowUp]=useState(false);
  const load=useCallback(async()=>{
    try{const r=await fetch(`/api/owner/conversations?slug=${encodeURIComponent(slug)}&session_id=${encodeURIComponent(session)}`,{cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.error);setEntries(j.messages||[]);setMode(j.mode==='human'?'human':'ai');}catch(e){setNotice(e instanceof Error?e.message:'Connection interrupted.');}
  },[slug,session]);
  useEffect(()=>{void load();const timer=setInterval(()=>void load(),6000);return()=>clearInterval(timer);},[load]);
  async function act(action:'takeover'|'release'|'reply'){
    setBusy(true);setNotice('Saving…');
    try{const r=await fetch('/api/owner/conversations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,session_id:session,action,content:draft})});const j=await r.json();if(!r.ok)throw new Error(j.error);if(action==='reply')setDraft('');setNotice(action==='release'?'AI resumed.':action==='takeover'?'Human takeover enabled.':'Reply sent.');await load();}
    catch(e){setNotice(e instanceof Error?e.message:'Unable to send.');}finally{setBusy(false);}
  }
  return <section className="v3-panel"><div className="v3-between"><div><div className="eyebrow">CONVERSATION HISTORY</div><h2>Conversation</h2><p>{mode==='human'?'Human takeover active — AI responses paused':'AI is responding to this customer'}</p></div><div className="v3-inline">{allowStaffReply&&(mode==='ai'?<button className="btn btn-primary" onClick={()=>void act('takeover')} disabled={busy}>Take over</button>:<button className="btn btn-secondary" onClick={()=>void act('release')} disabled={busy}>Return to AI</button>)}<button className="btn btn-secondary" type="button" onClick={()=>void load()}>Refresh</button></div></div>
    <div className="transcript-list">{entries.map(e=><div className={`transcript-item ${e.role!=='user'?'ai':''}`} key={e.id}><strong>{e.role==='assistant'?'AI Receptionist':e.role==='staff'?'Business staff':'Customer'}</strong>{e.role==='assistant'?<AssistantMessage content={e.content} products={e.product_cards} galleries={e.gallery_cards}/>:<p>{e.content}</p>}</div>)}</div>
    {allowStaffReply&&mode==='human'&&<form className="v3-form" onSubmit={e=>{e.preventDefault();void act('reply');}}><label>Reply as business staff<textarea value={draft} maxLength={1600} rows={3} onChange={e=>setDraft(e.target.value)} placeholder="Type your response…"/></label><button className="btn btn-primary" disabled={busy||!draft.trim()}>Send reply</button></form>}
    <button className="btn btn-secondary" type="button" disabled={busy} onClick={async()=>{setBusy(true);setNotice('');try{const r=await fetch('/api/owner/summaries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,session_id:session})});const data=await r.json();if(!r.ok)throw Error(data.error);setSummary(data.summary);}catch(e){setNotice(e instanceof Error?e.message:'Summary unavailable.');}finally{setBusy(false);}}}>Summarize conversation</button>
    <button className="btn btn-secondary" type="button" onClick={()=>setFollowUp(value=>!value)}>Mark for follow-up</button>
    {followUp&&<LiveChatFollowUpForm slug={slug} session={session} initialKind="quote"
      onCancel={()=>setFollowUp(false)} onSaved={()=>{setFollowUp(false);setNotice('Saved to Follow-ups.');}}/>}
    {summary&&<div className="usage-notice"><strong>AI conversation summary · verify against transcript</strong>{Object.entries(summary).map(([k,v])=><p key={k}><strong>{k.replaceAll('_',' ')}:</strong> {v}</p>)}</div>}
    {notice&&<p role="status" className="v3-status">{notice}</p>}
  </section>;
}
