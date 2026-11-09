'use client';
import {useEffect,useState} from 'react';
import SidePanel from './SidePanel';
import styles from './business-brain.module.css';

type Faq={id:string;question:string;answer:string};
const blank={id:'',question:'',answer:''};
export default function BusinessFaqs({slug,onPublished}:{slug:string;onPublished?:()=>void}) {
 const [faqs,setFaqs]=useState<Faq[]>([]),[edit,setEdit]=useState<Faq>(blank),[confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState(''),[query,setQuery]=useState(''),[open,setOpen]=useState(false);
 async function load(){const response=await fetch('/api/owner/faqs?slug='+encodeURIComponent(slug),{cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.error);setFaqs(data.faqs??[]);}
 useEffect(()=>{void load().catch(()=>setNotice('Saved answers could not load. Please refresh this page.')).finally(()=>setLoading(false));},[slug]);
 async function save(method:'POST'|'PATCH'|'DELETE',item=edit){
  setBusy(true);setNotice('');
  try{
   const response=await fetch('/api/owner/faqs',{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...item,confirmed})});
   const data=await response.json();if(!response.ok)throw new Error(data.error??'Could not save the answer.');
   await load();setOpen(false);setEdit(blank);setConfirmed(false);setNotice(method==='DELETE'?'Answer removed.':'Your verified answer is published.');onPublished?.();
  }catch(reason){setNotice(reason instanceof Error?reason.message:'Could not save the answer.');}finally{setBusy(false);}
 }
 function begin(item=blank){setEdit(item);setConfirmed(false);setNotice('');setOpen(true);}
 const filtered=faqs.filter(item=>(item.question+' '+item.answer).toLocaleLowerCase().includes(query.toLocaleLowerCase()));
 return <section className={styles.card}>
  <div className={styles.sectionHeading}><div><h2>Saved customer answers</h2><p className={styles.muted}>Add facts your source is missing, or a policy you want to state clearly. Published answers are available to your AI.</p></div>
   <button className="btn" type="button" onClick={()=>begin()}>+ Add an answer</button></div>
  <div className={styles.search}><label className={styles.srOnly} htmlFor="answer-search">Search saved answers</label><input id="answer-search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search questions, policies or answers…" maxLength={100}/></div>
  {loading?<p role="status" className={styles.muted}>Loading saved answers…</p>:filtered.length?<div className={styles.answerList}>{filtered.map(item=><article key={item.id}>
   <div><strong>{item.question}</strong><p>{item.answer}</p></div><div className={styles.answerActions}>
    <button type="button" disabled={busy} onClick={()=>begin(item)}>Edit</button>
    <button type="button" disabled={busy} onClick={()=>{if(confirm('Remove this published answer?'))void save('DELETE',item);}}>Remove</button>
   </div></article>)}</div>:<div className={styles.emptyState}><h3>{query?'No matching answers':'What do customers often ask?'}</h3><p>{query?'Try a different word.':'Start with shipping, payment, opening hours, contact details or your most common service question.'}</p><button className="btn btn-secondary" type="button" onClick={()=>begin()}>Add your first answer →</button></div>}
  {!open&&notice&&<p role="status" className={styles.inlineNote}>{notice}</p>}
  <SidePanel open={open} onClose={()=>setOpen(false)} title={edit.id?'Edit a customer answer':'Add a customer answer'} description="Write one clear business answer. Your AI can use it naturally in different languages and related questions.">
   <form className={styles.form} onSubmit={event=>{event.preventDefault();void save(edit.id?'PATCH':'POST');}}>
    <label htmlFor="saved-answer-question">Customer question</label><input id="saved-answer-question" required minLength={4} maxLength={250} value={edit.question} placeholder="For example, what are your delivery options?" onChange={event=>{setEdit({...edit,question:event.target.value});setConfirmed(false);}}/>
    <label htmlFor="saved-answer-content">Your verified answer</label><textarea id="saved-answer-content" required rows={6} minLength={2} maxLength={1500} value={edit.answer} placeholder="Include the conditions or limits a customer needs to know." onChange={event=>{setEdit({...edit,answer:event.target.value});setConfirmed(false);}}/>
    <label className={styles.syncApproval}><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>I checked these facts and approve publishing this answer.</label>
    <button className="btn" disabled={busy||!confirmed||edit.question.trim().length<4||edit.answer.trim().length<2}>{busy?'Publishing…':edit.id?'Publish changes':'Publish answer →'}</button>
    {notice&&<p role="status" className={styles.inlineNote}>{notice}</p>}
   </form>
  </SidePanel>
 </section>;
}
