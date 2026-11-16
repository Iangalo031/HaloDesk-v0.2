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
const bookingQuestion=/^(?:((?:can|could|may) i (?:book|schedule)(?: an appointment)?)|(?:pwede|puwede)(?: ba(?:ng|kong| kong| ako(?:ng)?)?| ako(?:ng)?) (?:mag(?: *pa)?[ -]*)?book)(?: (?:for )?(today|tomorrow|ngayon|bukas))?(?: po)?$/i;

function messengerQuestion(question:string) {
  return question.normalize('NFKC').replace(/\s+/g,' ').trim()
    .replace(/^(?:hi|hello|hey)(?: po)?[,.! ]+/i,'').replace(/[!.?]+$/u,'').trim();
}

export function messengerGreeting(question:string):string|null {
  const salutation=question.trim().replace(/[!.?👋\s]+$/u,'');
  if(!/^(?:hi|hey|hello|good morning|good afternoon|good evening|kamusta|kumusta|boss|hi boss|hello boss)(?: po)?$/i.test(salutation))return null;
  return messengerBookingLanguage(salutation)==='fil'?'Hi po! 👋 Anong maitutulong namin?':'Hi! 👋 How can we help you today?';
}

export function messengerSamples(question:string,galleries:GalleryCard[],pages:WebsiteKnowledgePage[]){
  const clean=messengerQuestion(question);
  // Retain subjects and other requests so a specific or compound question reaches the grounded reply.
  const subject=clean.replace(sampleCourtesy,' ').replace(/\s+/g,' ').trim()
    .replace(sampleRequest,'').replace(generalSampleScope,'');
  if(!generalSampleSubject.test(subject))return null;
  const fil=messengerBookingLanguage(clean)==='fil'||
    /^(?:may (?!i\b)|(?:mayroon|meron|pakita|pakipakita|pakitingin|mga)\b)/i.test(clean);
  const seen=new Set<string>();
  const preview=normalizeGalleryCards(galleries.length>1?galleries.flatMap(gallery=>{
    const photo=gallery.photos.find(item=>!seen.has(item.url)&&!seen.has(item.thumbnailUrl??item.url));
    if(!photo)return [];
    seen.add(photo.url);
    if(photo.thumbnailUrl)seen.add(photo.thumbnailUrl);
    return [{...gallery,photos:[photo]}];
  }):galleries);
  if(preview.length)return {text:fil?'Oo, heto ang ilang sample ng work namin.':'Yes! Here are a few examples of our work.',galleries:preview};
  const portfolio=pages.filter(page=>{
    try {
      return websiteGalleryPage(page.title,new URL(page.url).pathname);
    } catch {return false;}
  }).slice(0,3);
  if(!portfolio.length)return null;
  const linkText=portfolio.map(page=>messageLink(page.title.split(/\s+\|\s+/)[0]||'Portfolio',page.url)).join('\n');
  return {text:(fil?'Makikita ang samples sa portfolio namin.':'You can see our work in these galleries.')+'\n\n'+linkText,galleries:[]};
}

/** Clarify a service for a simple request before using the calendar or the model. */
export function messengerBookingStart(question:string,serviceNames:string[],history:{role:string;content:string}[]):string|null {
  const clean=messengerQuestion(question),match=bookingQuestion.exec(clean);
  if(!match)return null;
  const recent=history.filter(turn=>turn.role==='user').slice(-4).map(turn=>' '+catalogKey(turn.content)+' ');
  if(serviceNames.some(name=>recent.some(turn=>turn.includes(' '+catalogKey(name)+' '))))return null;
  const day=match[2]?.toLowerCase(),fil=!match[1]||messengerBookingLanguage(clean)==='fil';
  const tomorrow=day==='tomorrow'||day==='bukas',today=day==='today'||day==='ngayon';
  if(fil)return 'Anong service ang gusto mong i-book'+(tomorrow?' para bukas':today?' ngayong araw':'')+'? Iche-check ko ang available na oras.';
  return 'Which service would you like to book'+(tomorrow?' for tomorrow':today?' for today':'')+'? I can check the available times.';
}

export function messengerPhotoTemplate(content:string) {
  const saved=splitMessageMedia(content);
  const photos=[
    ...saved.galleries.flatMap(gallery=>gallery.photos.map(photo=>({title:photo.alt||gallery.name,link:gallery.url,
      image:photo.thumbnailUrl??photo.url,button:'View gallery'}))),
    ...saved.cards.flatMap(card=>{
      const image=productCardPhoto(card,false);
      return image?[{title:card.name,link:card.url,image,button:'View product'}]:[];
    }),
  ];
  const unique=new Map<string,(typeof photos)[number]>();
  for(const photo of photos)if(!unique.has(photo.image))unique.set(photo.image,photo);
  const elements=[...unique.values()].slice(0,3).map(photo=>({
    title:photo.title.slice(0,80),image_url:photo.image,
    buttons:[{type:'web_url',title:photo.button,url:photo.link}],
  }));
  return elements.length?{attachment:{type:'template',payload:{template_type:'generic',image_aspect_ratio:'square',elements}}}:null;
}
