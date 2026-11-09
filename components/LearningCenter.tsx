'use client';
import {useEffect,useState} from 'react';
import styles from './business-brain.module.css';
type Candidate={id:string;topic_key:string;question:string;answer:string;risk:'low'|'high';status:string;confidence:number;evidence_count:number};
type Activity={action:string;actor:string;detail:string;created_at:string};
export default function LearningCenter({slug}:{slug:string}){
 const [autoApprove,setAutoApprove]=useState(false);
 const [enabled,setEnabled]=useState(false),[candidates,setCandidates]=useState<Candidate[]>([]),[audit,setAudit]=useState<Activity[]>([]),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[editing,setEditing]=useState(''),[editedQuestion,setEditedQuestion]=useState(''),[editedAnswer,setEditedAnswer]=useState('');
 async function refresh(){try{const r=await fetch(`/api/owner/learning?slug=${encodeURIComponent(slug)}`,{cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error);setEnabled(!!j.enabled);setAutoApprove(j.auto_approve===true);setCandidates(j.candidates||[]);setAudit(j.audit||[]);}catch(e){setStatus(e instanceof Error?e.message:'Unable to load learning settings.');}}
 useEffect(()=>{void refresh();},[slug]);
 async function send(action:string,id?:string){if(action==='forget'&&!confirm('Forget this candidate and remove its exact matching learned FAQ if present?'))return;setBusy(true);setStatus('');try{
  const r=await fetch('/api/owner/learning',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,action,id,question:editedQuestion,answer:editedAnswer})});const j=await r.json();if(!r.ok)throw Error(j.error);await refresh();setEditing('');setStatus('Learning settings updated.');
 }catch(e){setStatus(e instanceof Error?e.message:'Action failed');}finally{setBusy(false);}}
 return <section className={styles.card+' v42-learning'}><div className="v42-panel-heading"><div><h2>Review staff answer suggestions</h2><p>Optionally turn your team’s new replies into reusable answer suggestions. Past conversations are not imported.</p></div>
  <label className="v42-switch"><input type="checkbox" checked={enabled} disabled={busy} onChange={e=>void send(e.target.checked?'enable':'disable')}/><span>{enabled?'Collecting suggestions':'Collect suggestions'}</span></label></div>
  <p className="v4-fineprint">AI/customer replies are never evidence. {autoApprove?'This installation allows eligible low-risk suggestions to publish automatically. Disable collection to stop new suggestions.':'Review and approve each suggestion before it is published.'} Prices, medical answers, appointment policies, and business hours always need owner confirmation.</p>
  {candidates.length?<div className="v42-candidates">{candidates.slice(0,12).map(item=><div className="v42-candidate" key={item.id}><div className="v42-row"><strong>{item.question}</strong><span className="v42-pill">{item.status==='approved'?'Approved':item.status==='rejected'?'Rejected':'Needs review'}</span></div><p>{item.answer}</p><details><summary>Review evidence</summary><small>{item.evidence_count} distinct staff chat sessions · {item.risk==='high'?'Owner review required':'Low-risk suggestion'}</small></details><div className="v42-actions">
   {item.status!=='approved'&&item.status!=='rejected'&&<><button type="button" disabled={busy} onClick={()=>void send('approve',item.id)}>Approve</button><button type="button" disabled={busy} onClick={()=>{setEditing(editing===item.id?'':item.id);setEditedQuestion(item.question);setEditedAnswer(item.answer);}}>Edit &amp; approve</button></>}
   {item.status!=='rejected'&&<button type="button" disabled={busy} onClick={()=>void send('reject',item.id)}>Reject</button>}
   <button type="button" disabled={busy} onClick={()=>void send('forget',item.id)}>Forget</button>
  </div>{editing===item.id&&<div className="v42-edit"><label>Correct question<input value={editedQuestion} maxLength={250} onChange={e=>setEditedQuestion(e.target.value)}/></label><label>Correct answer<textarea rows={3} maxLength={1500} value={editedAnswer} onChange={e=>setEditedAnswer(e.target.value)}/></label><button type="button" disabled={busy||editedQuestion.trim().length<4||editedAnswer.trim().length<2} onClick={()=>void send('edit',item.id)}>Save verified answer</button></div>}</div>)}</div>:<div className="v42-empty">No staff suggestions yet. If you want them, enable collection and reply to new customer conversations from the inbox. You can add a verified answer directly in Saved answers anytime.</div>}
  <details><summary>Learning activity history</summary>{audit.length?<ul>{audit.map((a,i)=><li key={i}>{new Date(a.created_at).toLocaleString()}: {a.action} — {a.detail}</li>)}</ul>:<p>No learning actions yet.</p>}</details>
  {status&&<p className="v4-fineprint" role="status">{status}</p>}
 </section>;
}
