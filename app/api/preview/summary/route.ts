import {NextResponse} from 'next/server';
import {previewReplyMode,reservePreviewReply} from '@/lib/owner-preview';
import {getPreview} from '@/lib/preview-session';
import {rateLimit,requireSameOrigin,RequestError} from '@/lib/request-security';
import {summarizeConversation} from '@/lib/conversation-summary';
import {apiError,noStore} from '@/lib/api-errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){try{requireSameOrigin(req);const s=await getPreview(req);
 if(!s.reviewed||!s.messages.length)throw new RequestError('Start a reviewed preview conversation first.',409);
 const mode=previewReplyMode(s);
 await rateLimit('preview-summary:'+s.id,mode==='guest'?1:3,3600,{message:'This preview has reached its hourly summary limit.'});
 await reservePreviewReply(mode);
 return NextResponse.json({summary:await summarizeConversation(s.messages.map(({role,content})=>({role,content})))},{headers:noStore});
}catch(e){return apiError(e);}}
