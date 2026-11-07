import {chatResponse} from '@/lib/chat-response';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=150;
export async function POST(req:Request){return chatResponse(req);}
