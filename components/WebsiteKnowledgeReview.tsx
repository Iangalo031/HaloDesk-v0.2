'use client';
import type {WebsiteKnowledgePage} from '@/lib/website-knowledge';
import type {WebsiteReviewSelection} from '@/lib/website-review';
import {normalizeGalleryPhotos} from '@/lib/product-media';

export default function WebsiteKnowledgeReview({pages,selection,disabled,onChange}:{
 pages:WebsiteKnowledgePage[];selection:WebsiteReviewSelection;disabled:boolean;onChange:(selection:WebsiteReviewSelection)=>void;
}){
 if(!pages.length)return null;
 const toggle=(field:'excluded_website_pages'|'excluded_gallery_photos',url:string,checked:boolean)=>{
  const omitted=selection[field]??[];
  onChange({...selection,[field]:checked?omitted.filter(item=>item!==url):[...omitted,url]});
 };
 return <fieldset className="knowledge-editor" disabled={disabled}>
  <legend>Review website pages</legend>
  <p>HaloDesk can search these pages to answer general business questions. Uncheck any page you do not want it to use for those answers.</p>
  {pages.map(page=>{
   const kept=!selection.excluded_website_pages?.includes(page.url);
   const photos=normalizeGalleryPhotos(page.galleryPhotos);
   return <div className="knowledge-item" key={page.url}>
    <label><input type="checkbox" checked={kept}
      onChange={event=>toggle('excluded_website_pages',page.url,event.target.checked)}/>{page.title}</label>
    <a href={page.url} target="_blank" rel="noopener noreferrer">Open source page ↗</a>
    {!!photos.length && <div>
     <label><input type="checkbox" checked={kept&&!selection.excluded_gallery_photos?.includes(page.url)} disabled={!kept}
       onChange={event=>toggle('excluded_gallery_photos',page.url,event.target.checked)}/>Show these gallery photos in chat</label>
     <div className="hd-gallery-photos">{photos.map(photo=><img key={photo.url} className="hd-review-product-photo"
       src={photo.thumbnailUrl??photo.url} alt={photo.alt??'Work sample'} loading="lazy" decoding="async"
       referrerPolicy="no-referrer" onError={event=>{event.currentTarget.hidden=true;}}/>)}</div>
    </div>}
    <details><summary>Read captured text</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{page.text}</p></details>
   </div>;
  })}
 </fieldset>;
}
