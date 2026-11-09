import {NextResponse} from 'next/server';
import {apiError,noStore} from '@/lib/api-errors';
import {db} from '@/lib/db';
import {getPreviewAccess} from '@/lib/preview-session';
import {galleryRequest,safeGalleryPage} from '@/lib/catalog-gallery-server';
import {RequestError} from '@/lib/request-security';
export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(request:Request) {
  try {
    const {product,offset,focus}=galleryRequest(request);
    const session=await getPreviewAccess(request);
    if (!session.reviewed) throw new RequestError('Review the extracted information first.',403);
    const [row]=await db()`SELECT halodesk_catalog_gallery_focus(p,${offset},${focus}) AS gallery FROM preview_sessions s
      CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.draft->'products','[]'::jsonb)) p
      WHERE s.id=${session.id} AND s.revision=${session.revision} AND s.reviewed AND s.expires_at>now()
        AND p->>'url'=${product} LIMIT 1`;
    if (!row) throw new RequestError('This product has no reviewed photos.',404);
    return NextResponse.json(safeGalleryPage(row.gallery,product,focus),{headers:noStore});
  } catch(error) {return apiError(error);}
}
