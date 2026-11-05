'use client';
import KnowledgeEditor from '@/components/KnowledgeEditor';
import type {ImportDraft} from '@/lib/import-draft';
import {useEffect,useState,type FormEvent} from 'react';
type Question={id:string;question:string;kind:'clarify'|'conflict';options?:string[]};
type Service={name:string;description:string;duration_minutes:number|null;price:number|null;price_mode?:string;duration_mode?:string;price_text?:string;duration_text?:string};
type Preview={services:Service[];staff:{name:string;schedule:unknown[]}[];faqs:{question:string;answer:string}[];business:{description:string|null;open_time:string|null;close_time:string|null;open_days:number[];timezone:string|null};warnings:string[]};
type Job={revision:number;job_id:string;filename:string;status:'review'|'applied';questions?:Question[];preview?:Preview;report?:Record<string,number>;summary?:{services:number;informational?:number;staff:number;faqs:number;hours:boolean;warnings:string[]};message:string;owner_chat?:{role:string;content:string}[]};
type ImportMode='document'|'photos'|'website';
async function optimizePhoto(file:File):Promise<File>{
 if(!/\.(jpe?g|png|webp)$/i.test(file.name))throw Error('Please upload JPG, PNG or WebP. Convert HEIC photos to JPG first.');
 const bitmap=await createImageBitmap(file);try{
  const factor=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*factor));canvas.height=Math.max(1,Math.round(bitmap.height*factor));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Cannot process this photo.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Cannot compress this photo.')),'image/jpeg',0.8));return new File([blob],file.name.replace(/\.[^.]+$/,'.jpg'),{type:'image/jpeg',lastModified:file.lastModified});
 }finally{bitmap.close();}}
export default function SmartImport({slug}:{slug:string}){
 const [mode,setMode]=useState<ImportMode>('document'),[files,setFiles]=useState<File[]>([]),[website,setWebsite]=useState(''),[history,setHistory]=useState<{id:string;filename:string;status:string;created_at:string}[]>([]);
 const [job,setJob]=useState<Job|null>(null),[message,setMessage]=useState(''),[decision,setDecision]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[edited,setEdited]=useState<ImportDraft|null>(null),[confirmed,setConfirmed]=useState(false);
 useEffect(()=>{let live=true;void (async()=>{try{const r=await fetch(`/api/owner/import?slug=${encodeURIComponent(slug)}`,{cache:'no-store'});const data=await r.json();if(!live||!r.ok)return;const jobs=Array.isArray(data.jobs)?data.jobs:[];setHistory(jobs);const pending=jobs.find((x:{status:string})=>x.status==='review');
  if(pending)setJob({revision:Number(pending.revision),status:'review',job_id:pending.id,filename:pending.filename,questions:pending.questions||[],preview:pending.draft,owner_chat:pending.owner_chat||[],summary:{services:pending.draft?.services?.length||0,informational:pending.draft?.services?.filter((s:Service)=>s.price===null||s.duration_minutes===null||s.price_mode!=='exact'||s.duration_mode!=='exact').length||0,staff:pending.draft?.staff?.length||0,faqs:pending.draft?.faqs?.length||0,hours:!!pending.draft?.business?.open_time,warnings:pending.draft?.warnings||[]},message:'Resume your unfinished import.'});
 }catch{}})();return()=>{live=false;};},[slug]);
 async function upload(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{let r:Response;
  if(mode==='website'){if(!website.trim()||website.length>2048)throw Error('Enter a valid website URL.');r=await fetch('/api/owner/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,url:website.trim()})});}
  else{if(!files.length)throw Error('Select a file first.');const form=new FormData();form.append('slug',slug);if(mode==='photos'){if(files.length>3)throw Error('Maximum 3 photos.');const optimized=await Promise.all(files.map(optimizePhoto));if(optimized.reduce((a,f)=>a+f.size,0)>5_500_000)throw Error('Photos too large after compression.');optimized.forEach(f=>form.append('files',f));}else form.append('files',files[0]);r=await fetch('/api/owner/import',{method:'POST',body:form});}
  const data=await r.json();if(!r.ok)throw Error(data.error||'Import failed');setJob(data);setEdited(null);setConfirmed(false);setMessage('');setDecision('');if(data.status==='applied'){setFiles([]);setWebsite('');}
 }catch(e){setError(e instanceof Error?e.message:'Import failed');}finally{setBusy(false);}}
 async function update(action:'chat'|'answer'|'finish'|'edit',text=''){if(!job)return;setBusy(true);setError('');try{
  const current=job.questions?.[0];const body:any={slug,job_id:job.job_id,revision:job.revision,action};if(action==='finish')body.confirmed=confirmed;if(action==='edit')body.draft=edited;
  if(action==='chat')body.message=text;
  if(action==='answer'&&current)body.answers={[current.id]:decision};
  const r=await fetch('/api/owner/import',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Could not update import');setJob(data);setEdited(null);setConfirmed(false);setMessage('');setDecision('');
 }catch(e){setError(e instanceof Error?e.message:'Could not update import');}finally{setBusy(false);}}
 const question=job?.questions?.[0],left=job?.questions?.length||0;
 return <section className="settings-card v4-import v42-import"><h2>✦ AI Setup Copilot</h2><p>Drop a file, photos, or website. Tell HaloDesk general answers in natural language. Missing prices or variable durations are OK and will not block the import.</p>
  <div className="v41-import-modes" role="group" aria-label="Choose import source">{([['document','📄 File'],['photos','📷 Photos'],['website','🌐 Website URL']] as [ImportMode,string][]).map(([key,label])=><button type="button" key={key} aria-pressed={mode===key} className={`v41-mode ${mode===key?'active':''}`} onClick={()=>{setMode(key);setFiles([]);setError('');}}>{label}</button>)}</div>
  <form onSubmit={upload} className="v4-upload">
   {mode==='website'?<><label>Business website URL</label><input type="url" maxLength={2048} placeholder="https://yourbusiness.com" value={website} onChange={e=>setWebsite(e.target.value)} required/></>:<><label>{mode==='photos'?'Up to 3 clear JPG/PNG/WebP photos':'Business CSV, XLSX, PDF, DOCX, TXT or JSON (max 2 MB)'}</label><input key={mode} type="file" accept={mode==='photos'?'.jpg,.jpeg,.png,.webp':'.csv,.xlsx,.pdf,.docx,.txt,.json'} multiple={mode==='photos'} onChange={e=>setFiles(Array.from(e.target.files||[]))}/></>}
   <button className="btn" type="submit" disabled={busy||(mode==='website'?!website.trim():files.length===0)}>{busy?'Working…':'Analyze for review'}</button>
  </form>
  <button type="button" className="btn btn-secondary" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const r=await fetch('/api/owner/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,preview:true})});const data=await r.json();if(!r.ok)throw Error(data.error);setJob(data);setEdited(null);setConfirmed(false);}catch(e){setError(e instanceof Error?e.message:'Preview unavailable.');}finally{setBusy(false);}}}>Use reviewed website / file preview</button>
  <p className="v4-fineprint">Never submit private patient/customer records. Extracted text/photos/website content is sent to the configured AI API. Every import waits for your review and explicit approval before publishing. Uncertain services remain informational and cannot be auto-booked.</p>
  {error&&<p className="v4-warning" role="alert">{error}</p>}
  {job&&<div className="v42-copilot" aria-live="polite"><div className="v42-copilot-top"><strong>{job.status==='applied'?'✓ Import finished':'✦ Clarification chat'}</strong><small>{job.filename}</small></div>
    <div className="v42-chat"><div className="v42-bubble assistant">{job.message}</div>{job.owner_chat?.map((m,i)=><div key={i} className={`v42-bubble ${m.role==='owner'?'owner':'assistant'}`}>{m.content}</div>)}
     {job.status==='review'&&question&&<div className="v42-bubble assistant"><strong>One question at a time ({left} remaining)</strong><p>{question.question}</p></div>}
     {job.status==='review'&&!question&&<div className="v42-bubble assistant">I have enough to save the available information. You can finish now.</div>}
    </div>
    {job.summary&&<p className="v4-fineprint"><strong>{job.summary.services}</strong> services · <strong>{job.summary.informational||0}</strong> informational (not auto-bookable) · <strong>{job.summary.staff}</strong> staff · <strong>{job.summary.faqs}</strong> FAQs</p>}
    {job.preview&&<details open={job.status==='review'}><summary>Review and correct extracted details</summary><KnowledgeEditor draft={edited||job.preview as ImportDraft} disabled={busy||job.status==='applied'} onChange={d=>{setEdited(d);setConfirmed(false);}}/>{edited&&<button className="btn" disabled={busy} onClick={()=>void update('edit')}>Save corrections to draft</button>}</details>}
    {job.status==='review'&&<><form onSubmit={e=>{e.preventDefault();void update('chat',message);}} className="v42-chat-input"><label htmlFor="copilot-reply">Answer naturally — one reply can cover multiple services</label><div><textarea id="copilot-reply" rows={2} placeholder="Example: Consultation depends on assessment; all dentures need a quote. We're open Mon–Sat 9 AM–6 PM." value={message} onChange={e=>setMessage(e.target.value)} maxLength={1500}/><button className="btn" type="submit" disabled={busy||message.trim().length<2}>{busy?'Reading…':'Send answer'}</button></div></form>
     {question?.kind==='conflict'&&<div className="v42-conflict"><label>Or decide for this existing record:</label><select value={decision} onChange={e=>setDecision(e.target.value)}><option value="">Choose...</option><option value="keep">Keep current data</option><option value="update">Use imported data</option></select><button type="button" className="btn btn-secondary" disabled={busy||!decision} onClick={()=>void update('answer')}>Apply decision</button></div>}
     <label className="knowledge-consent"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed these details and approve publishing the supported facts. Existing conflicts stay unchanged unless I chose Update.</label><button type="button" className="v42-skip" disabled={busy||!confirmed||!!edited} onClick={()=>void update('finish')}>Save safe details now · leave unknowns for later</button>
    </>}
    {job.status==='applied'&&job.report&&<p className="v4-success">Added {job.report.services_added||0} bookable services, {job.report.informational_services_added||0} informational services and {job.report.faqs_added||0} FAQs. Remaining unknowns were not invented.</p>}
   </div>}
  {history.length>0&&<details className="v42-history"><summary>Recent import history</summary><ul>{history.map(h=><li key={h.id}>{new Date(h.created_at).toLocaleString()} · {h.filename} · {h.status}</li>)}</ul><p className="v4-fineprint">Review changes before applying. Automatic database rollback is not yet available—use your Neon backup to restore if needed.</p></details>}
 </section>;
}
