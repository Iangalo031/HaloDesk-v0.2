import type {CheerioAPI} from 'cheerio';
import {catalogKey,catalogUrl,productUrlKey} from './preview-catalog';
import {productPhotoUrl} from './product-media';
import type {ProductGalleryPhoto} from './product-gallery';

/** Read public, serialized product props as JSON, never execute scripts or call hidden APIs. */
export function websiteProductStatePhotos($:CheerioAPI,page:URL,name:string) {
  const photos:ProductGalleryPhoto[]=[];
  let bytes=0,visited=0,limited=false;
  const frames:string[]=[];
  const roots:unknown[]=[];
  function parse(raw:string) {try {roots.push(JSON.parse(raw));} catch {/* Other JS/Flight rows are not JSON. */}}
  $('script').slice(0,160).each((_i,node)=>{
    const script=$(node),raw=script.text();
    bytes+=raw.length;
    if(bytes>600_000){limited=true;return false;}
    if(script.attr('id')==='__NEXT_DATA__')parse(raw);
    // Only the exact data-frame call is supported. No eval, string replacement,
    // arbitrary assignment parsing, or decoding model-authored JavaScript.
    const match=/^\s*(?:self\.)?__next_f\.push\((\[[\s\S]*\])\)\s*;?\s*$/.exec(raw);
    if(!match)return;
    try {
      const frame=JSON.parse(match[1]);
      if(Array.isArray(frame)&&frame[0]===1&&typeof frame[1]==='string')frames.push(frame[1]);
    } catch {/* Ignore executable or malformed script content. */}
  });
  for(const line of frames.join('').split('\n').slice(0,3_000)) {
    const match=/^[0-9a-f]+:([\[{][\s\S]*)$/i.exec(line);
    if(match)parse(match[1]);
  }
  const resolve=(value:unknown)=>{
    if(typeof value!=='string'||value.length>1_024)return null;
    try{return productPhotoUrl(new URL(value,page).href);}catch{return null;}
  };
  const record=(value:unknown,color?:string)=>{
    for(const raw of (Array.isArray(value)?value:[value]).slice(0,128)) {
      if(photos.length>=256){limited=true;return;}
      const object=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};
      const url=resolve(raw)??resolve(object.url)??resolve(object.src)??resolve(object.contentUrl);
      if(!url)continue;
      const thumbnailUrl=resolve(object.thumbnailUrl);
      photos.push({url,...(thumbnailUrl&&thumbnailUrl!==url?{thumbnailUrl}:{}),...(color?{colors:[color]}:{})});
    }
    if(Array.isArray(value)&&value.length>128)limited=true;
  };
  function visit(value:unknown,depth=0) {
    if(depth>32||++visited>6_000){limited=true;return;}
    if(Array.isArray(value)){for(const child of value.slice(0,160))visit(child,depth+1);return;}
    if(!value||typeof value!=='object')return;
    const object=value as Record<string,unknown>;
    const product=object.product;
    if(product&&typeof product==='object'&&!Array.isArray(product)) {
      const item=product as Record<string,unknown>;
      const explicit=catalogUrl(item.url,page);
      const id=typeof item.id==='string'?item.id:'';
      let slug=page.pathname.split('/').filter(Boolean).at(-1)??'';
      try{slug=decodeURIComponent(slug);}catch{/* A malformed slug never establishes identity. */}
      const matches=typeof item.name==='string'&&catalogKey(item.name)===catalogKey(name)&&
        (explicit?productUrlKey(explicit.href,page)===productUrlKey(page.href,page):!!id&&id===slug);
      if(matches) {
        record(item.imageUrl??item.image);
        record(item.images);record(item.gallery);
        const colors=Array.isArray(item.colors)?item.colors:[];
        if(colors.length>100)limited=true;
        for(const color of colors.slice(0,100)) {
          if(!color||typeof color!=='object')continue;
          const label=typeof color.name==='string'?color.name.trim().slice(0,50):'';
          if(!label)continue;
          record(color.imageUrl??color.image,label);record(color.images,label);record(color.gallery,label);
        }
      }
    }
    for(const child of Object.values(object).slice(0,100))visit(child,depth+1);
  }
  for(const root of roots)visit(root);
  return {photos,limited};
}
