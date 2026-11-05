import {NextResponse} from 'next/server';
import {reserveOwnerPreviewReply} from '@/lib/owner-preview';
import {getPreview} from '@/lib/preview-session';
import {rateLimit,requireSameOrigin,RequestError} from '@/lib/request-security';
import {summarizeConversation} from '@/lib/conversation-summary';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{requireSameOrigin(req);const s=await getPreview(req);
 if(!s.reviewed||!s.messages.length)throw new RequestError('Start a reviewed preview conversation first.',409);
 await rateLimit('preview-summary:'+s.id,3);
 await reserveOwnerPreviewReply(s);
 return NextResponse.json({summary:await summarizeConversation(s.messages)},{headers:noStore});
}catch(e){return apiError(e);}}
