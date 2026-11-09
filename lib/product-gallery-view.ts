import {productGallery,type ProductGalleryPage} from './product-gallery';

/** Shared by landing preview and React chat. Only the current image is mounted. */
export function mountProductPhotos(root:HTMLElement,href:string,name:string,identity:{productUrl:string;focusUrl?:string}) {
  root.replaceChildren();
  const doc=root.ownerDocument,controller=new AbortController(),pages=new Map<number,ProductGalleryPage>();
  let offset=0,index=0,page:ProductGalleryPage|undefined,busy=false,closed=false;
  root.className='hd-product-photos';root.setAttribute('aria-label','Captured photos of '+name);
  const element=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{
    const node=doc.createElement(tag);if(text)node.textContent=text;return node;
  };
  const status=element('p');status.setAttribute('role','status');
  const link=element('a');link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','Open original photo of '+name);
  const caption=element('p');caption.className='hd-photo-label';
  const controls=element('div');controls.className='hd-photo-controls';
  const previous=element('button','‹'),next=element('button','›'),position=element('span');
  position.setAttribute('aria-live','polite');previous.type=next.type='button';
  previous.setAttribute('aria-label','Previous photo of '+name);next.setAttribute('aria-label','Next photo of '+name);
  const note=element('small');controls.append(previous,position,next);root.append(status,link,caption,controls,note);
  function render() {
    if(closed)return;
    previous.disabled=busy||offset+index===0;next.disabled=busy||!page||offset+index+1>=page.count;
    controls.hidden=!page;link.hidden=!page;caption.hidden=true;note.hidden=!page;
    if(!page)return;
    const photo=page.photos[index];if(!photo)return;
    const src=photo.thumbnailUrl??photo.url;
    // Keep the current element during metadata paging. Remounting could cause
    // another source request when its server sends no-store headers.
    if(link.querySelector('img')?.getAttribute('src')!==src){
      link.replaceChildren();
      const image=element('img');image.alt=photo.alt??'Catalog photo of '+name;image.width=image.height=232;
      image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';
      image.addEventListener('error',()=>{if(!closed&&link.contains(image)){
        link.hidden=true;status.hidden=false;status.textContent='This source photo could not load. Open the product page to check it.';
      }},{once:true});
      link.href=photo.url;image.src=src;link.append(image);
    }
    if(photo.colors?.length){caption.textContent='Listed color: '+photo.colors.join(' / ');caption.hidden=false;}
    position.textContent=`${offset+index+1} / ${page.count}${page.limited?' captured':''}`;
    note.textContent='Catalog photos'+(page.limited?' · More may be available on the product page.':'.');
  }
  async function read(target:number,back=false) {
    if(busy||closed)return;
    busy=true;status.hidden=false;status.textContent='Loading photo details…';render();
    try {
      let data=pages.get(target);
      if(!data){
        const response=await fetch(href+'&offset='+target+(identity.focusUrl?'&focus='+encodeURIComponent(identity.focusUrl):''),{signal:controller.signal});
        const raw=await response.json();
        if(!response.ok)throw new Error('Could not load the captured photos.');
        if(raw?.schema!==2||raw?.product?.url!==identity.productUrl)throw new Error('These photos do not match this product. Please open its product page.');
        if(identity.focusUrl&&(raw.focusMatched!==true||raw.focusUrl!==identity.focusUrl))throw new Error('The selected photo has changed. Please open the product page for its current photos.');
        const gallery=productGallery(raw.photos,{url:'',checkedAt:''});
        if(!gallery?.photos.length||!Number.isInteger(raw.count)||raw.count<1||raw.count>24)throw new Error('No captured photos are available.');
        data={schema:2,product:raw.product,count:raw.count,limited:raw.limited===true,photos:gallery.photos.slice(0,4),next:null};pages.set(target,data);
      }
      if(closed)return;
      offset=target;index=back?data.photos.length-1:0;page=data;status.hidden=true;
    } catch(error) {
      if(!closed){status.textContent=error instanceof Error?error.message:'Photos are unavailable.';status.hidden=false;}
    } finally {busy=false;render();}
  }
  function move(direction:number) {
    if(busy||!page)return;
    if(index+direction>=0&&index+direction<page.photos.length){index+=direction;status.hidden=true;render();}
    else void read(offset+(direction>0?4:-4),direction<0);
  }
  previous.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
  void read(0);
  return ()=>{closed=true;controller.abort();};
}
