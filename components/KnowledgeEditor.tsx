'use client';
import type {ImportDraft} from '@/lib/import-draft';
export default function KnowledgeEditor({draft,onChange,disabled=false}:{draft:ImportDraft;onChange:(draft:ImportDraft)=>void;disabled?:boolean}){
 function edit(fn:(copy:ImportDraft)=>void){const copy=structuredClone(draft);fn(copy);onChange(copy);}
 const text=(value:string|null|undefined)=>value||'';
 return <fieldset className="knowledge-editor" disabled={disabled}><legend>Review business knowledge</legend>
  <p>Check each detail against your source. Clear anything uncertain. Missing values remain unknown.</p>
  <label>Business name<input value={text(draft.business.name)} maxLength={100} onChange={e=>edit(d=>{d.business.name=e.target.value||null;})}/></label>
  <label>Description<textarea rows={3} maxLength={1000} value={text(draft.business.description)} onChange={e=>edit(d=>{d.business.description=e.target.value||null;})}/></label>
  <div className="knowledge-columns"><label>Opening time<input type="time" value={text(draft.business.open_time)} onChange={e=>edit(d=>{d.business.open_time=e.target.value||null;})}/></label><label>Closing time<input type="time" value={text(draft.business.close_time)} onChange={e=>edit(d=>{d.business.close_time=e.target.value||null;})}/></label></div>
  <div className="knowledge-days" role="group" aria-label="Opening days">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day,i)=><label key={day}><input type="checkbox" checked={draft.business.open_days.includes(i+1)} onChange={e=>edit(d=>{d.business.open_days=e.target.checked?[...d.business.open_days,i+1].sort():d.business.open_days.filter(n=>n!==i+1);})}/>{day}</label>)}</div>
  <label>Time zone (leave blank if unknown)<input placeholder="e.g. Asia/Manila" value={text(draft.business.timezone)} onChange={e=>edit(d=>{d.business.timezone=e.target.value||null;})}/></label>
  <h3>Services</h3>{draft.services.map((s,i)=><div className="knowledge-item" key={i}>
   <label>Service name<input maxLength={90} value={s.name} onChange={e=>edit(d=>{d.services[i].name=e.target.value;})}/></label>
   <label>Description<textarea rows={2} maxLength={350} value={s.description} onChange={e=>edit(d=>{d.services[i].description=e.target.value;})}/></label>
   <div className="knowledge-columns"><label>Price type<select value={s.price_mode} onChange={e=>edit(d=>{d.services[i].price_mode=e.target.value as typeof s.price_mode;})}>{['not_provided','exact','starts_at','range','upon_assessment','variable'].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
   <label>Price<input type="number" min={0} max={9999999} step="any" value={s.price??''} onChange={e=>edit(d=>{d.services[i].price=e.target.value===''?null:Number(e.target.value);})}/></label>
   <label>Currency<input placeholder="Unknown" maxLength={3} value={s.currency||''} onChange={e=>edit(d=>{d.services[i].currency=e.target.value.toUpperCase()||null;})}/></label></div>
   <label>Price details<input value={s.price_text} maxLength={140} onChange={e=>edit(d=>{d.services[i].price_text=e.target.value;})}/></label>
   <div className="knowledge-columns"><label>Duration type<select value={s.duration_mode} onChange={e=>edit(d=>{d.services[i].duration_mode=e.target.value as typeof s.duration_mode;})}>{['not_provided','exact','estimated','range','varies'].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>
   <label>Minutes<input type="number" min={15} max={240} step={15} value={s.duration_minutes??''} onChange={e=>edit(d=>{d.services[i].duration_minutes=e.target.value===''?null:Number(e.target.value);})}/></label></div>
   <label>Duration details<input value={s.duration_text} maxLength={140} onChange={e=>edit(d=>{d.services[i].duration_text=e.target.value;})}/></label>
   <button type="button" onClick={()=>edit(d=>{d.services.splice(i,1);})}>Remove service</button>
  </div>)}
  <button type="button" onClick={()=>edit(d=>{d.services.push({name:'',description:'',price:null,currency:null,duration_minutes:null,price_mode:'not_provided',duration_mode:'not_provided',price_text:'',duration_text:''});})}>Add service</button>
  <h3>FAQs and policies</h3>{draft.faqs.map((f,i)=><div className="knowledge-item" key={i}><label>Question<input maxLength={250} value={f.question} onChange={e=>edit(d=>{d.faqs[i].question=e.target.value;})}/></label><label>Answer<textarea rows={3} maxLength={1500} value={f.answer} onChange={e=>edit(d=>{d.faqs[i].answer=e.target.value;})}/></label><button type="button" onClick={()=>edit(d=>{d.faqs.splice(i,1);})}>Remove FAQ</button></div>)}
  <button type="button" onClick={()=>edit(d=>{d.faqs.push({question:'',answer:''});})}>Add FAQ</button>
  <h3>Staff</h3>{draft.staff.map((s,i)=><div className="knowledge-item" key={i}><label>Staff name<input value={s.name} maxLength={90} onChange={e=>edit(d=>{d.staff[i].name=e.target.value;})}/></label>
   {s.schedule.map((h,j)=><div className="knowledge-columns" key={j}><label>Day<select value={h.day} onChange={e=>edit(d=>{d.staff[i].schedule[j].day=Number(e.target.value);})}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((n,k)=><option value={k+1} key={n}>{n}</option>)}</select></label><label>Start<input type="time" value={h.start} onChange={e=>edit(d=>{d.staff[i].schedule[j].start=e.target.value;})}/></label><label>End<input type="time" value={h.end} onChange={e=>edit(d=>{d.staff[i].schedule[j].end=e.target.value;})}/></label><button type="button" onClick={()=>edit(d=>{d.staff[i].schedule.splice(j,1);})}>Remove shift</button></div>)}
   <button type="button" onClick={()=>edit(d=>{d.staff.splice(i,1);})}>Remove staff</button><p>These are recurring hours. Dated shifts must be set in the staff manager.</p>
  </div>)}
  {draft.questions.length>0&&<div role="note"><h3>Uncertainties to review</h3><ul>{draft.questions.map(q=><li key={q.id}>{q.question}</li>)}</ul></div>}
  {draft.warnings.length>0&&<details><summary>Extraction notes</summary><ul>{draft.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></details>}
 </fieldset>;
}
