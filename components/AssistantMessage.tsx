import {Fragment} from 'react';
import {messagePresentation, type MessageLink, type MessageSpan} from '@/lib/chat-message';
import {productCardPhoto, visibleProductCards, type ProductCard} from '@/lib/product-media';

function spans(items: MessageSpan[]) {
  return items.map((item, index) => item.url
    ? <a key={index} href={item.url} target="_blank" rel="noopener noreferrer">{item.text}</a>
    : <Fragment key={index}>{item.text}</Fragment>);
}

function ProductList({cards, start, single}: {cards: ProductCard[]; start: number; single: boolean}) {
  return <ol className="hd-product-list" start={start} aria-label="Products">{cards.map((card, index) => {
    const source = productCardPhoto(card, single);
    return <li key={card.url}><a className={single?'hd-product-card hd-product-card-single':'hd-product-card'}
      href={card.url} target="_blank" rel="noopener noreferrer">
      {source && <img className="hd-product-image" src={source} alt={`Catalog photo of ${card.name}`}
        loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }}/>}
      <span className="hd-product-title">{single ? card.name : `${start + index}. ${card.name}`}
        <small>View product ↗</small>
      </span>
    </a></li>;
  })}</ol>;
}

export default function AssistantMessage({content, links, products}: {content: string; links?: MessageLink[]; products?: ProductCard[]}) {
  const result = messagePresentation(content, links, products);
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
      {result.cards.length > visibleProductCards && <details>
        <summary>Show {result.cards.length - visibleProductCards} more</summary>
        <ProductList cards={result.cards.slice(visibleProductCards)} start={visibleProductCards+1} single={false}/>
      </details>}
    </div>}
    {!!result.links.length && <div className="hd-answer-sources" aria-label="Sources">{result.links.map(link =>
      <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>
    )}</div>}
  </div>;
}
