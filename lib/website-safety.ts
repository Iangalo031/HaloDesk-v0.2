import {BlockList,isIP} from 'node:net';
import {WebsiteReadError} from './website-errors';

const marketplaceDomains = [
  'lazada.com', 'lazada.com.ph', 'lazada.sg', 'lazada.com.my', 'lazada.co.th', 'lazada.vn', 'lazada.co.id',
  'shopee.com', 'shopee.ph', 'shopee.sg', 'shopee.com.my', 'shopee.co.th', 'shopee.vn',
  'shopee.co.id', 'shopee.tw', 'shopee.com.tw', 'shopee.com.br', 'shope.ee', 'shp.ee',
];

export function validateWebsiteScanUrl(raw: string): URL {
  const url = validatePublicWebsiteUrl(raw);
  if (marketplaceDomains.some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain))) {
    throw new WebsiteReadError(
      'MARKETPLACE_CATALOG_REQUIRED',
      'This is a shared marketplace. Upload a catalog CSV or files for your own seller shop, or enter your independent business website.',
    );
  }
  return url;
}

// Default-deny URLs that could reach local infrastructure. Hostnames are resolved and
// pinned to a checked public IPv4 address by website-extract.ts before connecting.
const blocked=new BlockList();
for(const [subnet,prefix] of [
 ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
 ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
 ['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],
 ['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]
] as [string,number][])blocked.addSubnet(subnet,prefix,'ipv4');
const blocked6=new BlockList();
for(const [subnet,prefix] of [
 ['::',128],['::1',128],['::ffff:0:0',96],['fc00::',7],
 ['fe80::',10],['ff00::',8],['2001:db8::',32],['2001:10::',28]
] as [string,number][])blocked6.addSubnet(subnet,prefix,'ipv6');

export function isPublicIPv4(ip:string):boolean{return isIP(ip)===4&&!blocked.check(ip,'ipv4');}
export function isRestrictedIPv6(ip:string):boolean{return isIP(ip)!==6||blocked6.check(ip,'ipv6');}
export function isFacebookHost(host:string){return ['facebook.com','facebook.net','fb.com','fb.me','fb.watch'].some(d=>host===d||host.endsWith('.'+d));}
export class FacebookConnectionRequiredError extends Error {}
/** Canonical www/apex aliases only, with no HTTPS downgrade or unrelated subdomain. */
export function sameBusinessWebsite(from:URL,target:URL):boolean {
 return from.hostname.replace(/^www\./i,'')===target.hostname.replace(/^www\./i,'') &&
  !from.port&&!target.port&&!from.username&&!from.password&&!target.username&&!target.password &&
  ['http:','https:'].includes(from.protocol)&&['http:','https:'].includes(target.protocol)&&
  (from.protocol!=='https:'||target.protocol==='https:');
}
export function validatePublicWebsiteUrl(raw:string):URL{
 if(typeof raw!=='string'||raw.length>2048)throw new Error('Website URL is too long.');
 let value=raw.trim();
 if(!/^https?:\/\//i.test(value))value='https://'+value;
 let url:URL;
 try{url=new URL(value);}catch{throw new Error('Enter a valid website URL, for example https://mybusiness.com.');}
 if(!['http:','https:'].includes(url.protocol))throw new Error('Only http/https website links are allowed.');
 if(url.username||url.password||url.hash.length>2000)throw new Error('Website URLs cannot contain credentials or long fragments.');
 if(url.port&&url.port!==(url.protocol==='https:'?'443':'80'))throw new Error('Custom website ports are not allowed.');
 const host=url.hostname.toLowerCase();
 if(isFacebookHost(host))throw new FacebookConnectionRequiredError('Facebook Page access requires an authorized Meta connection and permitted Page access. Connect your Page first, or upload your own Page screenshots, menu, or business document instead.');
 if(isIP(host)||host.endsWith('.')||host.length>253||!host.includes('.')||
    !/^[a-z0-9.-]+$/i.test(host)||
    /(^|\.)(localhost|local|internal|lan|home|test|invalid|example|onion|corp|svc)$/.test(host)||
    host.split('.').some(x=>!x||x.length>63||x.startsWith('-')||x.endsWith('-')))
  throw new Error('Only public business website domain names are supported.');
 url.hash='';
 return url;
}
