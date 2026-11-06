'use client';
import KnowledgeEditor from '@/components/KnowledgeEditor';
import WebsiteDetailsReview, {WebsiteCoverageReview} from '@/components/WebsiteDetailsReview';
import type {WebsiteReviewSelection} from '@/lib/website-review';
import type {WebsiteCoverage} from '@/lib/website-extract';
import type {ImportDraft} from '@/lib/import-draft';
import {useEffect,useId,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import styles from './business-brain.module.css';
type Question={id:string;question:string;kind:'clarify'|'conflict';options?:string[]};
type Service={name:string;description:string;duration_minutes:number|null;price:number|null;price_mode?:string;duration_mode?:string;price_text?:string;duration_text?:string};
type Job={revision:number;job_id:string;filename:string;status:'review'|'applied';questions?:Question[];preview?:ImportDraft;coverage?:WebsiteCoverage;report?:Record<string,number>;summary?:{services:number;informational?:number;staff:number;faqs:number;hours:boolean;warnings:string[]};message:string;owner_chat?:{role:string;content:string}[]};
const imageName=/\.(?:jpe?g|png|webp)$/i;
const documentName=/\.(?:csv|xlsx|pdf|docx|txt|json)$/i;
async function optimizePhoto(file:File):Promise<File>{
 if(!/\.(jpe?g|png|webp)$/i.test(file.name))throw Error('Please upload JPG, PNG or WebP. Convert HEIC photos to JPG first.');
 const bitmap=await createImageBitmap(file);try{
  const factor=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*factor));canvas.height=Math.max(1,Math.round(bitmap.height*factor));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Cannot process this photo.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Cannot compress this photo.')),'image/jpeg',0.8));return new File([blob],file.name.replace(/\.[^.]+$/,'.jpg'),{type:'image/jpeg',lastModified:file.lastModified});
 }finally{bitmap.close();}}
export default function SmartImport({slug}:{slug:string}){
 const router=useRouter(),id=useId();
 const [mode,setMode]=useState<'files'|'website'>('files'),[files,setFiles]=useState<File[]>([]),[website,setWebsite]=useState(''),[history,setHistory]=useState<{id:string;filename:string;status:string;created_at:string}[]>([]);
 const [loading,setLoading]=useState(true),[dragging,setDragging]=useState(false);
 const [job,setJob]=useState<Job|null>(null),[message,setMessage]=useState(''),[decision,setDecision]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[edited,setEdited]=useState<ImportDraft|null>(null),[confirmed,setConfirmed]=useState(false);
 const [websiteSelection,setWebsiteSelection]=useState<WebsiteReviewSelection>({});
 const [publishedCoverage,setPublishedCoverage]=useState<WebsiteCoverage|null>(null);
 useEffect(()=>{let live=true;void (async()=>{try{const r=await fetch(`/api/owner/import?slug=${encodeURIComponent(slug)}`,{cache:'no-store'});const data=await r.json();if(!live)return;if(!r.ok)throw Error('Could not load imports.');const jobs=Array.isArray(data.jobs)?data.jobs:[];setHistory(jobs);setPublishedCoverage(data.websiteCoverage??null);const pending=jobs.find((x:{status:string})=>x.status==='review');
  if(pending)setJob({revision:Number(pending.revision),status:'review',job_id:pending.id,filename:pending.filename,questions:pending.questions||[],preview:pending.draft,owner_chat:pending.owner_chat||[],summary:{services:pending.draft?.services?.length||0,informational:pending.draft?.services?.filter((s:Service)=>s.price===null||s.duration_minutes===null||s.price_mode!=='exact'||s.duration_mode!=='exact').length||0,staff:pending.draft?.staff?.length||0,faqs:pending.draft?.faqs?.length||0,hours:!!pending.draft?.business?.open_time,warnings:pending.draft?.warnings||[]},message:'Resume your unfinished import.'});
 }catch{if(live)setError('Could not load recent imports. Try refreshing this page.');}
 finally{if(live)setLoading(false);}})();return()=>{live=false;};},[slug]);
 function chooseFiles(selected:FileList|null){
  if(!selected?.length)return;
  const next=Array.from(selected);
  setFiles([]);setError('');
  if(next.every(file=>imageName.test(file.name))){
   if(next.length>3){setError('Choose up to 3 photos.');return;}
  }else if(next.length!==1||!documentName.test(next[0].name)){
   setError('Choose one supported document or up to 3 JPG, PNG, or WebP photos.');return;
  }else if(next[0].size>2_000_000){setError('Choose a document up to 2 MB.');return;}
  setFiles(next);
 }
 function showJob(next:Job){
  setJob(next);setEdited(null);setConfirmed(false);setMessage('');setDecision('');setWebsiteSelection({});
  if(next.coverage)setPublishedCoverage(next.coverage);
  setHistory(items=>items.some(item=>item.id===next.job_id)
   ?items.map(item=>item.id===next.job_id?{...item,status:next.status}:item)
   :[{id:next.job_id,filename:next.filename,status:next.status,created_at:new Date().toISOString()},...items].slice(0,20));
 }
 async function upload(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{let r:Response;
  if(mode==='website'){if(!website.trim()||website.length>2048)throw Error('Enter a valid website URL.');r=await fetch('/api/owner/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,url:website.trim()})});}
  else{if(!files.length)throw Error('Select a file first.');const form=new FormData();form.append('slug',slug);if(files.every(file=>imageName.test(file.name))){const optimized=await Promise.all(files.map(optimizePhoto));if(optimized.reduce((a,f)=>a+f.size,0)>5_500_000)throw Error('Photos too large after compression.');optimized.forEach(f=>form.append('files',f));}else form.append('files',files[0]);r=await fetch('/api/owner/import',{method:'POST',body:form});}
  const data=await r.json();if(!r.ok)throw Error(data.error||'Import failed');showJob(data);
 }catch(e){setError(e instanceof Error?e.message:'Import failed');}finally{setBusy(false);}}
 async function update(action:'chat'|'answer'|'finish'|'edit',text=''){if(!job)return;setBusy(true);setError('');try{
  const current=job.questions?.[0];const body:any={slug,job_id:job.job_id,revision:job.revision,action,...websiteSelection};
  if(action==='finish')body.confirmed=confirmed;
  if(action==='edit'&&edited){const {websiteKnowledge,websiteFacts,products,websiteCoverage,...structured}=edited;body.draft=structured;}
  if(action==='chat')body.message=text;
  if(action==='answer'&&current)body.answers={[current.id]:decision};
  const r=await fetch('/api/owner/import',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json();if(!r.ok)throw Error(data.error||'Could not update import');showJob(data);
  if(data.status==='applied'){setFiles([]);setWebsite('');router.refresh();}
 }catch(e){setError(e instanceof Error?e.message:'Could not update import');}finally{setBusy(false);}}
 const question=job?.questions?.[0],left=job?.questions?.length||0;
 const disabled=busy||loading;
 async function useReviewedPreview(){
  setBusy(true);setError('');
  try{
   const r=await fetch('/api/owner/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,preview:true})});
   const data=await r.json();if(!r.ok)throw Error(data.error);
   showJob(data);
  }catch(e){setError(e instanceof Error?e.message:'Preview unavailable.');}finally{setBusy(false);}
 }
 const clarification=<form onSubmit={e=>{e.preventDefault();void update('chat',message);}}>
  <label htmlFor={id+'-reply'}>Your reply</label>
  <textarea id={id+'-reply'} rows={2} placeholder="One reply can clarify several details." value={message} onChange={e=>setMessage(e.target.value)} maxLength={1500} disabled={busy}/>
  <button className="btn" type="submit" disabled={busy||message.trim().length<2}>Send reply</button>
 </form>;

 return <div className={styles.setup}>
  <section className={styles.card} aria-labelledby={id+'-source'}>
   <h2 id={id+'-source'}>Add business information</h2>
   <p className={styles.muted}>Start with a file, photos, or a public website.</p>
   <div className={styles.modes} role="group" aria-label="Choose a source">
    <button type="button" aria-pressed={mode==='files'} disabled={disabled} onClick={()=>{setMode('files');setError('');}}>File or photos</button>
    <button type="button" aria-pressed={mode==='website'} disabled={disabled} onClick={()=>{setMode('website');setError('');}}>Website</button>
   </div>
   <form onSubmit={upload} className={styles.form}>
    {mode==='website'?<>
     <label htmlFor={id+'-website'}>Business website</label>
     <input id={id+'-website'} type="url" maxLength={2048} placeholder="https://yourbusiness.com" value={website} onChange={e=>setWebsite(e.target.value)} required disabled={disabled}/>
    </>:<>
     <input id={id+'-file'} className={styles.file} type="file" accept=".csv,.xlsx,.pdf,.docx,.txt,.json,.jpg,.jpeg,.png,.webp" multiple disabled={disabled} onChange={e=>{chooseFiles(e.target.files);e.target.value='';}}/>
     <label htmlFor={id+'-file'} className={styles.drop} data-dragging={dragging}
      onDragOver={e=>{e.preventDefault();if(!disabled)setDragging(true);}}
      onDragLeave={()=>setDragging(false)}
      onDrop={e=>{e.preventDefault();setDragging(false);if(!disabled)chooseFiles(e.dataTransfer.files);}}>
      <strong>Drop a file or photos</strong><small>or choose a file to upload</small>
     </label>
     {files.length>0?<ul className={styles.fileList}>{files.map((file,index)=><li key={index}>{file.name}</li>)}</ul>:<p className={styles.fine}>One CSV, Excel, PDF, Word, TXT, or JSON file, or up to 3 JPG, PNG, or WebP photos.</p>}
    </>}
    <button className="btn" type="submit" disabled={disabled||(mode==='website'?!website.trim():files.length===0)}>{busy?'Working…':'Analyze for review'}</button>
   </form>
   <p className={styles.fine}>Analysis sends the source to the AI provider. Keep private customer and patient records out of imports.</p>
   {!job&&error&&<p className="v4-warning" role="alert">{error}</p>}
   <details className={styles.sourceExtras}>
    <summary>More ways to import</summary>
    <button type="button" className="btn btn-secondary" disabled={disabled} onClick={()=>void useReviewedPreview()}>Use reviewed website / file preview</button>
   </details>
   {history.length>0&&<details className={styles.history}><summary>Import history</summary><ul>{history.map(item=><li key={item.id}>{new Date(item.created_at).toLocaleDateString()} · {item.filename} · {item.status}</li>)}</ul></details>}
  </section>

  <section className={styles.card+' '+styles.copilot} aria-labelledby={id+'-copilot'}>
   <h2 id={id+'-copilot'}>Setup Copilot</h2>
   <p className={styles.muted}>One question at a time. You approve the details before they go live.</p>
   {!job?<div className={styles.empty} role="status"><p>{loading?'Checking for a saved draft…':'Add a source to start. Your draft and any follow-up question will appear here.'}</p></div>:<>
    <p className={styles.fine}>{job.filename}</p>
    {job.status==='applied'?<div className={styles.empty} role="status"><strong>Import published</strong><p>{job.message}</p></div>:<>
     {question?<div className={styles.question} role="status"><small>{left===1?'One detail to check':left+' details to check · one at a time'}</small><p>{question.question}</p></div>
      :<div className={styles.empty} role="status"><p>Your draft is ready to review.</p></div>}
     {question?.kind==='conflict'?<div className={styles.conflict}>
      <label htmlFor={id+'-decision'}>Which detail should HaloDesk use?</label>
      <select id={id+'-decision'} value={decision} onChange={e=>setDecision(e.target.value)} disabled={busy}><option value="">Choose an option</option><option value="keep">Keep current detail</option><option value="update">Use imported detail</option></select>
      <button type="button" className="btn btn-secondary" disabled={busy||!decision} onClick={()=>void update('answer')}>Save decision</button>
     </div>:question?clarification:<details className={styles.optional}><summary>Add a clarification</summary>{clarification}</details>}
     <details className={styles.review} key={job.job_id}>
      <summary>Review and approve details</summary>
      <div className={styles.reviewContent}>
       {job.summary&&<p className={styles.fine}>{job.summary.services} services · {job.summary.staff} staff · {job.summary.faqs} FAQs</p>}
       {job.preview&&<KnowledgeEditor draft={edited||job.preview} disabled={busy} onChange={draft=>{setEdited(draft);setConfirmed(false);}}/>}
       {job.preview&&<WebsiteDetailsReview draft={job.preview} selection={websiteSelection} disabled={busy} onChange={next=>{setWebsiteSelection(next);setConfirmed(false);}}/>}
       {edited&&<button type="button" className="btn" disabled={busy} onClick={()=>void update('edit')}>Save corrections</button>}
       <label className="knowledge-consent"><input type="checkbox" checked={confirmed} disabled={busy||!!edited} onChange={e=>setConfirmed(e.target.checked)}/>I reviewed these details and approve publishing them.</label>
       <button type="button" className="btn" disabled={busy||!confirmed||!!edited} onClick={()=>void update('finish')}>Publish verified details</button>
       {question&&<p className={styles.fine}>You can leave unknown details for later. Existing conflicts stay unchanged unless you choose to update them.</p>}
      </div>
     </details>
    </>}
    {!!job.owner_chat?.length&&<details className={styles.history}><summary>Previous replies</summary><ul>{job.owner_chat.map((item,index)=><li key={index}><strong>{item.role==='owner'?'You':'HaloDesk'}:</strong> {item.content}</li>)}</ul></details>}
   </>}
   {publishedCoverage&&(!job||job.status==='applied')&&<WebsiteCoverageReview coverage={publishedCoverage}/>}
   {job&&error&&<p className="v4-warning" role="alert">{error}</p>}
  </section>
 </div>;
}
