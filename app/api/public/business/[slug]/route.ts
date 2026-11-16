import { NextResponse } from 'next/server';
import { findBusiness,getServices } from '@/lib/db';
export const runtime='nodejs';
export async function GET(_:Request,{params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  try{
    const business=await findBusiness(slug);
    if(!business) return NextResponse.json({error:'Not found'},{status:404});
    const services=await getServices(business.id);
    return NextResponse.json({name:business.name,category:business.category,description:business.description,timezone:business.timezone,
      services:services.map(s=>({name:s.name,price:s.price,currency:s.currency,duration_minutes:s.duration_minutes,
        ...(s.price_note ? {price_note:s.price_note} : {}), ...(s.duration_note ? {duration_note:s.duration_note} : {})}))});
  }catch{return NextResponse.json({error:'Service unavailable'},{status:503});}
}
