'use client';
import {useEffect,useState,type FormEvent} from 'react';
import type {PreviewProduct} from '@/lib/preview-catalog';
import type {ProductCard} from '@/lib/product-media';
import AssistantMessage from './AssistantMessage';
import SidePanel from './SidePanel';
import styles from './business-brain.module.css';

type Product=PreviewProduct&{card?:ProductCard};
type Catalog={page:number;total:number;partial:boolean;publishedAt:string|null;products:Product[]};
export default function BusinessCatalog({slug}:{slug:string}) {
  const [catalog,setCatalog]=useState<Catalog|null>(null),[page,setPage]=useState(1),[query,setQuery]=useState(''),[search,setSearch]=useState('');
  const [busy,setBusy]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState<Product|null>(null);
  useEffect(()=>{
    const controller=new AbortController();setBusy(true);setError('');
    void fetch('/api/owner/catalog?slug='+encodeURIComponent(slug)+'&page='+page+'&q='+encodeURIComponent(search),{cache:'no-store',signal:controller.signal})
      .then(async response=>{const data=await response.json();if(!response.ok)throw new Error(data.error??'Could not load products.');if(!controller.signal.aborted)setCatalog(data);})
      .catch(reason=>{if(!controller.signal.aborted)setError(reason.message);}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>controller.abort();
  },[slug,page,search]);
  const submit=(event:FormEvent)=>{event.preventDefault();setSearch(query.trim());setPage(1);};
  return <section className={styles.card}>
    <div className={styles.sectionHeading}><div><h2>Published products</h2><p className={styles.muted}>See the catalog details your AI can use. Open an item to check its options and photos.</p></div>
      <span className={styles.countBadge}>{catalog?.total??'…'} items</span></div>
    <form className={styles.search} onSubmit={submit}><label className={styles.srOnly} htmlFor="catalog-search">Search published products</label>
      <input id="catalog-search" value={query} onChange={event=>setQuery(event.target.value)} maxLength={80} placeholder="Search by product name…"/>
      <button type="submit" disabled={busy}>Search</button>{search&&<button type="button" disabled={busy} onClick={()=>{setQuery('');setSearch('');setPage(1);}}>Clear</button>}
    </form>
    {busy&&<p role="status" className={styles.muted}>Loading your catalog…</p>}
    {error&&<p role="alert" className="v4-warning">{error}</p>}
    {catalog?.partial&&<p className={styles.inlineNote}>Partial catalog: some pages could not be read or the scan limit was reached.</p>}
    {!busy&&catalog&&!catalog.products.length&&<div className={styles.emptyState}>
      <span aria-hidden="true">◇</span><h3>{search?'No matching product names':'Your published catalog will appear here'}</h3>
      <p>{search?'Try another name or clear the search.':'Add your website or catalog CSV, review the import, then publish it.'}</p>
      {!search&&<a href="#sources">Add a source →</a>}
    </div>}
    {!!catalog?.products.length&&<div className={styles.productRows}>{catalog.products.map(product=>{
      const sizes=product.details?.sizes??[],colors=product.details?.colors??[];
      return <button className={styles.productRow} key={product.url??product.name} type="button" onClick={()=>setSelected(product)}>
        <span className={styles.productSymbol} aria-hidden="true">◇</span>
        <span className={styles.productInfo}><strong>{product.name}</strong><small>{[product.category,
          sizes.length?sizes.join(', '):null,colors.length?colors.slice(0,4).join(' · '):null].filter(Boolean).join(' / ')||'Open to review captured details'}</small></span>
        <span className={styles.productPhotoCount}>{product.gallerySummary?.count??(product.photo?1:0)} photos <span aria-hidden="true">›</span></span>
      </button>;
    })}</div>}
    {catalog&&catalog.total>20&&<div className={styles.pagination}><button type="button" disabled={busy||page<=1} onClick={()=>setPage(page-1)}>← Previous</button>
      <span>Page {page} of {Math.ceil(catalog.total/20)}</span><button type="button" disabled={busy||page*20>=catalog.total} onClick={()=>setPage(page+1)}>Next →</button></div>}
    {catalog?.publishedAt&&<p className={styles.fine+' '+styles.updated}>Published snapshot · {new Date(catalog.publishedAt).toLocaleDateString()}. Prices and stock can change on the store.</p>}
    <SidePanel open={!!selected} onClose={()=>setSelected(null)} title={selected?.name??'Product details'} description="The published details captured from your source.">
      {selected&&<>
        <p className={styles.muted}>{selected.description||'No description was captured for this item.'}</p>
        {selected.card?<AssistantMessage content="" products={[selected.card]}/>:selected.url&&<a href={selected.url} target="_blank" rel="noopener noreferrer">Open product page ↗</a>}
        <dl className={styles.factList}><div><dt>Listed sizes</dt><dd>{selected.details?.sizes.join(', ')||'Not captured'}</dd></div>
          <div><dt>Listed colors</dt><dd>{selected.details?.colors.join(', ')||'Not captured'}</dd></div>
          <div><dt>Size chart</dt><dd>{selected.details?.sizeChart?.measurements??(selected.details?.sizeChart?'A chart was indicated; open the source for its measurements.':'Not captured')}</dd></div></dl>
        {!!selected.variants?.length&&<div className={styles.variantList}><h3>Captured offers & variants</h3><p className={styles.fine}>These are the exact combinations in the source, not a live inventory check.</p>
          <ul>{selected.variants.map((variant,index)=><li key={index}>{[variant.size,variant.color,variant.sku,
            variant.price?variant.price.currency+' '+variant.price.amount:null,variant.stock?.replaceAll('_',' ')].filter(Boolean).join(' · ')||'Details not provided'}</li>)}</ul></div>}
      </>}
    </SidePanel>
  </section>;
}
