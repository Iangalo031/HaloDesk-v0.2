import robotsParser from 'robots-parser';
import {lookup} from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import {load} from 'cheerio';
import {websiteSource,type WebsiteLink} from './preview-catalog';
import {isPublicIPv4,isRestrictedIPv6,validatePublicWebsiteUrl} from './website-safety';

const MAX_PAGE_BYTES=750_000;
const MAX_PAGES=4;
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
async function requestPage(url:URL,redirects=0,robots=false,signal?:AbortSignal):Promise<PageResponse>{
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
  return requestPage(target,redirects+1,robots,signal);
 }
 if(robots&&[404,410].includes(result.code))return {url,html:''};
 if(result.code!==200)throw new Error(`Website returned HTTP ${result.code}. Public pages only; login-protected sites are not supported.`);
 const contentType=String(result.headers['content-type']||'').toLowerCase();
 if(!robots&&!/^text\/html|^application\/xhtml\+xml/.test(contentType))throw new Error('Website URL must lead to an HTML page. For PDF menus, use file upload instead.');
 if(result.headers['content-encoding']&&result.headers['content-encoding']!=='identity')throw new Error('Website uses an unsupported compressed response. Try uploading a page screenshot.');
 return {url,html:result.body.toString('utf8')};
}
function summarizeHtml(page:PageResponse){
 const $=load(page.html);
 const links:{href:string;score:number}[]=[];
 const productLinks:WebsiteLink[]=[];
 function recordLink(label:string, raw:string){
  if(!label||!raw||productLinks.length>=100)return;
  try{
   const url=websiteSource(new URL(raw,page.url).href);
   if(!url||url.origin!==page.url.origin||/\/(?:cart|checkout|account|login|admin|api)(?:\/|$)/i.test(url.pathname))return;
   const query=new URLSearchParams();
   for(const key of ['product','product_id','slug','variant']){
    const value=url.searchParams.get(key);
    if(value&&/^[\p{L}\p{N}_-]{1,120}$/u.test(value))query.set(key,value);
   }
   url.search=query.toString();
   if(url.pathname==='/'&&!url.search)return;
   productLinks.push({label:label.slice(0,150),url:url.href});
  }catch{}
 }
 $('a[href]').each((_idx,el)=>{
  const raw=$(el).attr('href');if(!raw||/^(#|mailto:|tel:|javascript:)/i.test(raw))return;
  const anchor=$(el);
  const title=anchor.find('h1,h2,h3,h4,[itemprop="name"]').first().text().trim();
  const labelText=title||anchor.attr('aria-label')||anchor.attr('title')||anchor.text().trim()||anchor.find('img[alt]').first().attr('alt')||'';
  try{
   const u=validatePublicWebsiteUrl(new URL(raw,page.url).toString());
   if(u.origin!==page.url.origin||/\.(?:pdf|jpg|jpeg|png|webp|gif|zip|xml|ics)$/i.test(u.pathname))return;
   recordLink(labelText,raw);
   u.search='';u.hash='';
   const label=($(el).text()+' '+u.pathname).toLowerCase();
   const score=/\b(services?|menu|pricing|prices|rates?)\b/i.test(label)?10:/\b(shop|store|collections?|catalog)\b/i.test(label)?8:/\b(hours?|contact|faq|about|team)\b/i.test(label)?6:0;
   if(score>0)links.push({href:u.toString(),score});
  }catch{}
 });
 function structuredLinks(node:unknown, depth=0){
  if(!node||typeof node!=='object'||depth>6||productLinks.length>=100)return;
  if(Array.isArray(node)){for(const item of node.slice(0,100))structuredLinks(item,depth+1);return;}
  const value=node as Record<string,unknown>;
  const types=Array.isArray(value['@type'])?value['@type']:[value['@type']];
  if(types.includes('Product')&&typeof value.name==='string'&&typeof value.url==='string')recordLink(value.name,value.url);
  for(const key of ['@graph','itemListElement','item','mainEntity'])structuredLinks(value[key],depth+1);
 }
 const ldJson:string[]=[];
 $('script[type="application/ld+json"]').slice(0,5).each((_idx,el)=>{const s=$(el).html()||'';if(s.length<40_000)try{structuredLinks(JSON.parse(s));}catch{}if(s.length<5000)ldJson.push(s);});
 const meta=$('meta[name="description"]').attr('content')||'';
 const title=$('title').first().text();
 $('script,style,noscript,svg,iframe,form,button').remove();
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
 const text=`PAGE: ${page.url.toString()}\nTITLE: ${title}\nDESCRIPTION: ${meta}\nVISIBLE TEXT:\n${bodyText}\nFOOTER (may include hours and contact details):\n${pageFooter}\nTABLES:\n${tables.join('\n')}\nSTRUCTURED DATA:\n${ldJson.join('\n')}`;
 return {text:text.slice(0,18000),links,productLinks};
}
export async function extractWebsite(urlInput:string):Promise<{text:string;truncated:boolean;source:string;pages:string[];productLinks:WebsiteLink[]}>{
 const signal=AbortSignal.timeout(20_000);
 const root=validatePublicWebsiteUrl(urlInput);
 const robotsCache=new Map<string,ReturnType<typeof robotsParser>>();
 async function permitted(url:URL){
  let rules=robotsCache.get(url.origin);
  if(!rules){const response=await requestPage(new URL('/robots.txt',url),0,true,signal);if(response.url.origin!==url.origin)throw new Error('Website robots rules redirect to another domain. Upload a file instead.');rules=robotsParser(new URL('/robots.txt',url).toString(),response.html);robotsCache.set(url.origin,rules);}
  if(rules.isAllowed(url.toString(),'HaloDesk-Business-Importer')===false)throw new Error('Website does not permit automated reading of this page. Upload your own business file instead.');
 }
 await permitted(root);
 const first=await requestPage(root,0,false,signal);
 if(first.url.origin!==root.origin)await permitted(first.url);
 const pages=[first.url.toString()];
 const result=summarizeHtml(first);
 const candidates=[...new Map(result.links.sort((a,b)=>b.score-a.score).map(x=>[x.href,x])).values()].slice(0,MAX_PAGES-1);
 const parts=[result.text],productLinks=[...result.productLinks];
 // Secondary public pages are best-effort and parallel so a slow page does not
 // block all other pages or consume the entire serverless function time budget.
 const pageResults=await Promise.allSettled(candidates.map(async item=>{
  const next=validatePublicWebsiteUrl(item.href);await permitted(next);
  const page=await requestPage(next,0,false,signal);
  await permitted(page.url);
  return page.url.origin===first.url.origin?{url:page.url.toString(),...summarizeHtml(page)}:null;
 }));
 for(const response of pageResults){
  if(response.status==='fulfilled'&&response.value&&!pages.includes(response.value.url)){
   pages.push(response.value.url);parts.push(response.value.text);productLinks.push(...response.value.productLinks);
  }
 }
 let text=parts.join('\n\n--- NEXT PAGE ---\n\n');
 const truncated=text.length>MAX_WEBSITE_TEXT_CHARS;
 if(truncated)text=text.slice(0,MAX_WEBSITE_TEXT_CHARS);
 if(text.replace(/PAGE:.*|TITLE:.*|DESCRIPTION:.*|VISIBLE TEXT:|TABLES:|STRUCTURED DATA:/g,'').trim().length<100)
  throw new Error('Not enough readable public text found. This site may require JavaScript or block automated visits. Upload screenshots or a PDF instead.');
 return {text,source:first.url.toString(),pages,truncated,productLinks};
}
