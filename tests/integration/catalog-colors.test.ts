import {describe,it,expect} from 'vitest';
import {catalogColorVersion,labelColorFamilies,requestedColorFamilies,productColorLabels,productColorPhoto,productColors,matchesRequestedColor,photoForColorRequest} from '@/lib/catalog-colors';
import {conversationEvidence,renderConversation} from '@/lib/conversation-answer';
import type {PreviewProduct} from '@/lib/preview-catalog';
import {summarizeHtml} from '@/lib/website-extract';
import {matchWebsiteProducts} from '@/lib/preview-catalog';

const url='https://shop.example.org/products/studio';
const source={url,checkedAt:'2026-11-08T00:00:00Z'};
const item=(colors:string[]):PreviewProduct=>({name:'Studio Set',description:'Training apparel',category:'Apparel',url,
  details:{source,sizes:['S','M'],colors},photo:{url:'https://shop.example.org/photos/main.jpg',source}});

describe('catalog color interpretation',()=>{
 it.each([
  ['Midnight Onyx',['black']],['Onyx',['black']],['Ebony',['black']],['Blush Pink',['pink']],['Champagne Beige',['beige']],['light yellow',['yellow']],
  ['Ivory',['off_white']],['Off-white',['off_white']],['Black / White',['black','white']],['Navy Blue',['navy']],
  ['Moon Mist',[]],['Midnight',[]],['Pearl',[]],['Default',[]],['assorted colors',[]],
 ])('groups %s while keeping ambiguity explicit',(label,expected)=>expect(labelColorFamilies(label)).toEqual(expected));
 it('recognizes customer language without merging off-white and white or a negated preference',()=>{
  expect(requestedColorFamilies('may puti ba kayong damit?')).toEqual(['white']);
  expect(requestedColorFamilies('gusto ko ng off-white')).toEqual(['off_white']);
  expect(requestedColorFamilies('hindi black, gusto white')).toEqual(['white']);
  expect(requestedColorFamilies('ayoko ng white')).toEqual([]);
 });
 it('does not invent a selectable color from a generic placeholder',()=>{
  expect(productColorLabels(item(['Default']))).toEqual([]);
 });
 it('requires an image paired to the requested variant when there are several colors',()=>{
  const product=item(['Moon Mist','Ember']);
  expect(productColorPhoto(product,'Moon Mist')).toBeUndefined();
  product.colorPhotos=[{label:'Moon Mist',photo:{url:'https://shop.example.org/photos/moon.jpg'},source}];
  expect(productColorPhoto(product,'Moon Mist')?.url).toContain('/moon.jpg');
  expect(productColorPhoto(product,'Ember')).toBeUndefined();
  product.colorPhotos.push({label:'Moon Mist',photo:{url:'https://shop.example.org/photos/back.jpg'},source});
  expect(productColorPhoto(product,'Moon Mist')?.url).toContain('/moon.jpg');
 });
 it('retains current variant photo estimates with provenance and rejects stale image associations',()=>{
  const product=item(['Moon Mist']);
  product.catalogColors={version:catalogColorVersion,search:'white',entries:[{label:'Moon Mist',basis:'photo',families:['white'],
    imageUrl:product.photo!.url,imageHash:'a'.repeat(64),checkedAt:source.checkedAt}]};
  expect(productColors(product)[0]).toMatchObject({basis:'photo',label:'Moon Mist',families:['white']});
  expect(matchesRequestedColor(product,['white'])).toBe(true);
  product.photo!.url='https://shop.example.org/photos/new.jpg';
  expect(productColors(product)[0]).toMatchObject({basis:'unknown',families:[]});
 });
 it('never matches beige or off-white as an exact white option or displays an unrelated variant photo',()=>{
  for(const label of ['Champagne Beige','Ivory','Off-white'])expect(matchesRequestedColor(item([label]),['white'])).toBe(false);
  expect(photoForColorRequest(item(['Black','White']),'show me the white option')).toBeUndefined();
 });
 it('extracts an exact color/photo pairing without treating the main photo as every variant',()=>{
  const html='<main><h1>Studio Set</h1><fieldset><legend>Color</legend><button type="button">Moon Mist</button><button type="button">Ember</button></fieldset>'+
    '<div data-product-gallery><img alt="Studio Set in Moon Mist" src="/photos/moon.jpg"></div></main>';
  const scan=summarizeHtml({url:new URL(url),html},true,true,true);
  const products=matchWebsiteProducts([],scan.productLinks,url,scan.text,scan.products);
  expect(products[0].details?.colors).toEqual(['Moon Mist','Ember']);
  expect(products[0].colorPhotos).toEqual([{label:'Moon Mist',photo:{url:'https://shop.example.org/photos/moon.jpg'},source:expect.objectContaining({url})}]);
  expect(productColorPhoto(products[0],'Ember')).toBeUndefined();
 });
});

describe('server-counted catalog evidence',()=>{
 it('supports a computed total even when the model receives only a search shortlist',()=>{
  const products=[item(['Black']),{...item(['White']),name:'Court Top',url:'https://shop.example.org/products/court'}];
  const evidence=conversationEvidence([],[],[],products,{question:'Ilan lahat at may puti ba?',history:[]},[],
    {product_count:137,limited:true});
  expect(JSON.parse(evidence.find(row=>row.id==='C0')!.text)).toMatchObject({catalog_product_count:137,coverage:'partial'});
  const reply=renderConversation({parts:[
    {kind:'supported',text:'May 137 products sa captured catalog; partial pa ang scan.',evidence_ids:['C0']},
    {kind:'supported',text:'May White na color option ang Court Top.',evidence_ids:['P1']},
  ]},evidence,products,{question:'Ilan lahat at may puti ba?'});
  expect(reply.reply).toContain('137');expect(reply.reply).toContain('White');
  expect(reply.reply).not.toContain('confirmation');
 });
 it('makes an imported catalog count usable while rejecting an invented price and retaining a separate color answer',()=>{
  const products=[item(['Black']),{...item(['White']),name:'Court Top',url:'https://shop.example.org/products/court'}];
  const evidence=conversationEvidence([],[],[],products);
  expect(renderConversation({parts:[{kind:'supported',text:'May 2 products sa na-review na listahan.',evidence_ids:['C0']}]},evidence).reply).toContain('2 products');
  const reply=renderConversation({parts:[
    {kind:'supported',text:'The price is PHP 99999.',evidence_ids:['P0']},
    {kind:'supported',text:'The Court Top lists White.',evidence_ids:['P1']},
  ]},evidence,products);
  expect(reply.reply).not.toContain('99999');expect(reply.reply).toContain('White');
 });
 it('prioritizes a matching color over generic detailed products in the context budget',()=>{
  const products=Array.from({length:20},(_,i)=>({...item([i===19?'White':'Black']),name:'Product '+i,
    details:{...item([]).details!,colors:[i===19?'White':'Black'],sizeChart:{measurements:'X'.repeat(2000)}}}));
  const evidence=conversationEvidence([],[],[],products,{question:'may puti ba?',history:[]});
  expect(evidence[0].id).toBe('P19');
  expect(JSON.parse(evidence[0].text).color_search_groups).toEqual([{label:'White',families:['white'],basis:'label'}]);
 });
});
