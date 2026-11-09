// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {readFileSync} from 'node:fs';
import AssistantMessage from '@/components/AssistantMessage';
import Chat from '@/components/Chat';
import {messageLink,messagePlainText,messagePresentation,renderAssistantMessage} from '@/lib/chat-message';
import {conversationEvidence,renderConversation,type Evidence} from '@/lib/conversation-answer';
import type {GalleryCard,ProductCard} from '@/lib/product-media';
import {mountProductPhotos} from '@/lib/product-gallery-view';

const url='https://example.org/products/studio-short';
const photo={url:'https://media.example.org/studio-short.jpg',thumbnailUrl:'https://media.example.org/studio-short-small.jpg'};
const card:ProductCard={name:'Court Shorts',url,photo};
const withGallery:ProductCard={...card,photoGallery:{href:'/api/preview/photos?product='+encodeURIComponent(url),count:8,limited:false}};
const galleryCard:GalleryCard={name:'Beauty Gallery',url:'https://example.org/beauty',photos:[
 {url:'https://media.example.org/beauty.jpg',thumbnailUrl:'https://media.example.org/beauty-small.jpg',alt:'Daytime makeup'},
]};
const products:Evidence[]=[
 {id:'P0',label:'Court Shorts',url,text:'Court Shorts. Sizes S, M, L.'},
 {id:'P1',label:'Trail Tee',url:'https://example.org/products/trail-tee',text:'Trail Tee. Sizes XS, S.'},
 {id:'W1',label:'Size guide',url:'https://example.org/guide',text:'Listed sizes do not guarantee current stock.'},
];
const part=(text:string,ids:string[]=[],kind='supported')=>({text,evidence_ids:ids,kind});
const rendered=(parts:ReturnType<typeof part>[],evidence=products)=>renderConversation({parts},evidence);
afterEach(()=>{document.body.replaceChildren();vi.unstubAllGlobals();});

it('opens the landing gallery on demand and mounts just the current photo while paging metadata',async()=>{
  const fetcher=vi.fn(async(input:string)=>{
    const offset=Number(new URL(input,'https://halodesk.example.org').searchParams.get('offset'));
    return {ok:true,json:async()=>({schema:2,product:{name:'Court Shorts',url},focusUrl:photo.url,focusMatched:true,count:8,limited:false,next:offset?null:4,
      photos:Array.from({length:4},(_,n)=>({url:`https://media.example.org/angle-${offset+n}.jpg`,colors:['Moon Mist']}))})};
  });
  vi.stubGlobal('fetch',fetcher);
  const mount=document.createElement('div');document.body.append(mount);
  renderAssistantMessage(mount,'Heto ang Court Shorts.',[],[withGallery]);
  expect(fetcher).not.toHaveBeenCalled();expect(mount.querySelectorAll('img')).toHaveLength(1);
  mount.querySelector<HTMLButtonElement>('.hd-photo-toggle')!.click();
  await vi.waitFor(()=>expect(mount.querySelector('.hd-product-photos img')?.getAttribute('src')).toContain('angle-0'));
  expect(fetcher).toHaveBeenCalledTimes(1);
  for(let n=0;n<4;n++)mount.querySelector<HTMLButtonElement>('[aria-label="Next photo of Court Shorts"]')!.click();
  await vi.waitFor(()=>expect(mount.querySelector('.hd-product-photos img')?.getAttribute('src')).toContain('angle-4'));
  expect(fetcher).toHaveBeenCalledTimes(2);expect(mount.querySelectorAll('.hd-product-photos img')).toHaveLength(1);
  expect(mount.textContent).toContain('Listed color: Moon Mist');
  mount.querySelector<HTMLButtonElement>('[aria-label="Previous photo of Court Shorts"]')!.click();
  await vi.waitFor(()=>expect(mount.querySelector('.hd-product-photos img')?.getAttribute('src')).toContain('angle-3'));
  expect(fetcher).toHaveBeenCalledTimes(2);
  mount.querySelector<HTMLButtonElement>('.hd-photo-toggle')!.click();
  expect(mount.querySelector('.hd-product-photos')).toBeNull();
});

it('uses the same on-demand gallery in the live React assistant message',async()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  const fetcher=vi.fn(async()=>({ok:true,json:async()=>({schema:2,product:{name:'Court Shorts',url},focusUrl:photo.url,focusMatched:true,count:8,limited:false,
    photos:[{url:'https://media.example.org/live-gallery.jpg'}]})}));
  vi.stubGlobal('fetch',fetcher);
  const mount=document.createElement('div');document.body.append(mount);const root=createRoot(mount);
  try{
    await act(async()=>root.render(<AssistantMessage content="Heto ang Court Shorts." products={[withGallery]}/>));
    expect(fetcher).not.toHaveBeenCalled();
    await act(async()=>mount.querySelector<HTMLButtonElement>('.hd-photo-toggle')!.click());
    expect(fetcher).toHaveBeenCalledTimes(1);expect(mount.querySelectorAll('img')).toHaveLength(1);
    expect(mount.querySelector('img')?.getAttribute('src')).toBe('https://media.example.org/live-gallery.jpg');
  }finally{await act(async()=>root.unmount());}
});

it.each(['identity','schema','color'])('rejects mismatched %s gallery responses before mounting an image',async(kind)=>{
  const data={schema:2,product:{url,name:'Court Shorts'},focusUrl:photo.url,focusMatched:true,count:2,photos:[{url:'https://media.example.org/wrong-item.jpg'}]};
  if(kind==='identity')data.product.url='https://example.org/products/other';
  if(kind==='schema')data.schema=1;
  if(kind==='color')data.focusUrl='https://media.example.org/other-color.jpg';
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>data})));
  const mount=document.createElement('div');document.body.append(mount);
  renderAssistantMessage(mount,'Court Shorts.',[],[withGallery]);
  mount.querySelector<HTMLButtonElement>('.hd-photo-toggle')!.click();
  await vi.waitFor(()=>expect(mount.querySelector('[role=status]')?.textContent).toMatch(/match|changed/));
  expect(mount.querySelector('.hd-product-photos img')).toBeNull();
  expect(mount.querySelector<HTMLAnchorElement>('.hd-product-card>a')?.href??mount.querySelector('a')?.href).toBe(url);
});

it('ignores a late gallery response after the selected product is closed',async()=>{
  let finish!:(value:any)=>void;
  vi.stubGlobal('fetch',vi.fn(()=>new Promise(resolve=>{finish=resolve;})));
  const mount=document.createElement('div');document.body.append(mount);
  const close=mountProductPhotos(mount,withGallery.photoGallery!.href,'Court Shorts',{productUrl:url});
  close();
  finish({ok:true,json:async()=>({schema:2,product:{url,name:'Court Shorts'},focusMatched:true,count:1,photos:[photo]})});
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
  expect(mount.querySelector('img')).toBeNull();
});

describe('product names become evidence-bound links without rewriting the answer',()=>{
 it('keeps natural prose and puts the link on the named item only once',()=>{
  const text='Puwede ang Court Shorts para sa workout. Aling kulay ang gusto mo sa Court Shorts?';
  const result=rendered([part(text,['P0'])]);
  expect(result.reply).toBe(`Puwede ang [Court Shorts](${url}) para sa workout. Aling kulay ang gusto mo sa Court Shorts?`);
  expect(result.links).toEqual([]);
  expect(messagePlainText(result.reply)).toBe(text);
 });
 it('links product-by-product bullets and keeps a non-product citation',()=>{
  const text='Heto ang nakalistang sizes.\n\n- Court Shorts — S, M, L\n- Trail Tee — XS, S';
  const result=rendered([part(text,['P0','P1']),part('Listed sizes do not guarantee current stock.',['W1'])]);
  const view=messagePresentation(result.reply,result.links);
  expect(view.blocks.map(block=>block.kind)).toEqual(['paragraph','list','paragraph']);
  expect(result.links).toEqual([{label:'Size guide',url:'https://example.org/guide'}]);
  expect(messagePlainText(result.reply)).toBe(text+'\n\nListed sizes do not guarantee current stock.');
 });
 it('never guesses a product URL by its name or by a different part’s citation',()=>{
  const result=rendered([part('Court Shorts?',[],'conversation'),part('There are listed sizes.',['P0'])]);
  expect(result.reply).toBe('Court Shorts?\n\nThere are listed sizes.');
  expect(result.links).toEqual([{label:'Court Shorts',url}]);
 });
 it('leaves the same name unlinked if the catalog has two distinct target pages',()=>{
  const evidence=[...products,{...products[0],id:'P2',url:'https://example.org/products/another-short'}];
  expect(rendered([part('Court Shorts has listed sizes.',['P0'])],evidence).reply).not.toContain('](');
 });
 it('prefers the complete product name and avoids substring matches',()=>{
  const evidence=[...products,{id:'P2',label:'Court',url:'https://example.org/products/court',text:'Court'}];
  const result=rendered([part('Court Shorts. Courtly. Court-X. Court.', ['P0','P2'])],evidence);
  expect(result.reply).toBe(`[Court Shorts](${url}). Courtly. Court-X. [Court](https://example.org/products/court).`);
 });
 it('preserves Unicode names, source slugs and the case actually used in the reply',()=>{
  const evidence=[{id:'P0',label:'Été Leggings',url,text:'Été Leggings'},
   {id:'P1',label:'夏季上衣',url:'https://example.org/products/summer',text:'夏季上衣'}];
  const result=rendered([part('ÉTÉ Leggings / 夏季上衣',['P0','P1'])],evidence);
  expect(messagePlainText(result.reply)).toBe('ÉTÉ Leggings / 夏季上衣');
  expect(result.reply).toContain(`[ÉTÉ Leggings](${url})`);
  expect(result.reply).toContain('[夏季上衣](https://example.org/products/summer)');
 });
 it('retains genuine brackets in names and parentheses in destination paths',()=>{
  const evidence=[{id:'P0',label:'Studio [Mini]',url:'https://example.org/products/sock(mini)',text:'Studio [Mini]'}];
  const result=rendered([part('Studio [Mini]',['P0'])],evidence);
  expect(messagePlainText(result.reply)).toBe('Studio [Mini]');
  expect(messagePresentation(result.reply).blocks[0]).toEqual({kind:'paragraph',spans:[{text:'Studio [Mini]',url:'https://example.org/products/sock%28mini%29'}]});
 });
 it('does not turn an unsafe or missing catalog destination into a hyperlink',()=>{
  for(const destination of [undefined,'javascript:alert(1)','https://user:password@example.org/p','http://127.0.0.1/p']){
   const result=rendered([part('Court Shorts',['P0'])],[{...products[0],url:destination}]);
   expect(result).toEqual({reply:'Court Shorts',links:[]});
  }
 });
 it('attaches photos only for the exact cited catalog records named in the reply',()=>{
  const catalog=[card,{name:'Trail Tee',url:products[1].url!,photo}].map(product=>({
   ...product,category:'Apparel',description:'',
   photo:{...photo,source:{url:product.url,checkedAt:'2026-11-06T00:00:00Z'}},
  }));
  const selection={parts:[part('Court Shorts for training.', ['P0'])],product_ids:['P1','P0','W1'],photo_url:'https://unsafe.org/wrong.jpg'};
  expect(renderConversation(selection,products,catalog).product_cards).toEqual([card]);
  expect(renderConversation(selection,products,[{...catalog[0],url:'https://example.org/wrong-item'}]).product_cards).toBeUndefined();
  expect(renderConversation({...selection,parts:[part('Other clothes for training.', ['P0'])]},products,catalog).product_cards).toBeUndefined();
 });
 it('renders the approved item photo and exact link on a short follow-up without a card selection',()=>{
  const catalog=[{...card,category:'Apparel',description:'',
   photo:{...photo,source:{url,checkedAt:'2026-11-06T00:00:00Z'}}}];
  const evidence=conversationEvidence([],[],[],catalog);
  const result=renderConversation({parts:[part('Heto ang Court Shorts.', ['P0'])],product_ids:[]},
   evidence,catalog,{question:'Asan? Patingin.'});
  const dom=document.createElement('div');
  renderAssistantMessage(dom,result.reply,result.links,result.product_cards);
  expect(dom.querySelector('img')?.src).toBe(photo.thumbnailUrl);
  expect(dom.querySelector('img')?.closest('a')?.href).toBe(url);
  expect(dom.textContent).toContain('Heto ang Court Shorts.');
 });
 it('keeps the grounded color photo on an ambiguous follow-up without altering the natural answer',()=>{
  const own='https://example.org/products/baruray',source={url:own,checkedAt:'2026-11-09T00:00:00Z'};
  const white='https://media.example.org/dalia-dirty-white.jpg';
  const item={name:'dalia body suit',url:own,category:'Apparel',description:'A one-piece.',
    details:{source,sizes:['M'],colors:['White','Dirty White','Black']},photo:{url:'https://media.example.org/dalia-black.jpg',source},
    colorPhotos:[{label:'White',photo:{url:'https://media.example.org/dalia-white.jpg'},source},
      {label:'Dirty White',photo:{url:white},source}]};
  const evidence=conversationEvidence([],[],[],[item]);
  const text='Mayroon pang dalia body suit na listed sa kulay Dirty White—hindi purong white.';
  const result=renderConversation({parts:[part(text,['P0'])],product_ids:['P0']},evidence,[item],{question:'Ano pa ang iba?'});
  expect(result.product_cards?.[0]).toEqual({name:'dalia body suit',url:own,photo:{url:white}});
  expect(messagePlainText(result.reply)).toBe(text);
 });
 it.each([url,null])('does not refer to a nonexistent photo card with product URL %s',productUrl=>{
  const catalog=[{name:'Court Shorts',category:'Apparel',description:'Mid-thigh shorts.',url:productUrl}];
  const evidence=conversationEvidence([],[],[],catalog);
  const result=renderConversation({
   parts:[part('Heto ang Court Shorts. Tap ang product card para makita kung available ang larawan.', ['P0'])],
   product_ids:['P0'],
  },evidence,catalog,{question:'Gusto kong makita ang picture.'});
  expect(result.product_cards).toBeUndefined();
  expect(result.reply).toBe(`Heto ang ${productUrl?`[Court Shorts](${productUrl})`:'Court Shorts'}.\n\nWala akong larawang maipapakita rito.`);
  expect(result.links).toEqual([]);
 });
});

describe('shared message presentation',()=>{
 it('renders the same semantic list and links in React and plain DOM',()=>{
  const reply=`Heto ang sizes.\n\n- ${messageLink('Court Shorts',url)} — S, M, L\n\n- Trail Tee — XS, S\n\nAlin ang gusto mo?`;
  const links=[{label:'Court Shorts',url},{label:'Size guide',url:'https://example.org/guide'}];
  const dom=document.createElement('div');renderAssistantMessage(dom,reply,links);
  const react=document.createElement('div');react.innerHTML=renderToStaticMarkup(<AssistantMessage content={reply} links={links}/>);
  expect(dom.innerHTML).toBe(react.innerHTML);
  expect(dom.querySelectorAll('li')).toHaveLength(2);
  expect(dom.querySelector('li a')?.textContent).toBe('Court Shorts');
  expect(dom.querySelectorAll(`a[href="${url}"]`)).toHaveLength(1);
  expect(dom.querySelectorAll('.hd-answer-sources a')).toHaveLength(1);
  expect(dom.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
 });
 it('keeps a brief answer as normal conversation, without mandatory lists or headings',()=>{
  const text='Oo, makakatulong ako. Anong klaseng damit ang hanap mo?';
  const dom=document.createElement('div');renderAssistantMessage(dom,text);
  expect(dom.textContent).toBe(text);
  expect(dom.querySelectorAll('p')).toHaveLength(1);
  expect(dom.querySelectorAll('ul,ol,table,h1,h2,h3,a')).toHaveLength(0);
 });
 it('renders optional checklists and service emojis consistently in preview and live chat',()=>{
  const reply='Hi! Heto ang makeup services namin 💄\n\n✅ Basic Daytime Makeup ☀️\n- ✅ Glamour Makeup\n✅ Bridal Makeup\n\nMay occasion ka bang pinaghahandaan?';
  const dom=document.createElement('div');renderAssistantMessage(dom,reply);
  const react=document.createElement('div');react.innerHTML=renderToStaticMarkup(<AssistantMessage content={reply}/>);
  expect(dom.innerHTML).toBe(react.innerHTML);
  expect(dom.querySelectorAll('ul.hd-answer-checklist[role="list"]')).toHaveLength(1);
  expect([...dom.querySelectorAll('li')].map(item=>item.textContent)).toEqual([
   '✅ Basic Daytime Makeup ☀️','✅ Glamour Makeup','✅ Bridal Makeup',
  ]);
  expect(dom.querySelector('p:last-child')?.textContent).toBe('May occasion ka bang pinaghahandaan?');
  expect(messagePlainText(reply)).toContain('✅ Glamour Makeup');
 });
 it('renders only reviewed gallery anchors after stripping model markup',()=>{
  const gallery='https://example.org/beauty';
  const reply='May samples sa [Beauty Gallery](https://unreviewed.org/work). ✨\n\n- [More looks](javascript:alert(1))\n<img src="https://unreviewed.org/photo.jpg">';
  const result=renderConversation({parts:[part(reply,['W1'])]},[{id:'W1',url:gallery,label:'Beauty Gallery',text:'Sample looks'}]);
  const dom=document.createElement('div');renderAssistantMessage(dom,result.reply,result.links);
  expect(dom.querySelectorAll('a')).toHaveLength(1);
  expect(dom.querySelector('.hd-answer-sources a')?.getAttribute('href')).toBe(gallery);
  expect(dom.querySelector('img,script')).toBeNull();
  expect(dom.textContent).not.toMatch(/unreviewed\.org|javascript:|<img/);
  expect(dom.querySelector('p')?.textContent).toBe('May samples sa Beauty Gallery. ✨');
 });
 it('treats HTML and unsafe link syntax as text and discards unsafe source links',()=>{
  const malicious='<img src=x onerror=alert(1)> [Click](javascript:alert) [Other](data:text/html,hello)';
  const dom=document.createElement('div');renderAssistantMessage(dom,malicious,[
   {label:'Relative',url:'//attacker.example'},
   {label:'Credentials',url:'https://user:pass@example.org/'},
   {label:'Data',url:'data:text/html,hello'},
   {label:'Backslash',url:'https://example.org\\@other.net'},
  ]);
  expect(dom.textContent).toBe(malicious);
  expect(dom.querySelectorAll('img,script,a')).toHaveLength(0);
 });
 it('reads older source footers and named footers without duplicate destinations',()=>{
  const text=`Try ${messageLink('Court Shorts',url)}.\n\nSource · ${url}\nSource · [Size guide](https://example.org/guide)`;
  const view=messagePresentation(text);
  expect(view.links).toEqual([{label:'Size guide',url:'https://example.org/guide'}]);
  expect(messagePlainText(text)).toBe('Try Court Shorts.');
 });
 it('preserves ordered steps and numbers while using real list elements',()=>{
  const text='3. Choose your item.\n4. Check the size chart.\n\nThen review the total.';
  const dom=document.createElement('div');renderAssistantMessage(dom,text);
  expect(dom.querySelector('ol')?.getAttribute('start')).toBe('3');
  expect(dom.querySelectorAll('li')).toHaveLength(2);
  expect(messagePlainText(text)).toBe(text);
 });
 it('shows small thumbnails for multiple products and preserves the link after an image fails',()=>{
  const dom=document.createElement('div');
  const cards=[card,...['Trail Tee','Steel Bottle','Studio Mat'].map((name,index)=>({name,url:`https://example.org/products/item-${index}`}))];
  renderAssistantMessage(dom,'Heto ang mga puwedeng pagpilian.',[],cards);
  expect(dom.querySelectorAll('.hd-product-cards > ol li')).toHaveLength(3);
  const more=dom.querySelector<HTMLButtonElement>('.hd-photo-toggle')!;
  expect(more.textContent).toBe('Show 1 more');
  expect(dom.textContent).not.toContain('Studio Mat');
  more.click();
  expect(dom.querySelectorAll('ol')[1].start).toBe(4);
  expect(dom.querySelectorAll('ol')[1].textContent).toContain('4. Studio Mat');
  const thumbnail=dom.querySelector('img')!;
  expect(thumbnail.src).toBe(photo.thumbnailUrl);
  expect(thumbnail.referrerPolicy).toBe('no-referrer');
  thumbnail.dispatchEvent(new Event('error'));
  expect(thumbnail.hidden).toBe(true);
  expect(thumbnail.closest('a')?.href).toBe(url);
 });
});

it('renders approved product and gallery photos in the actual preview flow while leaving customer markup literal',async()=>{
 const component=readFileSync('components/marketing/HaloDeskLanding.tsx','utf8');
 const markup=JSON.parse(component.match(/const landingMarkup = (".*");/)![1]);
 document.body.innerHTML='<div id="hd-marketing">'+markup+'</div>';
 window.HaloDeskMessageRenderer=renderAssistantMessage;
 window.eval(readFileSync('public/halodesk-marketing/app.js','utf8'));
 const result=rendered([part('Heto ang sizes.\n\n- Court Shorts — S, M, L\n- Trail Tee — XS, S',['P0','P1'])]);
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({...result,product_cards:[card],gallery_cards:[galleryCard],remaining:3})));
 try{
  document.dispatchEvent(new CustomEvent('halodesk:approved',{detail:{draft:{business:{name:'Pace Studio'},products:[]}}}));
  document.querySelector<HTMLInputElement>('#chatMessage')!.value='[Pindutin](https://example.org/) anong sizes nito?';
  document.querySelector('#chatForm')!.dispatchEvent(new Event('submit',{cancelable:true}));
  await vi.waitFor(()=>expect(document.querySelector('#messages .ai .hd-product-image')).not.toBeNull());
  const answer=document.querySelector('#messages .ai:last-child')!;
  expect(answer.querySelectorAll('a')).toHaveLength(4);
  expect(answer.querySelector('li a')?.getAttribute('href')).toBe(url);
  expect(answer.querySelector('.hd-product-card-single img')?.getAttribute('src')).toBe(photo.thumbnailUrl);
  expect(answer.querySelector('.hd-product-card-single')?.getAttribute('href')).toBe(url);
  const sample=answer.querySelector<HTMLImageElement>('.hd-gallery-photo')!;
  expect(sample.getAttribute('src')).toBe(galleryCard.photos[0].thumbnailUrl);
  expect(sample.alt).toBe('Daytime makeup');
  sample.dispatchEvent(new Event('error'));
  expect(sample.hidden).toBe(true);
  expect(sample.closest('a')?.href).toBe(galleryCard.url);
  expect(answer.querySelector('.hd-answer-sources')).toBeNull();
  expect(document.querySelector('#messages .user')?.textContent).toContain('[Pindutin]');
  expect(document.querySelector('#messages .user a')).toBeNull();
 }finally{
  (window as any).haloDeskAppCleanup?.();delete window.HaloDeskMessageRenderer;
  document.body.style.overflow='';
 }
});

it('renders a persisted assistant answer in the actual live chat after remounting',async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
 const originalScroll=Object.getOwnPropertyDescriptor(Element.prototype,'scrollIntoView');
 Object.defineProperty(Element.prototype,'scrollIntoView',{configurable:true,value:vi.fn()});
 const reply=`Heto ang sizes.\n\n- ${messageLink('Court Shorts',url)} — S, M, L\n- Trail Tee — XS, S`;
 vi.stubGlobal('fetch',vi.fn(async()=>Response.json({mode:'ai',messages:[
  {role:'user',content:'[hello](https://example.org/) anong sizes?'},
  {role:'assistant',content:reply,product_cards:[card],gallery_cards:[galleryCard]},
 ]})));
 const mount=document.createElement('div');document.body.append(mount);
 try{
  for(let attempt=0;attempt<2;attempt++){
   const root=createRoot(mount);
   try{
    await act(async()=>root.render(<Chat slug="presentation-test" name="Pace Studio" category="Apparel" description="Fitness clothing" services={[]} embedded/>));
    expect(mount.querySelectorAll('.from-ai li')).toHaveLength(3);
    expect(mount.querySelector('.from-ai li a')?.getAttribute('href')).toBe(url);
    expect(mount.querySelector('.hd-product-card-single img')?.getAttribute('src')).toBe(photo.thumbnailUrl);
    expect(mount.querySelector('.hd-answer-gallery img')?.getAttribute('src')).toBe(galleryCard.photos[0].thumbnailUrl);
    expect(mount.querySelector('.hd-answer-gallery')?.getAttribute('href')).toBe(galleryCard.url);
    expect(mount.querySelector('.from-user')?.textContent).toContain('[hello]');
    expect(mount.querySelectorAll('.from-user a')).toHaveLength(0);
   }finally{await act(async()=>root.unmount());}
  }
 }finally{
  if(originalScroll)Object.defineProperty(Element.prototype,'scrollIntoView',originalScroll);
  else Reflect.deleteProperty(Element.prototype,'scrollIntoView');
  sessionStorage.removeItem('halodesk-session-presentation-test');
 }
});
