import {NextResponse} from 'next/server';
import {ownerBusiness} from '@/lib/owner-auth';
import {apiError,noStore} from '@/lib/api-errors';
import {RequestError} from '@/lib/request-security';
import {readBrainCatalog} from '@/lib/business-brain';
import {attachCatalogGalleries} from '@/lib/catalog-gallery-server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request) {
  try {
    const query=new URL(request.url).searchParams,access=await ownerBusiness(query.get('slug')??'');
    if(!access)throw new RequestError('Not authorized.',403);
    const raw=query.get('page')??'1',term=query.get('q')??'';
    if(!/^[1-9]\d{0,3}$/.test(raw)||Number(raw)>1000||term.length>80)throw new RequestError('Choose a valid product search or page.',400);
    const catalog=await readBrainCatalog(access.business.id,Number(raw),term);
    const products=catalog.products.map(product=>({...product,card:product.url?attachCatalogGalleries({reply:'',product_cards:[{
      name:product.name,url:product.url,photo:product.photo,
    }]},[product],`/api/public/business/${access.business.slug}/photos`).product_cards?.[0]:undefined}));
    return NextResponse.json({...catalog,products},{headers:noStore});
  } catch(error){return apiError(error);}
}
