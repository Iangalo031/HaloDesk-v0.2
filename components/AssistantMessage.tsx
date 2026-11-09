'use client';

import {Fragment,useState} from 'react';
import {messagePresentation, type MessageLink, type MessageSpan} from '@/lib/chat-message';
import {productCardPhoto, visibleProductCards, type GalleryCard, type ProductCard} from '@/lib/product-media';
import ProductPhotos from './ProductPhotos';

function spans(items: MessageSpan[]) {
  return items.map((item, index) => item.url
    ? <a key={index} href={item.url} target="_blank" rel="noopener noreferrer">{item.text}</a>
    : <Fragment key={index}>{item.text}</Fragment>);
}

function ProductItem({card,single,number}:{card:ProductCard;single:boolean;number:number}) {
  const [open,setOpen]=useState(false);
  const source=productCardPhoto(card,single);
  return <li><a className={single?'hd-product-card hd-product-card-single':'hd-product-card'}
    href={card.url} target="_blank" rel="noopener noreferrer">
    {source&&!open&&<img className="hd-product-image" src={source} alt={`Catalog photo of ${card.name}`}
      width={single?232:62} height={single?174:66} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={event=>{event.currentTarget.hidden=true;}}/>}
    <span className="hd-product-title">{single?card.name:`${number}. ${card.name}`}<small>View product ↗</small></span>
  </a>{card.photoGallery&&<>
    <button className="hd-photo-toggle" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      {open?'Close photos':`View ${card.photoGallery.count} photos`}
    </button>
    {open&&<ProductPhotos key={card.url+'|'+card.photoGallery.href+'|'+source} href={card.photoGallery.href} name={card.name} productUrl={card.url} focusUrl={card.photo?.url}/>}
  </>}</li>;
}

function ProductList({cards, start, single}: {cards: ProductCard[]; start: number; single: boolean}) {
  return <ol className="hd-product-list" start={start} aria-label="Products">{cards.map((card, index) => {
    return <ProductItem key={card.url} card={card} single={single} number={start+index}/>;
  })}</ol>;
}

export default function AssistantMessage({content, links, products, galleries}: {
  content: string; links?: MessageLink[]; products?: ProductCard[]; galleries?: GalleryCard[];
}) {
  const result = messagePresentation(content, links, products, galleries);
  const [more,setMore]=useState(false);
  return <div className="hd-answer">
    {result.blocks.map((block, index) => {
      if (block.kind === 'paragraph') return <p key={index}>{spans(block.spans)}</p>;
      const items = block.items.map((item, i) => <li key={i}>{spans(item)}</li>);
      if (block.ordered) return <ol key={index} start={block.start}>{items}</ol>;
      return <ul key={index} className={block.checked ? 'hd-answer-checklist' : undefined}
        role={block.checked ? 'list' : undefined}>{items}</ul>;
    })}
    {!!result.cards.length && <div className="hd-product-cards">
      <ProductList cards={result.cards.slice(0, visibleProductCards)} start={1} single={result.cards.length===1}/>
      {result.cards.length > visibleProductCards && <>
        <button className="hd-photo-toggle" type="button" aria-expanded={more} onClick={()=>setMore(!more)}>
          {more?'Show fewer products':`Show ${result.cards.length-visibleProductCards} more`}
        </button>
        {more&&<ProductList cards={result.cards.slice(visibleProductCards)} start={visibleProductCards+1} single={false}/>}
      </>}
    </div>}
    {!!result.galleries.length && <div className="hd-answer-galleries" aria-label="Work samples">
      {result.galleries.map(gallery => <a key={gallery.url} className="hd-answer-gallery"
        href={gallery.url} target="_blank" rel="noopener noreferrer">
        <span className="hd-gallery-photos">{gallery.photos.map(photo => <img key={photo.url}
          className="hd-gallery-photo" alt={photo.alt ?? 'Work sample from ' + gallery.name}
          loading="lazy" decoding="async" referrerPolicy="no-referrer" src={photo.thumbnailUrl ?? photo.url}
          onError={event=>{event.currentTarget.hidden=true;}}/>)}</span>
        <span className="hd-gallery-name">{gallery.name} ↗</span>
      </a>)}
    </div>}
    {!!result.links.length && <div className="hd-answer-sources" aria-label="Sources">{result.links.map(link =>
      <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>
    )}</div>}
  </div>;
}
