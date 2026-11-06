'use client';
import type {WebsiteKnowledgePage} from '@/lib/website-knowledge';

export default function WebsiteKnowledgeReview({pages,excluded,disabled,onChange}:{pages:WebsiteKnowledgePage[];excluded:string[];disabled:boolean;onChange:(excluded:string[])=>void}){
 if(!pages.length)return null;
 return <fieldset className="knowledge-editor" disabled={disabled}>
  <legend>Review website pages</legend>
  <p>HaloDesk can search these pages to answer general business questions. Uncheck any page you do not want it to use for those answers.</p>
  {pages.map(page=><div className="knowledge-item" key={page.url}>
   <label><input type="checkbox" checked={!excluded.includes(page.url)} onChange={event=>onChange(event.target.checked?excluded.filter(url=>url!==page.url):[...excluded,page.url])}/>{page.title}</label>
   <a href={page.url} target="_blank" rel="noopener noreferrer">Open source page ↗</a>
   <details><summary>Read captured text</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{page.text}</p></details>
  </div>)}
 </fieldset>;
}
