import {boundedJson} from '@/lib/request-security';
import {randomUUID} from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { ownerBusiness,sameOrigin } from '@/lib/owner-auth';
export const runtime='nodejs';export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Schedule={day:number;start:string;end:string};
function readSchedule(value:unknown):Schedule[]|null{
  if(!Array.isArray(value)||value.length>7)return null;
  const out:Schedule[]=[];
  for(const v of value){
    if(!v||typeof v!=='object')return null;
    const day=Number(v.day),start=String(v.start||''),end=String(v.end||'');
    if(!Number.isInteger(day)||day<1||day>7||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end)||start>=end||out.some(s=>s.day===day))return null;
    out.push({day,start,end});
  }
  return out;
}
export async function GET(req:Request){
  const slug=new URL(req.url).searchParams.get('slug')||'';const access=await ownerBusiness(slug);
  if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
  const sql=db();const staff=await sql`SELECT s.id,s.name,s.active,s.created_at,
    COALESCE((SELECT json_agg(json_build_object('day',h.weekday,'start',to_char(h.start_time,'HH24:MI'),'end',to_char(h.end_time,'HH24:MI')) ORDER BY h.weekday) FROM staff_hours h WHERE h.staff_id=s.id),'[]'::json) AS schedule
    FROM staff_members s WHERE s.business_id=${access.business.id} ORDER BY s.name`;
  return NextResponse.json({staff});
}
export async function POST(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  try{
    const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
    if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
    const name=String(body.name||'').trim(),schedule=readSchedule(body.schedule);
    if(name.length<2||name.length>90||schedule===null)return NextResponse.json({error:'Invalid staff or schedule.'},{status:400});
    const sql=db(),id=randomUUID();
    await sql.transaction([sql`INSERT INTO staff_members(id,business_id,name) VALUES(${id},${access.business.id},${name})`,...schedule.map(s=>sql`INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time) VALUES(${access.business.id},${id},${s.day},${s.start},${s.end})`)]);
    return NextResponse.json({ok:true,id});
  }catch(e:unknown){
    if(e&&typeof e==='object'&&'code'in e&&(e as {code:string}).code==='23505')return NextResponse.json({error:'Staff name already exists.'},{status:409});
    console.error('Staff create failed',e);return NextResponse.json({error:'Could not create staff.'},{status:503});
  }
}
export async function PATCH(req:Request){
  if(!sameOrigin(req))return NextResponse.json({error:'Invalid origin.'},{status:403});
  try{
    const body=await boundedJson(req),access=await ownerBusiness(String(body.slug||''));
    if(!access)return NextResponse.json({error:'Not authorized.'},{status:403});
    const id=String(body.id||''),name=String(body.name||'').trim(),schedule=readSchedule(body.schedule);
    if(!uuid.test(id)||name.length<2||name.length>90||typeof body.active!=='boolean'||schedule===null)return NextResponse.json({error:'Invalid staff or schedule.'},{status:400});
    const sql=db();const exists=await sql`SELECT id FROM staff_members WHERE id=${id} AND business_id=${access.business.id}`;
    if(!exists.length)return NextResponse.json({error:'Staff not found.'},{status:404});
    const daySet=`{${schedule.map(s=>s.day).join(',')}}`;
    await sql.transaction([
      sql`UPDATE staff_members SET name=${name},active=${body.active} WHERE id=${id} AND business_id=${access.business.id}`,
      ...schedule.map(s=>sql`INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time) VALUES(${access.business.id},${id},${s.day},${s.start},${s.end})
       ON CONFLICT(staff_id,weekday) DO UPDATE SET start_time=EXCLUDED.start_time,end_time=EXCLUDED.end_time`),
      sql`DELETE FROM staff_hours WHERE business_id=${access.business.id} AND staff_id=${id} AND NOT(weekday=ANY(${daySet}::smallint[]))`
    ]);
    return NextResponse.json({ok:true});
  }catch(e:unknown){
    if(e&&typeof e==='object'&&'code'in e&&(e as {code:string}).code==='23505')return NextResponse.json({error:'Staff name already exists.'},{status:409});
    console.error('Staff update failed',e);return NextResponse.json({error:'Could not update staff.'},{status:503});
  }
}
