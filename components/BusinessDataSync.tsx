'use client';

import {useEffect,useId,useState,type FormEvent} from 'react';
import {syncCsvHeaders,syncCsvLimitBytes,syncFrequencies,syncReviewPageSize,type SyncFrequency,type SyncState,type WebsiteBookingDrafts} from '@/lib/business-sync-model';
import type {GalleryCard} from '@/lib/product-media';
import styles from './business-brain.module.css';
import SidePanel from './SidePanel';
import {useRouter} from 'next/navigation';

const active = (state: SyncState | null) => state?.run?.status==='queued'||state?.run?.status==='running';
const labels:Record<NonNullable<SyncState['run']>['status'],string> = {
  queued:'Queued',running:'Scanning',review:'Ready to review',published:'Published',failed:'Scan failed',discarded:'Discarded',
};

async function requestSync(endpoint:string,init?:RequestInit):Promise<SyncState> {
  const response=await fetch(endpoint,{cache:'no-store',...init});
  const result=await response.json();
  if (!response.ok) throw new Error(response.status>=500?'We couldn’t load or finish this scan. Your saved information is unchanged. Try again, or use Documents & photos.':result.error||'We couldn’t complete this action. Please try again.');
  return result;
}
const actionRequest = (action:string,values:Record<string,unknown>={}) => ({
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values}),
});

function galleryCoverage(galleries:GalleryCard[]) {
  const photos=galleries.reduce((total,gallery)=>total+gallery.photos.length,0);
  return photos+' work-sample '+(photos===1?'photo':'photos')+(galleries.length?' from '+galleries.length+' '+(galleries.length===1?'gallery':'galleries'):'');
}

function SyncGalleryPreview({galleries,label}:{galleries:GalleryCard[];label:string}) {
  const [expanded,setExpanded]=useState(false);
  if(!galleries.length)return null;
  return <details className={styles.optional} onToggle={event=>setExpanded(event.currentTarget.open)}>
    <summary>{label}</summary>
    {expanded&&<div className={styles.syncGalleries}>
      {galleries.map(gallery=><article className={styles.syncGallery} key={gallery.url}>
        <a href={gallery.url} target="_blank" rel="noopener noreferrer">{gallery.name} ↗</a>
        <div className={styles.syncGalleryImages}>
          {gallery.photos.map((photo,index)=><a key={photo.url} href={photo.url} target="_blank" rel="noopener noreferrer"
            aria-label={photo.alt||gallery.name+' photo '+(index+1)}>
            <img src={photo.thumbnailUrl??photo.url} alt={photo.alt||gallery.name+' photo '+(index+1)}
              loading="lazy" decoding="async" referrerPolicy="no-referrer"/>
          </a>)}
        </div>
      </article>)}
    </div>}
  </details>;
}

function SyncBookingDrafts({booking,slug}:{booking:WebsiteBookingDrafts|null|undefined;slug?:string}){
  if(booking?.status==='unavailable')return <p className={styles.fine}>Service analysis is temporarily unavailable. Try another website sync to prepare booking drafts.</p>;
  const services=booking?.suggestions??[];
  if(!services.length)return null;
  return <div className={styles.bookingFound}>
    {slug&&<a className="btn btn-secondary" href={`/owner/${slug}/settings#services`}>Set up bookings ↗</a>}
    <details className={styles.optional}>
      <summary>Services found · {services.length}</summary>
      {!slug&&<p className={styles.fine}>Publish this sync to use these services in booking setup.</p>}
      <ul className={styles.syncServiceList}>
        {services.map(service=><li key={service.name}><div>
          <strong>{service.name}</strong>
          <small>{[
            service.price_text||(service.price!==null&&service.currency?service.currency+' '+service.price:''),
            service.duration_text||(service.duration_minutes!==null?service.duration_minutes+' minutes':''),
          ].filter(Boolean).join(' · ')||'Review booking details'}</small>
        </div>
        {slug&&<a href={`/owner/${slug}/settings?service=${encodeURIComponent(service.name)}#services`}>Booking setup</a>}
        </li>)}
      </ul>
    </details>
  </div>;
}

export default function BusinessDataSync({slug,timezone,sourceMode='website'}:{slug:string;timezone:string;sourceMode?:'website'|'csv'}) {
  const router=useRouter();
  const id=useId(),endpoint='/api/owner/business-sync?slug='+encodeURIComponent(slug);
  const [reloadKey,setReloadKey]=useState(0);
  const [state,setState]=useState<SyncState|null>(null),[url,setUrl]=useState(''),[frequency,setFrequency]=useState<SyncFrequency>('manual');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false);
  const [page,setPage]=useState(1),[csv,setCsv]=useState<File|null>(null);
  const [reviewOpen,setReviewOpen]=useState(false);
  const scanning=active(state),local=state?.local_worker;
  const run=state?.run,review=state?.review;
  const publishedGalleries=state?.published.galleries??[],reviewGalleries=review?.galleries??[];
  const bookingDraftCount=review?.booking?.suggestions.length??0;
  const locked=busy||!state||scanning||run?.status==='review';
  const dirty=url.trim()!==(state?.settings?.website_url??'')||frequency!==(state?.settings?.frequency??'manual');

  useEffect(()=>{
    const controller=new AbortController();
    void requestSync(endpoint,{signal:controller.signal}).then(next=>{
      if(controller.signal.aborted)return;
      setState(next);setUrl(next.settings?.website_url??'');setFrequency(next.settings?.frequency??'manual');
    }).catch(reason=>{if(!controller.signal.aborted)setError(reason.message);});
    return ()=>controller.abort();
  },[endpoint,reloadKey]);

  useEffect(()=>{
    if(!scanning)return;
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next=await requestSync(endpoint,{...(local?actionRequest('advance'):{}),signal:controller.signal});
        if(controller.signal.aborted)return;
        setState(next);setError('');
        if(next.run?.status==='published')router.refresh();
        if(active(next))timer=setTimeout(()=>void poll(),5_000);
      } catch (reason) {
        if(controller.signal.aborted)return;
        setError(reason instanceof Error?reason.message:'Could not check the sync.');
        timer=setTimeout(()=>void poll(),10_000);
      }
    }
    timer=setTimeout(()=>void poll(),local?300:3_000);
    return ()=>{controller.abort();clearTimeout(timer);};
  },[endpoint,scanning,local]);

  async function mutate(init:RequestInit) {
    setBusy(true);setError('');
    try {
      const next=await requestSync(endpoint,init);
      setState(next);setPage(1);setConfirmed(false);
      if(next.run?.status==='published'||next.run?.status==='discarded'){setReviewOpen(false);router.refresh();}
      return next;
    } catch (reason) {
      setError(reason instanceof Error?reason.message:'The sync action failed.');
    } finally {setBusy(false);}
  }
  async function save(event:FormEvent) {
    event.preventDefault();
    const next=await mutate(actionRequest('configure',{url:url.trim(),frequency}));
    if(next?.settings){setUrl(next.settings.website_url);setFrequency(next.settings.frequency);}
  }
  async function scan(event:FormEvent) {
    event.preventDefault();setBusy(true);setError('');
    try {
      if(dirty){
        const next=await requestSync(endpoint,actionRequest('configure',{url:url.trim(),frequency}));
        setState(next);
      }
      const started=await requestSync(endpoint,actionRequest('start'));
      setState(started);setPage(1);setConfirmed(false);
    }catch(reason){setError(reason instanceof Error?reason.message:'Could not start the website scan.');}
    finally{setBusy(false);}
  }
  async function upload(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!csv||csv.size>syncCsvLimitBytes){setError('Choose a catalog CSV up to 2 MB.');return;}
    const form=event.currentTarget;
    const body=new FormData();body.set('file',csv);
    const next=await mutate({method:'POST',body});
    if(next){setCsv(null);form.reset();}
  }
  async function reviewPage(nextPage:number) {
    setBusy(true);setError('');
    try {
      const next=await requestSync(endpoint+'&review_page='+nextPage);
      setState(next);setPage(nextPage);
    } catch (reason) {
      setError(reason instanceof Error?reason.message:'Could not load that page.');
    } finally {setBusy(false);}
  }
  const date=(value:string)=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:timezone}).format(new Date(value));

  return <section className={styles.card} aria-labelledby={id+'-title'}>
    <h2 id={id+'-title'}>{sourceMode==='csv'?'Import a product catalog':'Website & catalog sync'}</h2>
    <p className={styles.muted}>{sourceMode==='csv'?'Use a catalog export to supply exact product names, variants and photo links.':'Scan your public site, review the captured details, then choose when to refresh them.'}</p>
    {sourceMode==='website'&&<form className={styles.form} onSubmit={scan}>
      <label htmlFor={id+'-website'}>Public website homepage</label>
      <p className={styles.muted}>Sell on Lazada or Shopee? Use a catalog CSV with products from your own shop.</p>
      <input id={id+'-website'} placeholder="https://yourbusiness.com" maxLength={2048} value={url}
        onChange={event=>setUrl(event.target.value)} disabled={locked} required/>
      <label htmlFor={id+'-frequency'}>Refresh schedule</label>
      <select id={id+'-frequency'} value={frequency} onChange={event=>setFrequency(event.target.value as SyncFrequency)} disabled={locked}>
        {Object.entries(syncFrequencies).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
      <div className={styles.syncActions}>
        <button className="btn" type="submit" disabled={locked||!url.trim()}>{busy?'Starting…':state?.settings?'Sync now →':'Scan website →'}</button>
        <button className="btn btn-secondary" type="button" disabled={locked||!dirty||!url.trim()} onClick={event=>void save(event)}>Save schedule only</button>
      </div>
    </form>}
    <div className={styles.syncStatus} role="status">
      {!state&&!error&&<p>Loading sync status…</p>}
      {state?.settings?.next_run_at&&<p>Next scheduled sync {date(state.settings.next_run_at)} ({timezone})</p>}
      {state?.settings&&!state.settings.approved&&frequency!=='manual'&&<p>Scheduled runs start after you publish the first website sync.</p>}
      {state?.published.website_at&&<p>Website last published {date(state.published.website_at)}</p>}
      {state?.published.catalog_at&&state.published.product_count>0&&<p>{state.published.product_count.toLocaleString()} published products · {date(state.published.catalog_at)}
        {state.published.limited?' · Partial coverage':''}</p>}
      {sourceMode==='website'&&state?.published.website_at&&<p><strong>Published work samples</strong> · {galleryCoverage(publishedGalleries)}</p>}
      {run&&<p><strong>{run.status==='running'&&run.discovered>0&&run.checked===run.discovered?'Preparing review':labels[run.status]}</strong> · {run.source==='csv'?'CSV catalog':'Website'}
        {run.discovered>0&&<> · {run.checked.toLocaleString()} of {run.discovered.toLocaleString()} URLs checked</>}
        {' · '}{run.product_count.toLocaleString()} catalog products
        {run.unavailable>0&&<> · {run.unavailable.toLocaleString()} unavailable URLs</>}
        {run.limited&&' · Scan limit reached'}</p>}
      {run?.error&&<p>{run.error}</p>}
      {run?.media&&run.product_count>0&&<p className={styles.fine}>
        Product photo links · {run.media.photos.toLocaleString()} · {run.media.with_photos.toLocaleString()} products with photos · {run.media.without_photos.toLocaleString()} without photos
        {run.media.capped>0&&<> · {run.media.capped.toLocaleString()} galleries reached a scan limit</>}.
        {' '}Product photo metadata {(run.media.metadata_bytes/1024).toFixed(1)} KB.
      </p>}
      {run&&Number(run.colors_checked)>0&&<details className={styles.optional}><summary>Color analysis & usage</summary><p className={styles.fine}>
        Color details checked: {run.colors_checked?.toLocaleString()} products · {run.color_requests??0} photo analyses · {run.color_cache_hits??0} reused results.
        {' '}{run.color_fetches??0} bounded image checks · {((run.color_image_bytes??0)/1_000_000).toFixed(2)} MB of successfully processed image payloads this run.
      </p></details>}
    </div>
    {sourceMode==='website'&&<SyncBookingDrafts booking={state?.published.booking} slug={slug}/>}
    {sourceMode==='website'&&<SyncGalleryPreview galleries={publishedGalleries} label="View published work samples"/>}
    {error&&<div className="v4-warning" role="alert"><p>{error}</p>{!state&&<button type="button" className="btn btn-secondary" onClick={()=>{setError('');setReloadKey(value=>value+1);}}>Try again</button>}</div>}
    {review&&run&&<div className={styles.reviewNotice} role="status"><div>
      <strong>Your {run.source==='csv'?'catalog import':'website scan'} is ready to review</strong>
      <p>{run.product_count} catalog products{bookingDraftCount>0?' · '+bookingDraftCount+' '+(bookingDraftCount===1?'service':'services')+' found':''}
        {run.source==='website'?' · '+galleryCoverage(reviewGalleries):''}</p>
    </div><button type="button" onClick={()=>setReviewOpen(true)}>Review draft →</button></div>}
    <SidePanel open={reviewOpen&&!!review} onClose={()=>setReviewOpen(false)} title="Review your catalog & source" description="Check captured details and coverage before publishing. Closing this panel keeps the draft.">
      {review&&run&&<div className={styles.reviewContent}>
      <h3>Review before publishing</h3>
      <p className={styles.muted}>{run.source==='csv'
        ?'This CSV supplies the catalog. A later website sync with products can refresh it.'
        :run.limited||run.unavailable
          ?'This scan has partial coverage. Publishing uses the products and pages captured in this run.'
          :'Approve this public source and its captured data. Complete future runs from this website can publish automatically.'}</p>
      <SyncBookingDrafts booking={review.booking}/>
      <SyncGalleryPreview galleries={reviewGalleries} label={'Review '+galleryCoverage(reviewGalleries)}/>
      {review.pages.length>0&&<details className={styles.optional}>
        <summary>Review {review.pages.length} website pages</summary>
        <ul className={styles.fileList}>{review.pages.map(item=><li key={item.url}>
          <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
          <p>{item.excerpt}</p>
        </li>)}</ul>
      </details>}
      {review.products.length>0&&<>
        <ul className={styles.fileList}>{review.products.map(item=><li key={item.url??item.name}>
          {item.url?<a href={item.url} target="_blank" rel="noopener noreferrer">{item.name}</a>:item.name}
          {item.variants?.length?<> · {item.variants.length} listed offers/options</>:null}
          {item.photo&&<> · <a href={item.photo.url} target="_blank" rel="noopener noreferrer">View photo</a></>}
          {item.gallerySummary&&<> · {item.gallerySummary.count} captured photos{item.gallerySummary.limited?' (partial gallery)':''}</>}
          {!!item.catalogColors?.entries.length&&<details>
            <summary>Review color matching</summary>
            <ul>{item.catalogColors.entries.map((entry,index)=><li key={index}>
              {entry.label} — {entry.basis==='unknown'?'Needs confirmation':entry.families.map(family=>family.replaceAll('_',' ')).join(' / ')}
              {entry.basis==='photo'?' (estimated from photo)':entry.basis==='label'?' (from color name)':''}
              {entry.imageUrl&&<> · <a href={entry.imageUrl} target="_blank" rel="noopener noreferrer">Variant photo</a></>}
            </li>)}</ul>
          </details>}
          {!!item.variants?.length&&<details>
            <summary>Review options</summary>
            <ul>{item.variants.map((variant,index)=><li key={index}>{[
              variant.sku,variant.size,variant.color,
              variant.price&&`${variant.price.currency} ${variant.price.amount}`,
              variant.stock?.replaceAll('_',' '),
            ].filter(Boolean).join(' · ')}</li>)}</ul>
          </details>}
        </li>)}</ul>
        {run.product_count>syncReviewPageSize&&<div className={styles.syncActions}>
          <button className="btn btn-secondary" type="button" disabled={busy||page<=1} onClick={()=>void reviewPage(page-1)}>Previous products</button>
          <span className={styles.fine}>Page {page} of {Math.ceil(run.product_count/syncReviewPageSize)}</span>
          <button className="btn btn-secondary" type="button" disabled={busy||page*syncReviewPageSize>=run.product_count} onClick={()=>void reviewPage(page+1)}>Next products</button>
        </div>}
      </>}
      <label className={styles.syncApproval}><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)} disabled={busy}/>
        I reviewed this sync and approve publishing the captured data.</label>
      <div className={styles.syncActions}>
        <button className="btn" type="button" disabled={busy||!confirmed} onClick={()=>void mutate(actionRequest('publish',{run_id:run.id,confirmed:true}))}>
          {run.limited||run.unavailable?'Publish partial sync':'Publish sync'}
        </button>
        <button className="btn btn-secondary" type="button" disabled={busy} onClick={()=>void mutate(actionRequest('discard',{run_id:run.id}))}>Discard review</button>
      </div>
    </div>}
    </SidePanel>
    {(sourceMode==='csv'||(run?.product_count??0)>0||(state?.published.product_count??0)>0)&&<details className={styles.optional}>
      <summary>How color matching works</summary>
      <p className={styles.fine}>Website sync reads color names first and analyzes photos only when a label is unclear and a suitable product/variant photo is available. Photo results are estimates, not confirmed stock or exact shades. Unchanged results are reused. Each website sync allows up to 12 new photo analyses and each business up to 40 per day (UTC); remaining unclear colors stay unconfirmed. CSV imports use their supplied color names without photo analysis.</p>
    </details>}
    <div className={styles.optional} hidden={sourceMode!=='csv'}>
      <h3>Catalog CSV</h3>
      <p className={styles.fine}>Use one row per option with a product name and public product URL. Stock values are in_stock, out_of_stock, preorder, or backorder.</p>
      <p>Optional gallery_image_urls: separate public HTTPS photo links with |. Each row's photos belong to that row's color/SKU when supplied. Up to 24 unique photos per product.</p>
      <p><a href={'data:text/csv;charset=utf-8,'+encodeURIComponent(syncCsvHeaders+'\n')} download="halodesk-catalog.csv">Download CSV template</a></p>
      <form className={styles.form} onSubmit={upload}>
        <label htmlFor={id+'-csv'}>Catalog file</label>
        <input id={id+'-csv'} type="file" accept=".csv,text/csv" disabled={locked} onChange={event=>setCsv(event.target.files?.[0]??null)}/>
        <button className="btn btn-secondary" disabled={locked||!csv}>Review CSV</button>
      </form>
    </div>
  </section>;
}
