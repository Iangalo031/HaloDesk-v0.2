import { NextResponse } from 'next/server';
import { OWNER_COOKIE, ownerCookieOptions, sameOrigin } from '@/lib/owner-auth';
import {FACEBOOK_FLOW_COOKIE,facebookFlowCookieOptions} from '@/lib/facebook/oauth';
import {PREVIEW_COOKIE} from '@/lib/preview-session';
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid request origin.'},{status:403});
  const res=NextResponse.json({ok:true});
  res.cookies.set(OWNER_COOKIE,'',{...ownerCookieOptions,maxAge:0});
  res.cookies.set(FACEBOOK_FLOW_COOKIE,'',{...facebookFlowCookieOptions,maxAge:0});
  res.cookies.set(PREVIEW_COOKIE,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:0});
  return res;
}
