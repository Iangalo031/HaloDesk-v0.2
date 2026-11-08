import {NextResponse} from 'next/server';
import {apiError} from '@/lib/api-errors';
import {galleryRequest,publishedGallery} from '@/lib/catalog-gallery-server';
export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(request:Request,{params}:{params:Promise<{slug:string}>}) {
  try {
    const {slug}=await params;
    const {product,offset}=galleryRequest(request);
    const gallery=await publishedGallery(slug,product,offset);
    return NextResponse.json(gallery,{headers:{
      'Cache-Control':'public, max-age=60, s-maxage=300',
      'Netlify-CDN-Cache-Control':'public, s-maxage=300',
    }});
  } catch(error) {return apiError(error);}
}
