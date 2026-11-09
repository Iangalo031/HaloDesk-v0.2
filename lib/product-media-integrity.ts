import type {PreviewProduct} from './preview-catalog';

function sameProduct(source:string|undefined,product:string) {
  if(!source)return false;
  try {
    const a=new URL(source),b=new URL(product);
    const host=(url:URL)=>url.hostname.replace(/^www\./i,'');
    if(host(a)!==host(b))return false;
    if(!/\/(?:products?|items?)\//i.test(a.pathname)&&!['product','product_id'].some(key=>a.searchParams.has(key)))return true;
    for(const url of [a,b]){for(const key of ['variant','size','color'])url.searchParams.delete(key);url.hash='';}
    return a.pathname.replace(/\/$/,'')===b.pathname.replace(/\/$/,'')&&a.search===b.search;
  }catch{return false;}
}

/** Keep links/text useful, but never reuse media whose recorded owner is another product. */
export function productMediaIntegrity(product:PreviewProduct):PreviewProduct {
  if(!product.url)return product;
  const result={...product},gallery=product.gallery;
  const crossed=gallery&&(gallery.ownerUrl?gallery.ownerUrl!==product.url:!sameProduct(gallery.source?.url,product.url));
  if(crossed){
    delete result.photo;delete result.gallery;delete result.gallerySummary;delete result.colorPhotos;delete result.catalogColors;
    if(result.variants)result.variants=result.variants.map(({photo:_photo,...rest})=>rest);
    return result;
  }
  if(result.photo&&!sameProduct(result.photo.source?.url,product.url))delete result.photo;
  if(result.colorPhotos)result.colorPhotos=result.colorPhotos.filter(item=>sameProduct(item.source?.url,product.url!));
  if(result.variants)result.variants=result.variants.map(variant=>{
    if(!variant.photo||sameProduct(variant.source?.url,product.url!))return variant;
    const {photo:_photo,...rest}=variant;return rest;
  });
  return result;
}
