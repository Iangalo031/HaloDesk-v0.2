'use client';
import {useEffect,useId,useState} from 'react';
import {createPortal} from 'react-dom';
import KnowledgeEditor from '@/components/KnowledgeEditor';
import WebsiteDetailsReview from '@/components/WebsiteDetailsReview';
import type {WebsiteReviewSelection} from '@/lib/website-review';
import type {PreviewDraft} from '@/lib/preview-catalog';
import {isReceptionistProfile,receptionistProfiles,type ReceptionistProfile} from '@/lib/receptionist-style';
type Preview={draft:PreviewDraft;sources:string[];excerpt:string;reviewed:boolean;revision:number;expires_at:string;receptionist_profile?:ReceptionistProfile;source_provider?:'facebook';has_workspace?:boolean;partial_website_analysis?:boolean};
type PreviewClient={request(path:string,options:RequestInit,fallback:string):Promise<Preview>};
export default function PublicKnowledgeReview(){
 const [preview,setPreview]=useState<Preview|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [selection,setSelection]=useState<WebsiteReviewSelection>({});
 const [profile,setProfile]=useState<ReceptionistProfile>('general');
 const profileId=useId();
 useEffect(()=>{
  const receive=(event:Event)=>{
   const data=(event as CustomEvent<Preview>).detail;
   setPreview(data);setConfirmed(false);setError('');setSelection({});
   setProfile(isReceptionistProfile(data.receptionist_profile)?data.receptionist_profile:'general');
  };
  const clear=()=>setPreview(null);
  document.addEventListener('halodesk:review',receive);
  document.addEventListener('halodesk:clear-review',clear);
  return()=>{
   document.removeEventListener('halodesk:review',receive);
   document.removeEventListener('halodesk:clear-review',clear);
  };
 },[]);
 if(!preview)return null;
 const target=document.getElementById('knowledgeReviewRoot');if(!target)return null;
 async function approve(){if(!preview||!confirmed)return;setBusy(true);setError('');try{
  const {products,websiteFacts,websiteKnowledge,websiteCoverage,...businessDraft}=preview.draft;
  const client=(window as Window&{HaloDeskPreview?:PreviewClient}).HaloDeskPreview;
  if(!client)throw new Error('Could not save review. Refresh HaloDesk and try again.');
  const data=await client.request('/api/preview',{
   method:'PATCH',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({draft:businessDraft,...selection,receptionist_profile:profile,revision:preview.revision,reviewed:true}),
  },'Could not save review. Please try again.');
  setPreview(data);setSelection({});setConfirmed(false);
  document.dispatchEvent(new CustomEvent('halodesk:approved',{detail:data}));
 }catch(e){setError(e instanceof Error?e.message:'Review failed.');}finally{setBusy(false);}}
 return createPortal(<div className="public-knowledge-review"><h3>Review what HaloDesk found</h3><p>This stays private. It does not publish to customers or make appointments. Preview expires in one hour.</p>
  {preview.partial_website_analysis&&<p role="status">AI extraction took too long. You can review the pages we read and try the chatbot with those details.</p>}
  <div className="knowledge-editor">
   <label htmlFor={profileId}>Receptionist category
    <select id={profileId} value={profile} disabled={busy} onChange={e=>{
     const value=e.target.value;
     if(isReceptionistProfile(value)){setProfile(value);setConfirmed(false);}
    }}>
     {Object.entries(receptionistProfiles).map(([key,preset])=><option value={key} key={key}>{preset.label}</option>)}
    </select>
   </label>
   <p>HaloDesk suggests a category from the scanned details. Choose the role for this private preview. To change the category used with customers, save it in your owner workspace settings.</p>
  </div>
  <details><summary>Sources and extracted text</summary><ul>{preview.sources.map((s,i)=><li key={i}>{s}</li>)}</ul><pre>{preview.excerpt||'Image extraction: compare these details with the images you uploaded.'}</pre></details>
  <KnowledgeEditor draft={preview.draft} disabled={busy} onChange={draft=>{setPreview({...preview,draft});setConfirmed(false);}}/>
  <WebsiteDetailsReview draft={preview.draft} selection={selection} disabled={busy} onChange={next=>{setSelection(next);setConfirmed(false);}}/>
  <label className="knowledge-consent"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>I checked these details and removed anything uncertain.</label>
  {error&&<p role="alert">{error}</p>}
  <button className="btn primary" type="button" disabled={!confirmed||busy} onClick={()=>void approve()}>{busy?'Preparing…':'Use reviewed details in chatbot'} ↗</button>
  <p>To publish knowledge, <a href="/owner/login">sign in to your owner portal</a> and choose “Use reviewed website / file preview” for your business. It requires a second approval.</p>
  {preview.source_provider==='facebook'&&<p>After this private review, <a href="/owner/facebook">continue to Facebook owner setup</a> to create a workspace or use an existing assigned business.</p>}
 </div>,target);
}
