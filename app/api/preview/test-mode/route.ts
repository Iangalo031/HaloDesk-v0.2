import {NextResponse} from 'next/server';
import {noStore} from '@/lib/api-errors';
import {previewOwner} from '@/lib/owner-preview';
import {ownerPreviewTestEnabled,previewConfiguration} from '@/lib/preview-config';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(){
 const enabled=ownerPreviewTestEnabled()&&previewConfiguration().ready;
 const active=enabled&&!!await previewOwner(true);
 return NextResponse.json({enabled,active},{headers:noStore});
}
