/** Small shared presentation grammar. Model/source HTML is always literal text. */
import {normalizeGalleryCards, normalizeProductCards, productCardPhoto, splitMessageMedia, visibleProductCards, type GalleryCard, type ProductCard} from './product-media';
import {mountProductPhotos} from './product-gallery-view';

export type MessageLink = {label: string; url: string};
export type MessageSpan = {text: string; url?: string};
export type MessageBlock =
  | {kind: 'paragraph'; spans: MessageSpan[]}
  | {kind: 'list'; ordered: boolean; checked: boolean; start: number; items: MessageSpan[][]};

const listItemPattern = /^ {0,3}(?:(?:[-•*][ \t]+)?(✅)|[-•*]|(\d{1,2})[.)])[ \t]+(.+)$/;

/** Ordered list markers are presentation, so factual checks use the item text. */
export function withoutListOrdinals(text: string): string {
  return text.replace(/\r\n?/g, '\n').split('\n').map(line => {
    const item = line.match(listItemPattern);
    return item?.[2] ? item[3] : line;
  }).join('\n');
}

export function messageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || /[\s<>\\]/.test(value)) return;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return;
    return url.href.replace(/[()]/g, char => char === '(' ? '%28' : '%29');
  } catch { return; }
}

// Only the server creates these links from approved evidence. Encoding parentheses
// keeps genuine product paths intact without letting them break the link syntax.
export function messageLink(text: string, url: string) {
  const href = messageUrl(url);
  if (!href) return text;
  return `[${text.replace(/[\\\[\]]/g, '\\$&')}](${href.replace(/[()]/g, char => char === '(' ? '%28' : '%29')})`;
}

function inlineSpans(text: string): MessageSpan[] {
  const spans: MessageSpan[] = [];
  const pattern = /\[((?:\\.|[^\]\\\n])+)\]\(([^\s()<>]+)\)/g;
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    const url = messageUrl(match[2]);
    if (!url) continue;
    if (match.index! > offset) spans.push({text: text.slice(offset, match.index)});
    spans.push({text: match[1].replace(/\\([\\\[\]])/g, '$1'), url});
    offset = match.index! + match[0].length;
  }
  if (offset < text.length) spans.push({text: text.slice(offset)});
  return spans;
}

export function messagePresentation(content: string, links: MessageLink[] = [], products?: unknown, galleryCards?: unknown) {
  const saved = splitMessageMedia(content);
  const cards = products === undefined ? saved.cards : normalizeProductCards(products);
  const galleries = galleryCards === undefined ? saved.galleries : normalizeGalleryCards(galleryCards);
  const blocks: MessageBlock[] = [], sourceLinks: MessageLink[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({kind: 'paragraph', spans: inlineSpans(paragraph.join('\n'))});
    paragraph = [];
  };
  for (const line of saved.text.replace(/\r\n?/g, '\n').split('\n')) {
    const namedSource = line.startsWith('Source · ') ? inlineSpans(line.slice('Source · '.length)) : [];
    if (namedSource.length === 1 && namedSource[0].url) {
      flush(); sourceLinks.push({label: namedSource[0].text, url: namedSource[0].url}); continue;
    }
    const legacySource = line.match(/^Source · (https?:\/\/\S+)$/);
    const legacyUrl = legacySource && messageUrl(legacySource[1]);
    if (legacyUrl) {
      flush();
      const url = new URL(legacyUrl);
      sourceLinks.push({label: `${url.hostname}${url.pathname}`, url: legacyUrl});
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    const bullet = line.match(listItemPattern);
    if (bullet) {
      flush();
      const checked = !!bullet[1], ordered = !!bullet[2], start = Number(bullet[2] || 1);
      const item = inlineSpans((checked ? '✅ ' : '') + bullet[3]);
      const previous = blocks.at(-1);
      if (previous?.kind === 'list' && previous.checked === checked && previous.ordered === ordered &&
          (!ordered || start === previous.start + previous.items.length)) {
        previous.items.push(item);
      } else blocks.push({kind: 'list', ordered, checked, start, items: [item]});
    } else paragraph.push(line);
  }
  flush();
  const inlineUrls = new Set(blocks.flatMap(block => block.kind === 'paragraph' ? block.spans : block.items.flat()).flatMap(span => span.url ? [span.url] : []));
  for (const card of cards) inlineUrls.add(card.url);
  for (const gallery of galleries) inlineUrls.add(gallery.url);
  const unique = new Map<string, MessageLink>();
  for (const link of [...(Array.isArray(links) ? links : []), ...sourceLinks]) {
    const url = messageUrl(link?.url);
    if (url && typeof link.label === 'string' && link.label.trim() && !inlineUrls.has(url) && !unique.has(url)) {
      unique.set(url, {label: link.label.slice(0, 200), url});
    }
  }
  return {blocks, links: [...unique.values()].slice(0, 4), cards, galleries};
}

// Keep generated presentation syntax out of model history and owner snippets.
// Call only for assistant messages, never reinterpret customer or staff wording.
export function messagePlainText(content: string): string {
  return messagePresentation(content).blocks.map(block => block.kind === 'paragraph'
    ? block.spans.map(span => span.text).join('')
    : block.items.map((item, index) => {
      const prefix = block.ordered ? `${block.start + index}. ` : block.checked ? '' : '- ';
      return prefix + item.map(span => span.text).join('');
    }).join('\n')
  ).join('\n\n');
}

export function messageForConversation(content: string): string {
  const {text, cards, galleries} = splitMessageMedia(content);
  const history = [messagePlainText(text)];
  if (cards.length) {
    const order = cards.map((card, index) => `${index + 1}. ${card.name}`).join('\n');
    history.push('Product cards shown (display order):\n' + order);
  }
  if (galleries.length) history.push('Gallery photos shown: ' + galleries.map(gallery => gallery.name).join(', '));
  return history.join('\n\n');
}

function appendProductCards(body: HTMLElement, cards: ProductCard[]) {
  const doc = body.ownerDocument;
  const single = cards.length === 1;
  const group = doc.createElement('div');
  group.className = 'hd-product-cards';

  function list(items: ProductCard[], start: number) {
    const result = doc.createElement('ol');
    result.className = 'hd-product-list';
    result.start = start;
    result.setAttribute('aria-label', 'Products');
    items.forEach((card, index) => {
      const row = doc.createElement('li');
      const link = doc.createElement('a');
      link.className = single ? 'hd-product-card hd-product-card-single' : 'hd-product-card';
      link.href = card.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const source = productCardPhoto(card, single);
      if (source) {
        const image = doc.createElement('img');
        image.className = 'hd-product-image';
        image.alt = `Catalog photo of ${card.name}`;
        image.width=single?232:62;image.height=single?174:66;
        image.loading = 'lazy';
        image.decoding = 'async';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => { image.hidden = true; }, {once: true});
        image.src = source;
        link.append(image);
      }
      const title = doc.createElement('span');
      title.className = 'hd-product-title';
      title.textContent = single ? card.name : `${start + index}. ${card.name}`;
      const view = doc.createElement('small');
      view.textContent = 'View product ↗';
      title.append(view);
      link.append(title);
      row.append(link);
      if(card.photoGallery){
        const toggle=doc.createElement('button');toggle.type='button';toggle.className='hd-photo-toggle';
        toggle.textContent=`View ${card.photoGallery.count} photos`;toggle.setAttribute('aria-expanded','false');
        let viewer:HTMLElement|undefined,dispose:(()=>void)|undefined;
        toggle.addEventListener('click',()=>{
          if(viewer){dispose?.();viewer.remove();viewer=undefined;toggle.textContent=`View ${card.photoGallery!.count} photos`;
            toggle.setAttribute('aria-expanded','false');link.querySelector('img')?.removeAttribute('hidden');return;}
          link.querySelector('img')?.setAttribute('hidden','');
          viewer=doc.createElement('div');row.append(viewer);toggle.textContent='Close photos';toggle.setAttribute('aria-expanded','true');
          dispose=mountProductPhotos(viewer,card.photoGallery!.href,card.name,{productUrl:card.url,focusUrl:card.photo?.url});
        });
        row.append(toggle);
      }
      result.append(row);
    });
    return result;
  }

  group.append(list(cards.slice(0, visibleProductCards), 1));
  if (cards.length > visibleProductCards) {
    const more = doc.createElement('button');more.type='button';more.className='hd-photo-toggle';
    more.textContent = `Show ${cards.length - visibleProductCards} more`;more.setAttribute('aria-expanded','false');
    let extra:HTMLElement|undefined;
    more.addEventListener('click',()=>{
      if(extra){extra.remove();extra=undefined;more.textContent=`Show ${cards.length-visibleProductCards} more`;more.setAttribute('aria-expanded','false');}
      else {extra=list(cards.slice(visibleProductCards),visibleProductCards+1);group.append(extra);more.textContent='Show fewer products';more.setAttribute('aria-expanded','true');}
    });
    group.append(more);
  }
  body.append(group);
}

function appendGalleryCards(body: HTMLElement, galleries: GalleryCard[]) {
  const doc = body.ownerDocument;
  const group = doc.createElement('div');
  group.className = 'hd-answer-galleries';
  group.setAttribute('aria-label', 'Work samples');
  for (const gallery of galleries) {
    const link = doc.createElement('a');
    link.className = 'hd-answer-gallery';
    link.href = gallery.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const photos = doc.createElement('span');
    photos.className = 'hd-gallery-photos';
    for (const photo of gallery.photos) {
      const image = doc.createElement('img');
      image.className = 'hd-gallery-photo';
      image.alt = photo.alt ?? 'Work sample from ' + gallery.name;
      image.loading = 'lazy';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => { image.hidden = true; }, {once: true});
      image.src = photo.thumbnailUrl ?? photo.url;
      photos.append(image);
    }
    const label = doc.createElement('span');
    label.className = 'hd-gallery-name';
    label.textContent = gallery.name + ' ↗';
    link.append(photos, label);
    group.append(link);
  }
  body.append(group);
}

/** Plain DOM counterpart of AssistantMessage; no innerHTML or HTML interpretation. */
export function renderAssistantMessage(element: HTMLElement, content: string, links?: MessageLink[], products?: unknown, galleries?: unknown) {
  const doc = element.ownerDocument, body = doc.createElement('div');
  body.className = 'hd-answer';
  const presentation = messagePresentation(content, links, products, galleries);
  function appendSpans(parent: HTMLElement, spans: MessageSpan[]) {
    for (const span of spans) {
      if (!span.url) { parent.append(doc.createTextNode(span.text)); continue; }
      const anchor = doc.createElement('a');
      anchor.href = span.url; anchor.textContent = span.text;
      anchor.target = '_blank'; anchor.rel = 'noopener noreferrer';
      parent.append(anchor);
    }
  }
  for (const block of presentation.blocks) {
    if (block.kind === 'paragraph') {
      const paragraph = doc.createElement('p'); appendSpans(paragraph, block.spans); body.append(paragraph);
    } else {
      const list = doc.createElement(block.ordered ? 'ol' : 'ul');
      if (block.ordered) list.setAttribute('start', String(block.start));
      if (block.checked) {
        list.className = 'hd-answer-checklist';
        list.setAttribute('role', 'list');
      }
      for (const spans of block.items) {
        const item = doc.createElement('li'); appendSpans(item, spans); list.append(item);
      }
      body.append(list);
    }
  }
  if (presentation.cards.length) appendProductCards(body, presentation.cards);
  if (presentation.galleries.length) appendGalleryCards(body, presentation.galleries);
  if (presentation.links.length) {
    const sources = doc.createElement('div'); sources.className = 'hd-answer-sources'; sources.setAttribute('aria-label', 'Sources');
    for (const link of presentation.links) appendSpans(sources, [{text: link.label, url: link.url}]);
    body.append(sources);
  }
  element.replaceChildren(body);
}

declare global {
  interface Window { HaloDeskMessageRenderer?: typeof renderAssistantMessage }
}
