import {boundedJson} from '@/lib/request-security';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { isAITier } from '@/lib/ai-model';
import { sameOrigin } from '@/lib/owner-auth';
export const runtime='nodejs';
export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  if(!(await isAdmin()))return NextResponse.json({error:'Unauthorized.'},{status:401});
  try{
    const body=await boundedJson(req);const slug=String(body.slug||''),tier=body.ai_tier;
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!isAITier(tier))return NextResponse.json({error:'Invalid model tier.'},{status:400});
    const sql=db(),rows=await sql`UPDATE businesses SET ai_tier=${tier} WHERE slug=${slug} RETURNING id`;
    return rows.length?NextResponse.json({ok:true}):NextResponse.json({error:'Business not found.'},{status:404});
  }catch(e){console.error('AI model setting failed',e);return NextResponse.json({error:'Unable to save model tier.'},{status:503});}
}
