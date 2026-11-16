import {messageLink} from './chat-message';
import {normalizeGalleryCards,productCardPhoto,splitMessageMedia,type GalleryCard} from './product-media';
import type {WebsiteKnowledgePage} from './website-knowledge';
import {websiteGalleryPage} from './website-gallery';
import {messengerBookingLanguage} from './messenger-booking';
import {catalogKey} from './preview-catalog';

const sampleRequest=/^(?:do you have|(?:can|could|may) i (?:see|view)|(?:(?:can|could) you )?(?:show|send|share)(?: me)?|may(?:roon)?|meron|patingin(?: ng)?|paki(?:pakita|tingin)(?: ang| ng)?|pakita(?: mo)?(?: ang| ng)?) /i;
const sampleCourtesy=/\b(?:any|some|mga|ba|kayo|kayong|po|please)\b/gi;
const generalSampleScope=/ (?:ng services?(?: (?:nyo|niyo|ninyo))?|of (?:your )?(?:work|services?))$/i;
const generalSampleSubject=/^(?:(?:work |makeup )?samples?(?: (?:photos?|pictures?|pics?|larawan|litrato))?|(?:your )?portfolio|your work)$/i;
const photoRequest = /\b(?:samples?|photos?|pictures?|pics?|images?|larawan|litrato|portfolio)\b/i;
const galleryWords = /\b(?:do|you|i|your|have|can|could|may|want|a|of|for|to|show|see|view|share|send|me|any|some|sample|samples|work|photos?|pictures?|pics?|images?|larawan|litrato|portfolio|ng|ang|mga|ba|ko|nyo|niyo|ninyo|kayo|meron|mayroon|(?:pwede|puwede)(?:ng)?|makita|patingin|paki\w*|pakita|please|po)\b/gi;

function messengerQuestion(question:string) {
  return question.normalize('NFKC').replace(/\s+/g,' ').trim()
    .replace(/^(?:hi|hello|hey)(?: po)?[,.! ]+/i,'').replace(/[!.?]+$/u,'').trim();
}

export function messengerGreeting(question:string):string|null {
  const salutation=question.trim().replace(/[!.?👋\s]+$/u,'');
  if(!/^(?:hi|hey|hello|good morning|good afternoon|good evening|kamusta|kumusta|boss|hi boss|hello boss)(?: po)?$/i.test(salutation))return null;
  return messengerBookingLanguage(salutation)==='fil'?'Hi po! 👋 Anong maitutulong namin?':'Hi! 👋 How can we help you today?';
}

function galleryTerms(value:string) {
  return catalogKey(value).replace(/\b(?:hair styles?|hairstyles?|hairdos?|up\s?dos?|buhok)\b/g,'hairstyle')
    .split(' ').filter(term=>term.length>2).map(term=>term.replace(/([a-z]{4,})s$/,'$1'));
}

export function messengerSampleRequest(question:string) {
  const clean=messengerQuestion(question);
  if(/\b(?:do not|don't|no need|ayoko|huwag|wag)\b/i.test(clean))return null;
  const general=clean.replace(sampleCourtesy,' ').replace(/\s+/g,' ').trim()
    .replace(sampleRequest,'').replace(generalSampleScope,'');
  if(generalSampleSubject.test(general))return {terms:[] as string[]};
  if(!photoRequest.test(clean) || /\b(?:book|booking|mag(?:\s*pa)*\s*book|schedule|price|magkano|cost|where|bakit|when|when's)\b/i.test(clean))return null;
  const ask=/^(?:do you have|can |could |may |show |send |share |patingin|pakita|paki\w+|pwede|puwede|meron|mga |photos?\b|samples?\b|portfolio\b)/i;
  if (!ask.test(clean)) return null;
  const terms=galleryTerms(clean.replace(generalSampleScope,'').replace(galleryWords,' '));
  if(!terms.length&&/\b(?:it|this|that|these|those|nito|niyan|nyan|iyan|ito)\b/i.test(clean))return null;
  return {terms};
}

export function messengerSamples(question:string,galleries:GalleryCard[],pages:Pick<WebsiteKnowledgePage,'title'|'url'>[]){
  const request=messengerSampleRequest(question);
  if (!request) return null;
  const clean=messengerQuestion(question);
  const fil=messengerBookingLanguage(clean)==='fil'||
    /^(?:may (?!i\b)|(?:mayroon|meron|pakita|pakipakita|pakitingin|mga)\b)/i.test(clean);
  const seen=new Set<string>();
  const matches=(label:string) => {
    const terms=galleryTerms(label);
    return request.terms.reduce((count,term)=>count+Number(terms.includes(term)),0);
  };
  const targeted=request.terms.length?galleries.map(gallery=>({
    ...gallery,
    photos:gallery.photos.map(photo=>({photo,score:matches(photo.alt??'')*2+matches(gallery.name)}))
      .filter(item=>item.score>0).sort((a,b)=>b.score-a.score).map(item=>item.photo),
  })).filter(gallery=>gallery.photos.length):galleries;
  const preview=normalizeGalleryCards(targeted.length>1?targeted.flatMap(gallery=>{
    const photo=gallery.photos.find(item=>!seen.has(item.url)&&!seen.has(item.thumbnailUrl??item.url));
    if(!photo)return [];
    seen.add(photo.url);
    if(photo.thumbnailUrl)seen.add(photo.thumbnailUrl);
    return [{...gallery,photos:[photo]}];
  }):targeted);
  if(preview.length)return {text:fil?'Oo, heto ang ilang sample ng work namin.':'Yes! Here are a few examples of our work.',galleries:preview};
  const portfolio=pages.filter(page=>{
    try {
      const path=new URL(page.url).pathname;
      return websiteGalleryPage(page.title,path) && (!request.terms.length||matches(page.title+' '+path)>0);
    } catch {return false;}
  }).slice(0,3);
  if(!portfolio.length)return {text:fil?'Wala akong nakitang matching na photo sa gallery. Anong style ang gusto mong makita?':'I couldn’t find a matching photo in the portfolio. What style would you like to see?',galleries:[]};
  const linkText=portfolio.map(page=>messageLink(page.title.split(/\s+\|\s+/)[0]||'Portfolio',page.url)).join('\n');
  return {text:(fil?'Makikita ang samples sa portfolio namin.':'You can see our work in these galleries.')+'\n\n'+linkText,galleries:[]};
}

function messengerImageUrl(value:string) {
  const url=new URL(value);
  const wixAsset=url.hostname==='static.wixstatic.com'
    ? /^\/media\/([a-z0-9_.~-]+\.(?:png|jpe?g))\/v1\/(?:fill|fit)\//i.exec(url.pathname)?.[1] : undefined;
  const output = wixAsset?.toLowerCase().endsWith('.png') ? 'file.png' : 'file.jpg';
  return wixAsset ? `https://static.wixstatic.com/media/${wixAsset}/v1/fit/w_720,h_900/${output}` : url.href;
}

export function messengerPhotoAttachments(content:string) {
  const saved=splitMessageMedia(content);
  const photos=[
    ...saved.galleries.flatMap(gallery=>gallery.photos.map(photo=>({link:gallery.url,image:photo.thumbnailUrl??photo.url}))),
    ...saved.cards.flatMap(card=>{
      const image=productCardPhoto(card,false);
      return image?[{link:card.url,image}]:[];
    }),
  ];
  const unique=new Map<string,(typeof photos)[number]>();
  for(const photo of photos){
    const image=messengerImageUrl(photo.image);
    if(!unique.has(image))unique.set(image,{...photo,image});
  }
  return [...unique.values()].slice(0,3).map(photo=>({link:photo.link,attachment:{type:'image',payload:{url:photo.image}}}));
}
