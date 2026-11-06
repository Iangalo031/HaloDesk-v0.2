import { NextResponse } from 'next/server';
import { db,findBusiness } from '@/lib/db';
import {messageWithMedia} from '@/lib/product-media';
export const runtime='nodejs';export const dynamic='force-dynamic';
const validSession=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(req:Request){
  const url=new URL(req.url);const slug=url.searchParams.get('slug')||'',session=url.searchParams.get('session_id')||'';
  if(!/^[a-z0-9-]{1,65}$/.test(slug)||!validSession.test(session))return NextResponse.json({error:'Invalid session.'},{status:400});
  try{
    const b=await findBusiness(slug);if(!b)return NextResponse.json({error:'Business unavailable.'},{status:404});
    const sql=db();
    const [rows,ctrl]=await Promise.all([
      sql`SELECT role,content,id FROM (SELECT role,content,id FROM messages WHERE business_id=${b.id} AND session_id=${session} ORDER BY id DESC LIMIT 100) m ORDER BY id ASC`,
      sql`SELECT mode FROM chat_controls WHERE business_id=${b.id} AND session_id=${session}`
    ]);
    return NextResponse.json({mode:ctrl[0]?.mode||'ai',messages:rows.map(r=>messageWithMedia({role:r.role,content:r.content}))},{headers:{'Cache-Control':'no-store'}});
  }catch(e){console.error('Chat session error',e);return NextResponse.json({error:'Unable to retrieve conversation.'},{status:503});}
}
