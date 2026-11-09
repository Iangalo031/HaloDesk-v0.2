import type {PreviewProduct, WebsiteObservation} from './preview-catalog';
import {normalizeProductPhoto} from './product-media';

export const catalogColorVersion = '1';
export const colorFamilies = ['black','white','off_white','gray','beige','brown','blue','navy','green','yellow','orange','red','pink','purple','gold','silver'] as const;
export type ColorFamily = typeof colorFamilies[number];
export type CatalogColor = {
  label: string;
  families: ColorFamily[];
  basis: 'label' | 'photo' | 'unknown';
  reason?: 'no_variant_photo' | 'budget' | 'unavailable' | 'unclear' | 'disabled';
  imageUrl?: string;
  imageHash?: string;
  checkedAt?: string;
};
export type CatalogColors = {version: string; entries: CatalogColor[]; search: string};
export type ColorPhoto = {label: string; photo: {url: string; thumbnailUrl?: string}; source: WebsiteObservation};

const key = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const vocabulary: Record<ColorFamily, readonly string[]> = {
  black: ['black','itim','onyx','ebony'], white: ['white','puti'], off_white: ['off white','offwhite','ivory','cream','creme'],
  gray: ['gray','grey','charcoal','abo'], beige: ['beige'], brown: ['brown','kayumanggi'],
  blue: ['blue','asul'], navy: ['navy'], green: ['green','berde','luntian'], yellow: ['yellow','dilaw'],
  orange: ['orange','kahel'], red: ['red','pula'], pink: ['pink','rosas'], purple: ['purple','violet','lila'],
  gold: ['gold','golden','ginto'], silver: ['silver','pilak'],
};
const has = (text: string, term: string) => (' '+text+' ').includes(' '+term+' ');

/** Search normalization preserves the shop's label. Ambiguous marketing words stay unresolved. */
export function labelColorFamilies(label: string): ColorFamily[] {
  let text = key(label);
  if (!text || /\b(?:assorted|random|surprise|varies|default|unknown|not specified|multicolou?r)\b/.test(text)) return [];
  const result = new Set<ColorFamily>();
  if (vocabulary.off_white.some(term=>has(text,term))) {
    result.add('off_white');
    for (const term of vocabulary.off_white) text=(' '+text+' ').replaceAll(' '+term+' ',' ').trim();
  }
  for (const family of colorFamilies) {
    if (family==='off_white') continue;
    if (vocabulary[family].some(term=>has(text,term))) result.add(family);
  }
  // Navy blue is one shade, not proof of a second selectable blue option.
  if (result.has('navy')) result.delete('blue');
  return [...result].slice(0,3);
}

export function requestedColorFamilies(question: string): ColorFamily[] {
  const text=key(question), result=new Set<ColorFamily>();
  for (const family of colorFamilies) for (const word of vocabulary[family]) {
    const position=(' '+text+' ').indexOf(' '+word+' ');
    if (position<0) continue;
    const before=text.slice(0,position).trim().split(' ').slice(-5).join(' ');
    if (/(?:^| )(?:not|without|except|avoid|ayaw|ayoko|huwag|wag|hindi|don t want|do not want)(?: (?:in|a|the|na|ng|color|kulay|sa|ko|gusto))*$/.test(before)) continue;
    if (family==='white'&&/\b(?:off white|offwhite)\b/.test(text)) continue;
    result.add(family);
  }
  return [...result];
}

export function productColorLabels(product: PreviewProduct): string[] {
  const unique=new Map<string,string>();
  for (const label of [...(product.details?.colors??[]),...(product.variants??[]).flatMap(v=>v.color?[v.color]:[])]) {
    if (typeof label!=='string') continue;
    const clean=label.replace(/[\p{Cc}<>]/gu,' ').replace(/\s+/g,' ').trim().slice(0,50);
    if (/^(?:default|n a|unknown|not specified|assorted|random)$/i.test(key(clean))) continue;
    if (key(clean)&&!unique.has(key(clean))) unique.set(key(clean),clean);
  }
  return [...unique.values()].slice(0,24);
}

/** Prefer an explicitly paired variant image. Never apply a generic photo to several color options. */
export function productColorPhoto(product: PreviewProduct, label: string) {
  const candidates=[
    ...(product.colorPhotos??[]).filter(item=>key(item.label)===key(label)).map(item=>item.photo),
    ...(product.variants??[]).filter(item=>item.color&&key(item.color)===key(label)&&item.photo).map(item=>item.photo),
  ].flatMap(value=>normalizeProductPhoto(value)??[]);
  // Several paired images can be normal angles of the same variant. Use its first
  // published image; never borrow an image from a different color label.
  if (candidates.length) return candidates[0];
  const labels=productColorLabels(product);
  if (labels.length===1&&key(labels[0])===key(label)) return normalizeProductPhoto(product.photo);
}

export function productColors(product: PreviewProduct): CatalogColor[] {
  const stored=product.catalogColors?.version===catalogColorVersion?product.catalogColors.entries:[];
  return productColorLabels(product).map(label=>{
    const families=labelColorFamilies(label);
    if (families.length) return {label,families,basis:'label' as const};
    const saved=Array.isArray(stored)?stored.find(entry=>key(entry.label)===key(label)):undefined;
    const photo=productColorPhoto(product,label);
    if (saved?.basis==='photo'&&saved.imageUrl===photo?.url&&/^[a-f0-9]{64}$/.test(saved.imageHash??'')&&
        Array.isArray(saved.families)&&saved.families.length>0&&saved.families.length<=3&&
        saved.families.every(family=>(colorFamilies as readonly string[]).includes(family))) {
      return {...saved,label,families:[...new Set(saved.families)]};
    }
    return {label,families:[],basis:'unknown' as const,...(saved?.reason?{reason:saved.reason}:{})};
  });
}

export function colorSearchText(entries: CatalogColor[]) {
  return [...new Set(entries.flatMap(entry=>entry.families))].map(family=>family.replaceAll('_','')).join(' ');
}

export function matchesRequestedColor(product: PreviewProduct, wanted: ColorFamily[]) {
  return productColors(product).some(entry=>entry.families.some(family=>wanted.includes(family)||family==='navy'&&wanted.includes('blue')));
}

export function photoForColorRequest(product: PreviewProduct, question: string) {
  const wanted=requestedColorFamilies(question);
  if (!wanted.length) return normalizeProductPhoto(product.photo);
  const matches=productColors(product).filter(entry=>entry.families.some(family=>wanted.includes(family)||family==='navy'&&wanted.includes('blue')));
  if(matches.length!==1) return;
  return productColorPhoto(product,matches[0].label);
}

/** A follow-up can name its color in the grounded answer rather than repeating
 * it in the question. Select only an exact listed label, never a generated URL. */
export function photoForProductReply(product:PreviewProduct,question:string,reply:string) {
  const lines=reply.replace(/https?:\/\/\S+/g,'').split('\n');
  const named=lines.filter(line=>key(line).includes(key(product.name)));
  const content=' '+key((named.length?named:lines).join(' '))+' ';
  const labels=productColorLabels(product).filter(label=>content.includes(' '+key(label)+' '));
  const precise=labels.filter(label=>!labels.some(other=>other!==label&&key(other).includes(key(label))));
  if(precise.length===1)return productColorPhoto(product,precise[0]);
  return photoForColorRequest(product,question);
}
