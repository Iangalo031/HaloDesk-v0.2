'use client';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import KnowledgeEditor from '@/components/KnowledgeEditor';
import WebsiteKnowledgeReview from '@/components/WebsiteKnowledgeReview';
import type {PreviewDraft} from '@/lib/preview-catalog';
import {websiteFactLabels} from '@/lib/website-business';
type Preview={draft:PreviewDraft;sources:string[];excerpt:string;reviewed:boolean;revision:number;expires_at:string;source_provider?:'facebook';has_workspace?:boolean;partial_website_analysis?:boolean};
type PreviewClient={request(path:string,options:RequestInit,fallback:string):Promise<Preview>};
export default function PublicKnowledgeReview(){
 const [preview,setPreview]=useState<Preview|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [excludedDetails,setExcludedDetails]=useState<string[]>([]);
 const [excludedWebsiteFacts,setExcludedWebsiteFacts]=useState<number[]>([]);
 const [excludedWebsitePages,setExcludedWebsitePages]=useState<string[]>([]);
 useEffect(()=>{const receive=(event:Event)=>{setPreview((event as CustomEvent<Preview>).detail);setConfirmed(false);setError('');setExcludedDetails([]);setExcludedWebsiteFacts([]);setExcludedWebsitePages([]);};const clear=()=>setPreview(null);document.addEventListener('halodesk:review',receive);document.addEventListener('halodesk:clear-review',clear);return()=>{document.removeEventListener('halodesk:review',receive);document.removeEventListener('halodesk:clear-review',clear);};},[]);
 if(!preview)return null;
 const target=document.getElementById('knowledgeReviewRoot');if(!target)return null;
 async function approve(){if(!preview||!confirmed)return;setBusy(true);setError('');try{
  const {products,websiteFacts,websiteKnowledge,...businessDraft}=preview.draft;
  const client=(window as Window&{HaloDeskPreview?:PreviewClient}).HaloDeskPreview;
  if(!client)throw new Error('Could not save review. Refresh HaloDesk and try again.');
  const data=await client.request('/api/preview',{
   method:'PATCH',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({draft:businessDraft,product_names:products?.map(product=>product.name),excluded_product_details:excludedDetails,excluded_website_facts:excludedWebsiteFacts,excluded_website_pages:excludedWebsitePages,revision:preview.revision,reviewed:true}),
  },'Could not save review. Please try again.');
  setPreview(data);
  document.dispatchEvent(new CustomEvent('halodesk:approved',{detail:data}));
 }catch(e){setError(e instanceof Error?e.message:'Review failed.');}finally{setBusy(false);}}
 return createPortal(<div className="public-knowledge-review"><h3>Review what HaloDesk found</h3><p>This stays private. It does not publish to customers or make appointments. Preview expires in one hour.</p>
  {preview.partial_website_analysis&&<p role="status">AI extraction took too long. You can review the pages we read and try the chatbot with those details.</p>}
  <details><summary>Sources and extracted text</summary><ul>{preview.sources.map((s,i)=><li key={i}>{s}</li>)}</ul><pre>{preview.excerpt||'Image extraction: compare these details with the images you uploaded.'}</pre></details>
  <KnowledgeEditor draft={preview.draft} disabled={busy} onChange={draft=>{setPreview({...preview,draft});setConfirmed(false);}}/>
  <WebsiteKnowledgeReview pages={preview.draft.websiteKnowledge??[]} excluded={excludedWebsitePages} disabled={busy} onChange={pages=>{setExcludedWebsitePages(pages);setConfirmed(false);}}/>
  {!!preview.draft.websiteFacts?.length&&<fieldset className="knowledge-editor" disabled={busy}><legend>Review public business details</legend>
   {preview.draft.websiteFacts.map((fact,index)=><div className="knowledge-item" key={index}>
    <label><input type="checkbox" checked={!excludedWebsiteFacts.includes(index)} onChange={event=>{setExcludedWebsiteFacts(current=>event.target.checked?current.filter(item=>item!==index):[...current,index]);setConfirmed(false);}}/>{websiteFactLabels[fact.kind]} · {fact.value}</label>
    {fact.quote!==fact.value&&<p>{fact.quote}</p>}
    <a href={fact.url} target="_blank" rel="noopener noreferrer">Source ↗</a>
   </div>)}
  </fieldset>}
  {!!preview.draft.products?.length&&<fieldset className="knowledge-editor" disabled={busy}><legend>Review products</legend>
   {preview.draft.products.map(product=><div className="knowledge-item" key={product.name}>
    <strong>{product.name}</strong>{product.category&&<span> · {product.category}</span>}
    {product.description&&<p>{product.description}</p>}
    {product.url&&<p><a href={product.url} target="_blank" rel="noopener noreferrer">Open product page ↗</a></p>}
    {(!!product.variants?.length||product.bestseller)&&<details>
     <summary>Website snapshot{product.variants?.length?` · ${product.variants.length} listed options`:''}</summary>
     <p>Prices and stock reflect what the website listed when scanned.</p>
     {product.bestseller&&<p>Bestseller badge · <a href={product.bestseller.url} target="_blank" rel="noopener noreferrer">Source ↗</a></p>}
     {!!product.variants?.length&&<ul>{product.variants.map((variant,i)=><li key={i}>
      {[variant.size,variant.color,variant.price&&`${variant.price.currency} ${variant.price.amount}`,variant.stock?.replaceAll('_',' ')||'stock unconfirmed'].filter(Boolean).join(' · ')} · <a href={variant.source.url} target="_blank" rel="noopener noreferrer">Source ↗</a>
     </li>)}</ul>}
     <label><input type="checkbox" checked={!excludedDetails.includes(product.name)} onChange={event=>{setExcludedDetails(current=>event.target.checked?current.filter(name=>name!==product.name):[...current,product.name]);setConfirmed(false);}}/>Use these snapshot details in the preview</label>
    </details>}
    <button type="button" onClick={()=>{setPreview({...preview,draft:{...preview.draft,products:preview.draft.products?.filter(item=>item.name!==product.name)}});setConfirmed(false);}}>Remove product</button>
   </div>)}
  </fieldset>}
  <label className="knowledge-consent"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>I checked these details and removed anything uncertain.</label>
  {error&&<p role="alert">{error}</p>}
  <button className="btn primary" type="button" disabled={!confirmed||busy} onClick={()=>void approve()}>{busy?'Preparing…':'Use reviewed details in chatbot'} ↗</button>
  <p>To publish knowledge, <a href="/owner/login">sign in to your owner portal</a> and choose “Use reviewed website / file preview” for your business. It requires a second approval.</p>
  {preview.source_provider==='facebook'&&<p>After this private review, <a href="/owner/facebook">continue to Facebook owner setup</a> to create a workspace or use an existing assigned business.</p>}
 </div>,target);
}
