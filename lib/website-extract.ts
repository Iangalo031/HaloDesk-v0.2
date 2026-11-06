import robotsParser from 'robots-parser';
import {lookup} from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import {load} from 'cheerio';
import {catalogUrl,isProductUrl,productUrlKey,type PreviewProduct,type WebsiteLink} from './preview-catalog';
import {websiteProductData,websiteProductPage} from './website-products';
import {websiteLinkPriority,type WebsiteBusinessPage} from './website-business';
import {galleryPageHint,readWebsiteGallery} from './website-gallery';
import {isPublicIPv4,isRestrictedIPv6,validatePublicWebsiteUrl} from './website-safety';

const MAX_PAGE_BYTES=750_000;
const MAX_PAGES=4;
const MAX_FOLLOWUP_PAGES=3;
const MAX_PRODUCT_PAGES=6;
const MAX_WEBSITE_TEXT_CHARS=42000;
const MAX_REDIRECTS=3;
const REQUEST_TIMEOUT_MS=9000;

async function resolvePinnedIPv4(hostname:string):Promise<string>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 const addresses=await Promise.race([lookup(hostname,{all:true,verbatim:true}),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Website DNS lookup timed out.')),4000);})]).finally(()=>clearTimeout(timer));
 if(!addresses.length||addresses.some(a=>a.family===4&&!isPublicIPv4(a.address))||addresses.some(a=>a.family===6&&isRestrictedIPv6(a.address)))
  throw new Error('Website DNS points to a blocked local or private address.');
 const candidate=addresses.find(a=>a.family===4&&isPublicIPv4(a.address));
 if(!candidate)throw new Error('This website has no public IPv4 address. Please upload a PDF or screenshot instead.');
 return candidate.address;
}

type PageResponse={url:URL;html:string};
export type WebsiteCoverage = {
 checkedAt: string;
 pages: {url: string; kind: 'business' | 'product'; status: 'read' | 'unavailable' | 'blocked'}[];
 unreadProductLinks: number;
};
class RobotsRestrictedError extends Error {}
async function requestPage(url:URL,redirects=0,robots=false,signal?:AbortSignal,checkRedirect?:(url:URL)=>void|Promise<void>):Promise<PageResponse>{
 validatePublicWebsiteUrl(url.toString());
 const ip=await resolvePinnedIPv4(url.hostname);
 const transport=url.protocol==='https:'?https:http;
 const result=await new Promise<{code:number;headers:http.IncomingHttpHeaders;body:Buffer}>((resolve,reject)=>{
  const req=transport.request(url,{
   // Use the checked IPv4 pin with Node's single-address lookup callback.
   method:'GET',agent:false,timeout:REQUEST_TIMEOUT_MS,signal,family:4,
   lookup:(_host,_opts,callback)=>callback(null,ip,4),
   headers:{'User-Agent':'HaloDesk-Business-Importer/0.4.1 (+Owner-requested site reading)','Accept':'text/html,application/xhtml+xml','Accept-Encoding':'identity','Connection':'close'}
  },res=>{
   const chunks:Buffer[]=[];let size=0;let ended=false;
   res.on('data',(chunk:Buffer)=>{
    size+=chunk.length;
    if(size>MAX_PAGE_BYTES){ended=true;req.destroy(new Error('Website page is too large.'));return;}
    chunks.push(chunk);
   });
   res.on('end',()=>{if(!ended)resolve({code:res.statusCode||0,headers:res.headers,body:Buffer.concat(chunks)});});
   res.on('error',reject);res.on('aborted',()=>reject(new Error('Website response was interrupted.')));
  });
  const deadline=setTimeout(()=>req.destroy(new Error('Website request timed out.')),REQUEST_TIMEOUT_MS);
  req.on('close',()=>clearTimeout(deadline));
  req.on('error',reject);
  req.on('timeout',()=>req.destroy(new Error('Website request timed out.')));
  req.end();
 });
 if([301,302,303,307,308].includes(result.code)){
  if(redirects>=MAX_REDIRECTS||!result.headers.location)throw new Error('The website redirected too many times.');
  const target=validatePublicWebsiteUrl(new URL(result.headers.location,url).toString());
  await checkRedirect?.(target);
  return requestPage(target,redirects+1,robots,signal,checkRedirect);
 }
 if(robots&&[404,410].includes(result.code))return {url,html:''};
 if(result.code!==200)throw new Error(`Website returned HTTP ${result.code}. Public pages only; login-protected sites are not supported.`);
 const contentType=String(result.headers['content-type']||'').toLowerCase();
 if(!robots&&!/^text\/html|^application\/xhtml\+xml/.test(contentType))throw new Error('Website URL must lead to an HTML page. For PDF menus, use file upload instead.');
 if(result.headers['content-encoding']&&result.headers['content-encoding']!=='identity')throw new Error('Website uses an unsupported compressed response. Try uploading a page screenshot.');
 return {url,html:result.body.toString('utf8')};
}
function summarizeHtml(page:PageResponse,includeCatalog:boolean,includeKnowledge:boolean){
 const $=load(page.html);
 const links:{href:string;score:number}[]=[];
 const productLinks:WebsiteLink[]=[];
 const badges:PreviewProduct[]=[];
 const checkedAt=new Date().toISOString();
 function recordLink(label:string, raw:string){
  if(!label||productLinks.length>=100)return null;
  const url=catalogUrl(raw,page.url);
  if(!url||(url.pathname==='/'&&!url.search))return null;
  productLinks.push({label:label.slice(0,150),url:url.href});
  return url;
 }
 $('a[href]').each((_idx,el)=>{
  const raw=$(el).attr('href');if(!raw||/^(#|mailto:|tel:|javascript:)/i.test(raw))return;
  const anchor=$(el);
  if(anchor.closest('template,[hidden],[inert],[aria-hidden="true"]').length)return;
  const heading='h1,h2,h3,h4,[itemprop="name"]';
  const url=catalogUrl(raw,page.url);
  const card=includeCatalog&&url&&isProductUrl(url)?anchor.closest('[data-product-card],[data-product-id],.product-card,article,li'):anchor;
  const otherProduct=card.find('a[href]').toArray().some(link=>{
   const candidate=catalogUrl($(link).attr('href'),page.url);
   return candidate&&isProductUrl(candidate)&&candidate.href!==url?.href;
  });
  const scope=card.length&&!otherProduct?card:anchor;
  const cardHeadings=scope.find(heading);
  const title=anchor.find(heading).first().text().trim()||(cardHeadings.length===1?cardHeadings.text().trim():'');
  const labelText=title||anchor.attr('aria-label')||anchor.attr('title')||anchor.text().trim()||anchor.find('img[alt]').first().attr('alt')||'';
  try{
   const u=validatePublicWebsiteUrl(new URL(raw,page.url).toString());
   if(u.origin!==page.url.origin||/\.(?:pdf|jpg|jpeg|png|webp|gif|zip|xml|ics)$/i.test(u.pathname))return;
   const productUrl=recordLink(labelText,raw);
   if(includeCatalog&&title&&productUrl&&isProductUrl(productUrl)){
    const bestseller=scope.find('span,small,strong,[data-badge]').toArray().some(badge=>/^best[ -]?seller$/i.test($(badge).text().trim()));
    if(bestseller)badges.push({name:title.slice(0,90),category:'',description:'',url:productUrl.href,bestseller:{url:catalogUrl(page.url.href,page.url)?.href??page.url.origin,checkedAt}});
   }
   u.search='';u.hash='';
   const priority=websiteLinkPriority(labelText,u.pathname);
   const subject=labelText+' '+u.pathname.replace(/[^a-z0-9]+/gi,' ');
   const policy=includeKnowledge&&/\b(?:policies|returns?|shipping|delivery|deposits?|cancellations?|accessibility|parking|directions|requirements|terms|payments?|size (?:guide|chart)|sizing)\b/i.test(subject);
   const otherPage=includeKnowledge&&labelText.length>=3&&!isProductUrl(u)&&!/\b(?:reviews?|testimonials?|blog|news|journal|portfolio)\b/i.test(subject);
   if(links.length<200&&!/\/(?:account|cart|checkout|admin|wp-admin|api|login|logout|register|search)(?:\/|$)/i.test(u.pathname)){
    const gallery=includeKnowledge&&!isProductUrl(u)&&galleryPageHint.test(subject);
    const score=Math.max(priority.score,policy?9:0,gallery?6:0,otherPage?1:0);
    if(score>0)links.push({href:u.toString(),score});
   }
  }catch{}
 });
 const ldJson:string[]=[];
 const structured:unknown[]=[];
 $('script[type="application/ld+json"]').slice(0,8).each((_idx,el)=>{const s=$(el).html()||'';if(s.length<120_000)try{structured.push(JSON.parse(s));}catch{}if(ldJson.length<5&&s.length<5000)ldJson.push(s);});
 const products=websiteProductData(structured,page.url,checkedAt,$('h1').first().text());
 const detail=includeCatalog?websiteProductPage($,page.url,checkedAt,products):null;
 if(detail)products.unshift(detail);
 for(const product of products)if(product.url)recordLink(product.name,product.url);
 const meta=$('meta[name="description"]').attr('content')||'';
 const title=$('title').first().text();
 const galleryPhotos=includeKnowledge?readWebsiteGallery($,page.url,title):[];
 $('script,style,noscript,template,svg,iframe,form,button,[hidden],[inert],[aria-hidden="true"]').remove();
 const tables:string[]=[];
 $('table').slice(0,20).each((_idx,el)=>{
  const lines:string[]=[];
  $(el).find('tr').slice(0,50).each((_j,row)=>{const cells=$(row).find('th,td').map((_k,c)=>$(c).text().replace(/\s+/g,' ').trim()).get();if(cells.length)lines.push(cells.join(' | '));});
  tables.push(lines.join('\n'));
 });
 $('body').find('br').replaceWith(' ');
 $('body').find('article,section,div,p,li,h1,h2,h3,h4,a,span,small,strong,del,ins').each((_i,el)=>{$(el).prepend(' ').append(' ');});
 const bodyText=($('main').length?$('main').first().text():$('body').text()).replace(/\s+/g,' ').trim();
 const pageFooter=$('footer').first().text().replace(/\s+/g,' ').trim().slice(0,3000);
 const businessPage:WebsiteBusinessPage={url:page.url.href,title,text:$('body').text().replace(/\s+/g,' ').trim().slice(0,18_000),
  ...(galleryPhotos.length?{galleryPhotos}:{})};
 if(includeKnowledge){
  const readable=($('main').length?$('main').first():$('body')).clone();
  readable.find('nav,header,footer,[hidden],[aria-hidden="true"]').remove();
  readable.find('td,th').append(' | ');
  readable.find('h1,h2,h3,h4,h5,p,div,li,section,article,tr').append('\n');
  const header=$('header').first().text().replace(/\s+/g,' ').trim().slice(0,2000);
  businessPage.knowledgeText=[meta,header,pageFooter,readable.text().trim()].filter(Boolean).join('\n').slice(0,18_000);
 }
 const text=`PAGE: ${page.url.toString()}\nTITLE: ${title}\nDESCRIPTION: ${meta}\nVISIBLE TEXT:\n${bodyText}\nFOOTER (may include hours and contact details):\n${pageFooter}\nTABLES:\n${tables.join('\n')}\nSTRUCTURED DATA:\n${ldJson.join('\n')}`;
 return {text:text.slice(0,18000),links,productLinks,products:includeCatalog?[...products,...badges]:[],businessPage};
}
export async function extractWebsite(urlInput:string,{includeCatalog=false,includeKnowledge=includeCatalog}:{includeCatalog?:boolean;includeKnowledge?:boolean}={}):Promise<{text:string;truncated:boolean;source:string;pages:string[];productLinks:WebsiteLink[];products:PreviewProduct[];businessPages:WebsiteBusinessPage[];coverage:WebsiteCoverage}>{
 const signal=AbortSignal.timeout(20_000);
 const coverage:WebsiteCoverage={checkedAt:new Date().toISOString(),pages:[],unreadProductLinks:0};
 const root=validatePublicWebsiteUrl(urlInput);
 const robotsCache=new Map<string,ReturnType<typeof robotsParser>>();
 async function permitted(url:URL){
  let rules=robotsCache.get(url.origin);
  if(!rules){const response=await requestPage(new URL('/robots.txt',url),0,true,signal,target=>{if(target.origin!==url.origin)throw new Error('Website robots rules redirect to another domain. Upload a file instead.');});rules=robotsParser(new URL('/robots.txt',url).toString(),response.html);robotsCache.set(url.origin,rules);}
  if(rules.isAllowed(url.toString(),'HaloDesk-Business-Importer')===false)throw new RobotsRestrictedError('Website does not permit automated reading of this page. Upload your own business file instead.');
 }
 await permitted(root);
 const first=await requestPage(root,0,false,signal,permitted);
 coverage.pages.push({url:first.url.href,kind:isProductUrl(first.url)?'product':'business',status:'read'});
 const pages=[first.url.toString()];
 const result=summarizeHtml(first,includeCatalog,includeKnowledge);
 const preferredLinks=(links:typeof result.links)=>[...new Set(links.sort((a,b)=>b.score-a.score).map(link=>link.href))];
 const candidates=preferredLinks(result.links.filter(link=>link.href!==first.url.href)).slice(0,MAX_PAGES-1);
 const parts=[result.text],productLinks=[...result.productLinks];
 const businessPages=[result.businessPage];
 const fetchSecondary=async (href:string,deadline=signal,productOnly=false)=>{
  const attempt:WebsiteCoverage['pages'][number]={url:href,kind:productOnly?'product':'business',status:'unavailable'};
  coverage.pages.push(attempt);
  try{
   const next=validatePublicWebsiteUrl(href);await permitted(next);
   const page=await requestPage(next,0,false,deadline,async target=>{
    if(target.origin!==first.url.origin)throw new Error('Secondary website pages must stay on the original site.');
    if(productOnly){
     const destination=catalogUrl(target.href,first.url);
     if(!destination||!isProductUrl(destination)||[...target.searchParams].some(([key,value])=>destination.searchParams.get(key)!==value))throw new Error('Product links must lead to a public product page.');
    }
    await permitted(target);
   });
   const data=summarizeHtml(page,includeCatalog,includeKnowledge);
   attempt.url=page.url.href;
   attempt.status='read';
   return {url:page.url.href,...data};
  }catch(error){
   if(error instanceof RobotsRestrictedError)attempt.status='blocked';
   throw error;
  }
 };
 const productPages=new Set([first.url.href,...candidates]);
 const attemptedProductKeys=new Set([...productPages].map(url=>productUrlKey(url,first.url)));
 function readProductPages(found:WebsiteLink[],limit:number){
  if(!includeCatalog||limit<=0||signal.aborted)return [];
  const selected:string[]=[];
  for(const link of found){
   const url=catalogUrl(link.url,first.url);
   if(!url||!isProductUrl(url))continue;
   const key=productUrlKey(url.href,first.url);
   if(attemptedProductKeys.has(key))continue;
   attemptedProductKeys.add(key);
   productPages.add(url.href);
   selected.push(url.href);
   if(selected.length>=limit)break;
  }
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(7500)]);
  return selected.map(href=>fetchSecondary(href,deadline,true));
 }
 // Secondary public pages are best-effort and parallel so a slow page does not
 // block all other pages or consume the entire serverless function time budget.
 const productReads=readProductPages(result.productLinks,MAX_PRODUCT_PAGES);
 const [pageResults,productResults]=await Promise.all([Promise.allSettled(candidates.map(href=>fetchSecondary(href))),Promise.allSettled(productReads)]);
 const secondaryProducts:PreviewProduct[]=[];
 const discovered:typeof result.links=[];
 function collect(page:Awaited<ReturnType<typeof fetchSecondary>>){
  if(pages.includes(page.url))return;
  pages.push(page.url);parts.push(page.text);productLinks.push(...page.productLinks);
  secondaryProducts.push(...page.products);businessPages.push(page.businessPage);
  discovered.push(...page.links);
 }
 for(const response of pageResults)if(response.status==='fulfilled')collect(response.value);
 const followupUrls=includeKnowledge&&!signal.aborted?preferredLinks([...result.links,...discovered].filter(link=>!productPages.has(link.href)&&!pages.includes(link.href)&&!isProductUrl(new URL(link.href)))).slice(0,MAX_FOLLOWUP_PAGES):[];
 const profileDeadline=AbortSignal.any([signal,AbortSignal.timeout(6000)]);
 const [profileResults,extraProducts]=await Promise.all([
  Promise.allSettled(followupUrls.map(href=>fetchSecondary(href,profileDeadline))),
  Promise.allSettled(readProductPages(productLinks,MAX_PRODUCT_PAGES-productReads.length)),
 ]);
 for(const response of profileResults)if(response.status==='fulfilled')collect(response.value);
 const detailProducts=[...productResults,...extraProducts].flatMap(response=>response.status==='fulfilled'?response.value.products:[]);
 if(includeCatalog){
  const discoveredProductKeys=new Set(productLinks.flatMap(link=>{
   const url=catalogUrl(link.url,first.url);
   return url&&isProductUrl(url)?[productUrlKey(url.href,first.url)]:[];
  }));
  coverage.unreadProductLinks=[...discoveredProductKeys].filter(key=>!attemptedProductKeys.has(key)).length;
 }
 let text=parts.join('\n\n--- NEXT PAGE ---\n\n');
 const truncated=text.length>MAX_WEBSITE_TEXT_CHARS;
 if(truncated)text=text.slice(0,MAX_WEBSITE_TEXT_CHARS);
 if(text.replace(/PAGE:.*|TITLE:.*|DESCRIPTION:.*|VISIBLE TEXT:|TABLES:|STRUCTURED DATA:/g,'').trim().length<100 &&
    !businessPages.some(page=>page.galleryPhotos?.length))
  throw new Error('Not enough readable public text found. This site may require JavaScript or block automated visits. Upload screenshots or a PDF instead.');
 return {text,source:first.url.toString(),pages,truncated,productLinks,products:[...detailProducts,...result.products,...secondaryProducts],businessPages,coverage};
}
