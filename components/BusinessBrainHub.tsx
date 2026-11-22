'use client';
import {useEffect,useId,useState,type KeyboardEvent} from 'react';
import {useRouter} from 'next/navigation';
import type {BrainSummary} from '@/lib/business-brain';
import SmartImport from './SmartImport';
import BusinessDataSync from './BusinessDataSync';
import BusinessFaqs from './BusinessFaqs';
import LearningCenter from './LearningCenter';
import BusinessCatalog from './BusinessCatalog';
import WorkspaceBrainActions,{type InformationalService} from './WorkspaceBrainActions';
import settingsStyles from './workspace-settings.module.css';
import styles from './business-brain.module.css';

const sections=[{id:'overview',label:'Overview'},{id:'sources',label:'Add sources'},{id:'catalog',label:'Products & services'},
  {id:'answers',label:'Saved answers'},{id:'improve',label:'Improve answers'}] as const;
type Section=typeof sections[number]['id'];

export default function BusinessBrainHub({slug,timezone,summary,informational,syncEnabled,revision=0}:{
  slug:string;timezone:string;summary:BrainSummary;informational:InformationalService[];syncEnabled:boolean;revision?:number;
}) {
  const router=useRouter(),id=useId(),base='/owner/'+slug;
  const [section,setSection]=useState<Section>('overview'),[visited,setVisited]=useState<Set<Section>>(new Set(['overview']));
  const [sourceMode,setSourceMode]=useState<'website'|'csv'|'files'>(summary.pendingImports?'files':'website');
  const [sourcesVisited,setSourcesVisited]=useState(new Set([summary.pendingImports?'files':'website']));
  const hasKnowledge=summary.products+summary.services+summary.answers+summary.pages>0;
  const [guide,setGuide]=useState(!hasKnowledge);
  function choose(next:Section) {setSection(next);setVisited(current=>new Set([...current,next]));}
  useEffect(()=>{
    function fromHash(){const value=window.location.hash.slice(1);if(value==='guide'){setGuide(true);choose('overview');return;}
      if(sections.some(item=>item.id===value))choose(value as Section);}
    fromHash();window.addEventListener('hashchange',fromHash);return ()=>window.removeEventListener('hashchange',fromHash);
  },[]);
  function navigate(next:Section){choose(next);window.history.replaceState(null,'','#'+next);}
  function keyboard(event:KeyboardEvent<HTMLButtonElement>,index:number){
    const next=event.key==='ArrowRight'?(index+1)%sections.length:event.key==='ArrowLeft'?(index+sections.length-1)%sections.length:event.key==='Home'?0:event.key==='End'?sections.length-1:null;
    if(next===null)return;event.preventDefault();navigate(sections[next].id);document.getElementById(id+'-tab-'+sections[next].id)?.focus();
  }
  function source(mode:'website'|'csv'|'files'){setSourceMode(mode);setSourcesVisited(current=>new Set([...current,mode]));}
  const publishedDate=summary.publishedAt?new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:timezone}).format(new Date(summary.publishedAt)):null;

  return <div className={styles.brain}>
    <div className={styles.hubBar}><div><span className={hasKnowledge?styles.livePill:styles.draftPill}>{hasKnowledge?'● Published knowledge':'○ Ready to set up'}</span>
      {publishedDate&&<span className={styles.fine}>Last published {publishedDate}</span>}</div>
      <button type="button" className="btn" onClick={()=>navigate('sources')}>+ Add business info</button></div>
    <nav className={styles.tabs} role="tablist" aria-label="Business Brain sections">{sections.map((tab,index)=><button key={tab.id} type="button" role="tab"
      id={id+'-tab-'+tab.id} aria-selected={section===tab.id} aria-controls={id+'-panel-'+tab.id} tabIndex={section===tab.id?0:-1}
      onKeyDown={event=>keyboard(event,index)} onClick={()=>navigate(tab.id)}>{tab.label}{tab.id==='sources'&&summary.pending>0&&<span>{summary.pending}</span>}</button>)}</nav>

    {sections.map(tab=><div key={tab.id} id={id+'-panel-'+tab.id} role="tabpanel" aria-labelledby={id+'-tab-'+tab.id} hidden={section!==tab.id}>
      {visited.has(tab.id)&&<>
        {tab.id==='overview'&&<>
          <section className={styles.startGuide} id="guide">
            <div className={styles.sectionHeading}><div><span className={styles.kicker}>A CLEAR PATH TO YOUR FIRST CUSTOMER</span><h2>{hasKnowledge?'Keep your receptionist ready':'Get your AI ready in a few steps'}</h2>
              <p>Your source supplies the facts. You review them, then your AI helps customers.</p></div>
              <button type="button" aria-expanded={guide} onClick={()=>setGuide(!guide)}>{guide?'Hide guide':'Show setup guide'}</button></div>
            {guide&&<ol className={styles.guideSteps}>
              <li><span>01</span><strong>Add information</strong><p>A website, catalog or file.</p><button type="button" onClick={()=>navigate('sources')}>{hasKnowledge||summary.pending?'Manage sources':'Start here'} →</button></li>
              <li><span>02</span><strong>Review & publish</strong><p>Correct the details before use.</p><button type="button" onClick={()=>{source(summary.pendingImports?'files':'website');navigate('sources');}}>{summary.pending?'Review draft':'Review source details'} →</button></li>
              <li><span>03</span><strong>Test your AI</strong><p>Try a few customer questions.</p><a href={'/b/'+slug} target="_blank" rel="noopener noreferrer">Open test chat ↗</a></li>
              <li><span>04</span><strong>Connect a channel</strong><p>Choose where customers chat.</p><a href={base+'/channels'}>{summary.channels?'Manage connections':'Connect when ready'} →</a></li>
            </ol>}
          </section>
          {summary.pending>0&&<section className={styles.reviewNotice} role="status"><span aria-hidden="true">◷</span><div><strong>{summary.pending} {summary.pending===1?'draft needs':'drafts need'} your review</strong><p>These changes are not live yet. Check and approve them before the AI uses them.</p></div>
            <button type="button" onClick={()=>{source(summary.pendingImports?'files':'website');navigate('sources');}}>Review draft →</button></section>}
          <div className={styles.knowledgeStats} aria-label="Published knowledge counts">{[
            {value:summary.products,label:'Products',target:'catalog'},{value:summary.services,label:'Services',target:'catalog'},
            {value:summary.answers,label:'Saved answers',target:'answers'},{value:summary.pages,label:'Website pages',target:'sources'},
          ].map(item=><button type="button" key={item.label} onClick={()=>navigate(item.target as Section)}><span>{item.label}<span aria-hidden="true">↗</span></span><strong>{item.value.toLocaleString()}</strong><small>Published for your AI</small></button>)}</div>
          <div className={styles.overviewGrid}>
            <section className={styles.card}><div className={styles.sectionHeading}><div><h2>What your AI knows</h2><p className={styles.muted}>Business contacts captured from your published source.</p></div></div>
              {summary.facts.length?<dl className={styles.factList}>{summary.facts.slice(0,6).map((fact,index)=><div key={index}><dt>{({email:'Email',phone:'Phone',contact_name:'Public contact',owner:'Owner',founder:'Founder'} as Record<string,string>)[fact.kind]??fact.kind}</dt><dd>{fact.value}<a href={fact.url} target="_blank" rel="noopener noreferrer" aria-label={'Source for '+fact.value}>Source ↗</a></dd></div>)}</dl>
                :<p className={styles.muted}>No published contact details yet. Add a source or a verified customer answer.</p>}
              <a className={styles.textLink} href={base+'/settings#profile'}>Edit business profile →</a></section>
            <section className={styles.card}><h2>Quick checks</h2><p className={styles.muted}>Keep the facts useful and current.</p>
              <ul className={styles.checks}><li><span className={summary.partial?styles.amberDot:styles.greenDot}/><div><strong>{summary.partial?'Catalog coverage is partial':'Review your source coverage'}</strong><p>{summary.partial?'Some pages were unavailable or the scan limit was reached.':'A scan captures the pages it can read, not guaranteed live stock.'}</p><button type="button" onClick={()=>navigate('sources')}>View source status →</button></div></li>
                <li><span className={styles.purpleDot}/><div><strong>{summary.media?.without_photos?summary.media.without_photos+' products without photos':'Check product photos & options'}</strong><p>Review sizes, colors and images together for each item.</p><button type="button" onClick={()=>navigate('catalog')}>Browse published products →</button></div></li>
                <li><span className={styles.purpleDot}/><div><strong>Make your receptionist sound like you</strong><p>Review its business category and tone preferences.</p><a href={base+'/settings#receptionist-instructions'}>AI instructions →</a></div></li></ul>
            </section>
          </div>
        </>}

        {tab.id==='sources'&&<>
          <div className={styles.sectionIntro}><h2>Add or refresh your sources</h2><p>Review each import before your AI uses it.</p>
            <div className={settingsStyles.brainActions}>
              {Boolean(summary.publishedAt||summary.website||summary.pages||summary.products||informational.length)&&
                <WorkspaceBrainActions slug={slug} revision={revision} action="remove-sources"/>}
            </div>
          </div>
          {syncEnabled?<>
            <div className={styles.sourceChoices} role="group" aria-label="Import source type"><button type="button" aria-pressed={sourceMode==='website'} onClick={()=>source('website')}><span aria-hidden="true">↗</span><strong>Website</strong><small>Read your site and schedule updates.</small></button>
              <button type="button" aria-pressed={sourceMode==='csv'} onClick={()=>source('csv')}><span aria-hidden="true">▦</span><strong>Catalog CSV</strong><small>Import a product catalog with variants.</small></button>
              <button type="button" aria-pressed={sourceMode==='files'} onClick={()=>source('files')}><span aria-hidden="true">↑</span><strong>Documents & photos</strong><small>Menus, price lists and business files.</small></button></div>
            <div hidden={sourceMode==='files'}>{(sourcesVisited.has('website')||sourcesVisited.has('csv'))&&<BusinessDataSync slug={slug} timezone={timezone} sourceMode={sourceMode==='csv'?'csv':'website'}/>}</div>
            <div hidden={sourceMode!=='files'}>{sourcesVisited.has('files')&&<SmartImport slug={slug} allowWebsite={false} active={section==='sources'&&sourceMode==='files'}/>}</div>
          </>:<SmartImport slug={slug} initialMode="website" active={section==='sources'}/>}
          {!!summary.sourcePages.length&&<section className={styles.card}><h2>Published website pages</h2><p className={styles.muted}>These pages supply business details and policies to the AI.</p><ul className={styles.sourcePages}>{summary.sourcePages.map(page=><li key={page.url}><a href={page.url} target="_blank" rel="noopener noreferrer">{page.title||page.url} ↗</a></li>)}</ul></section>}
        </>}

        {tab.id==='catalog'&&<><BusinessCatalog slug={slug}/><section className={styles.card}><div className={styles.sectionHeading}><div><h2>Services</h2><p className={styles.muted}>Informational listings explain your services. Only configured bookable services can make appointments.</p></div><a className={styles.textLink} href={base+'/settings#services'}>Manage bookable services →</a></div>
          {informational.length?<ul className={styles.serviceList}>{informational.map(service=><li key={service.id}>
            <strong>{service.name}</strong>{service.description&&<span>{service.description}</span>}
            <span>{service.price_text||'Price '+service.price_mode.replaceAll('_',' ')} · {service.duration_text||'Duration '+service.duration_mode.replaceAll('_',' ')}</span>
            <div className={settingsStyles.brainActions}>
              <WorkspaceBrainActions slug={slug} revision={revision} action="edit-note" listing={service}/>
              <WorkspaceBrainActions slug={slug} revision={revision} action="remove-note" listing={service}/>
            </div>
          </li>)}</ul>:<p className={styles.muted}>No informational service listings yet. You can add a service menu from Add sources.</p>}</section></>}
        {tab.id==='answers'&&<BusinessFaqs slug={slug} onPublished={()=>router.refresh()}/>}
        {tab.id==='improve'&&<><div className={styles.sectionIntro}><h2>Help your AI answer more customer questions</h2><p>Add missing facts in Saved answers, or review optional suggestions from your team’s replies.</p><button className="btn btn-secondary" type="button" onClick={()=>navigate('answers')}>+ Add a verified answer</button></div><LearningCenter slug={slug}/></>}
      </>}
    </div>)}
  </div>;
}
