'use client';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import KnowledgeEditor from '@/components/KnowledgeEditor';
import type {ImportDraft} from '@/lib/import-draft';
type Preview={draft:ImportDraft;sources:string[];excerpt:string;reviewed:boolean;revision:number;expires_at:string;source_provider?:'facebook';has_workspace?:boolean};
export default function PublicKnowledgeReview(){
 const [preview,setPreview]=useState<Preview|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const receive=(event:Event)=>{setPreview((event as CustomEvent<Preview>).detail);setConfirmed(false);setError('');};const clear=()=>setPreview(null);document.addEventListener('halodesk:review',receive);document.addEventListener('halodesk:clear-review',clear);return()=>{document.removeEventListener('halodesk:review',receive);document.removeEventListener('halodesk:clear-review',clear);};},[]);
 if(!preview)return null;
 const target=document.getElementById('knowledgeReviewRoot');if(!target)return null;
 async function approve(){if(!preview||!confirmed)return;setBusy(true);setError('');try{
  const response=await fetch('/api/preview',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({draft:preview.draft,revision:preview.revision,reviewed:true})});
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not save review.');setPreview(data);
  document.dispatchEvent(new CustomEvent('halodesk:approved',{detail:data}));
 }catch(e){setError(e instanceof Error?e.message:'Review failed.');}finally{setBusy(false);}}
 return createPortal(<div className="public-knowledge-review"><h3>Review what HaloDesk found</h3><p>This stays private. It does not publish to customers or make appointments. Preview expires in one hour.</p>
  <details><summary>Sources and extracted text</summary><ul>{preview.sources.map((s,i)=><li key={i}>{s}</li>)}</ul><pre>{preview.excerpt||'Image extraction: compare these details with the images you uploaded.'}</pre></details>
  <KnowledgeEditor draft={preview.draft} disabled={busy} onChange={draft=>{setPreview({...preview,draft});setConfirmed(false);}}/>
  <label className="knowledge-consent"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>I checked these details and removed anything uncertain.</label>
  {error&&<p role="alert">{error}</p>}
  <button className="btn primary" type="button" disabled={!confirmed||busy} onClick={()=>void approve()}>{busy?'Preparing…':'Use reviewed details in chatbot'} ↗</button>
  <p>To publish knowledge, <a href="/owner/login">sign in to your owner portal</a> and choose “Use reviewed website / file preview” for your business. It requires a second approval.</p>
  {preview.source_provider==='facebook'&&<p>After this private review, <a href="/owner/facebook">continue to Facebook owner setup</a> to create a workspace or use an existing assigned business.</p>}
 </div>,target);
}
