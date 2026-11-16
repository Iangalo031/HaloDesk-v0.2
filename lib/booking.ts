import { DateTime } from 'luxon';
import { db, type Business, type Service, getServices } from './db';
import { notifyBooking } from './notifications';
import { notifyOwners } from './owner-notifications';

export type BookingCalendarStatus = {hours:boolean; service:boolean; staff:boolean; staff_names:string[]; staff_scheduled:boolean};

export async function readBookingCalendar(businessId:string, includeScheduleStatus=false) {
  const [calendar]=await db()`SELECT (b.hours_verified AND cardinality(b.open_days)>0 AND b.open_time<b.close_time) AS hours,
    EXISTS(SELECT 1 FROM services s WHERE s.business_id=b.id AND s.active) AS service,
    EXISTS(SELECT 1 FROM staff_members s JOIN staff_hours h ON h.staff_id=s.id AND h.business_id=s.business_id
      WHERE s.business_id=b.id AND s.active AND h.weekday=ANY(b.open_days)
      AND GREATEST(h.start_time,b.open_time)<LEAST(h.end_time,b.close_time)) AS staff,
    ARRAY(SELECT s.name FROM staff_members s WHERE s.business_id=b.id AND s.active ORDER BY s.name LIMIT 30) AS staff_names,
    CASE WHEN ${includeScheduleStatus} THEN EXISTS(SELECT 1 FROM staff_members s JOIN staff_hours h ON h.staff_id=s.id
      WHERE s.business_id=b.id AND s.active) ELSE false END AS staff_scheduled
    FROM businesses b WHERE b.id=${businessId}`;
  return calendar as BookingCalendarStatus|undefined;
}

export function getSlot(business: Business, day: string, time: string, duration: number) {
  if(business.hours_verified===false)return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const start=DateTime.fromISO(`${day}T${time}`,{zone:business.timezone});
  if (!start.isValid || start.toFormat('yyyy-MM-dd')!==day || start.toFormat('HH:mm')!==time) return null;
  const now=DateTime.now().setZone(business.timezone);
  if (start < now.plus({minutes:5}) || start > now.plus({days:60})) return null;
  if (!business.open_days.includes(start.weekday)) return null;
  const open=DateTime.fromISO(`${day}T${String(business.open_time).slice(0,5)}`,{zone:business.timezone});
  const close=DateTime.fromISO(`${day}T${String(business.close_time).slice(0,5)}`,{zone:business.timezone});
  const end=start.plus({minutes:duration});
  if(start<open || end>close || start.minute%30!==0) return null;
  return {start,end};
}
function normalized(v:string){return v.trim().toLocaleLowerCase('en-US');}
async function serviceNamed(business:Business,name:string){
  return (await getServices(business.id)).find(s=>normalized(s.name)===normalized(name)) ?? null;
}
type StaffRow={id:string;name:string;weekday:number;start_time:string;end_time:string};
async function eligibleStaff(business:Business,weekday:number,staffName?:string|null):Promise<StaffRow[]> {
  const sql=db();
  const rows=await sql`SELECT s.id,s.name,h.weekday,h.start_time,h.end_time
    FROM staff_members s JOIN staff_hours h ON h.staff_id=s.id AND h.business_id=s.business_id
    WHERE s.business_id=${business.id} AND s.active=true AND h.weekday=${weekday} ORDER BY s.name`;
  return (rows as StaffRow[]).filter(r=>!staffName || normalized(r.name)===normalized(staffName));
}
async function canStaffTake(business:Business,staff:StaffRow,start:DateTime,end:DateTime,ignoreId?:string){
  const date=start.toISODate() as string;
  const from=DateTime.fromISO(`${date}T${String(staff.start_time).slice(0,5)}`,{zone:business.timezone});
  const to=DateTime.fromISO(`${date}T${String(staff.end_time).slice(0,5)}`,{zone:business.timezone});
  if(start<from || end>to) return false;
  const sql=db();const begin=start.toUTC().toISO() as string;const finish=end.toUTC().toISO() as string;
  const conflicts=await sql`SELECT
    EXISTS(SELECT 1 FROM appointments WHERE business_id=${business.id} AND staff_id=${staff.id} AND status='confirmed'
      AND starts_at < ${finish} AND ends_at > ${begin} AND (${ignoreId||null}::uuid IS NULL OR id<>${ignoreId||null}::uuid)) AS booked,
    EXISTS(SELECT 1 FROM staff_blocks WHERE business_id=${business.id} AND staff_id=${staff.id}
      AND starts_at < ${finish} AND ends_at > ${begin}) AS blocked`;
  return !conflicts[0].booked && !conflicts[0].blocked;
}
export async function availableSlotsForServices(business:Business,day:string,services:Service[],staffName?:string|null){
  if(business.hours_verified===false)return {error:'Business opening hours have not been verified. Please contact staff.'};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) return {error:'Invalid date: use YYYY-MM-DD.'};
  const requested=DateTime.fromISO(day,{zone:business.timezone});
  if(!requested.isValid||requested.toFormat('yyyy-MM-dd')!==day||requested<DateTime.now().setZone(business.timezone).startOf('day')||requested>DateTime.now().setZone(business.timezone).plus({days:60})) return {error:'That date is invalid or outside the booking window.'};
  const staff=await eligibleStaff(business,requested.weekday,staffName);
  if(!staff.length) return {offers:services.map(service=>({date:day,service:service.name,timezone:business.timezone,
    available_times:[] as string[],staff_names:[] as string[],error:'No available staff matching this request.'}))};
  // Batch read one business day instead of querying Neon for every 30-minute slot.
  const sql=db();
  const dayStart=requested.startOf('day').toUTC().toISO() as string;
  const dayEnd=requested.plus({days:1}).startOf('day').toUTC().toISO() as string;
  const [booked,blocked]=await Promise.all([
    sql`SELECT staff_id,starts_at,ends_at FROM appointments WHERE business_id=${business.id} AND status='confirmed'
      AND starts_at < ${dayEnd} AND ends_at > ${dayStart}`,
    sql`SELECT staff_id,starts_at,ends_at FROM staff_blocks WHERE business_id=${business.id}
      AND starts_at < ${dayEnd} AND ends_at > ${dayStart}`
  ]);
  const memberWindows=staff.map(member=>({...member,
    open:DateTime.fromISO(`${day}T${String(member.start_time).slice(0,5)}`,{zone:business.timezone}).toMillis(),
    close:DateTime.fromISO(`${day}T${String(member.end_time).slice(0,5)}`,{zone:business.timezone}).toMillis(),
    conflicts:[...booked,...blocked].filter(row=>row.staff_id===member.id).map(row=>({
      start:new Date(row.starts_at).getTime(),end:new Date(row.ends_at).getTime(),
    })),
  }));
  const starts=Array.from({length:48},(_,i)=>`${String(Math.floor(i/2)).padStart(2,'0')}:${i%2?'30':'00'}`);
  return {offers:services.map(service=>{
    const times:string[]=[];const staffNames=new Set<string>();
    for(const time of starts){
      const slot=getSlot(business,day,time,service.duration_minutes);
      if(!slot)continue;
      const begin=slot.start.toMillis(),finish=slot.end.toMillis();
      const member=memberWindows.find(window=>begin>=window.open&&finish<=window.close&&
        !window.conflicts.some(conflict=>begin<conflict.end&&finish>conflict.start));
      if(member){times.push(time);staffNames.add(member.name);}
    }
    return {date:day,service:service.name,timezone:business.timezone,available_times:times,staff_names:[...staffNames],requested_staff:staffName||null};
  })};
}
type SlotOffer={date:string;service:string;timezone:string;available_times:string[];staff_names:string[];requested_staff?:string|null;error?:string};
export async function availableSlots(business:Business,day:string,serviceName:string,staffName?:string|null):Promise<SlotOffer|{error:string;available_times?:never}>{
  if(business.hours_verified===false)return {error:'Business opening hours have not been verified. Please contact staff.'};
  const service=await serviceNamed(business,serviceName);
  if(!service)return {error:'Unknown service. Choose one of the listed services.'};
  const result=await availableSlotsForServices(business,day,[service],staffName);
  return result.offers?.[0]??{error:result.error??'No available times.'};
}
export type BookingValues={service_name:string;date:string;start_time:string;customer_name:string;customer_phone:string;customer_email:string|null;staff_name?:string|null};
type MessengerReview={id:string;session:string;trackNotification?:(task:Promise<void>)=>void};
export function bookingContact(values:BookingValues):{name:string;phone:string;email:string|null}|{error:string}{
  const name=values.customer_name.trim(),phone=values.customer_phone.trim(),email=values.customer_email?.trim()||null;
  if(name.length<2||name.length>100||phone.replace(/\D/g,'').length<7||phone.length>32||!/^[+\d\s()\-]+$/.test(phone))return {error:'Valid customer name and phone are required.'};
  if(email&&(email.length>150||!/^\S+@\S+\.\S+$/.test(email)))return {error:'Invalid email.'};
  return {name,phone,email};
}
export async function createBooking(business:Business,values:BookingValues,review?:MessengerReview){
  const service:Service|null=await serviceNamed(business,values.service_name);
  if(!service)return {success:false,error:'Unknown service.'};
  const slot=getSlot(business,values.date,values.start_time,service.duration_minutes);
  if(!slot)return {success:false,error:'Invalid or unavailable time. Check availability first.'};
  const contact=bookingContact(values);
  if('error' in contact)return {success:false,error:contact.error};
  const {name,phone,email}=contact;
  const staff=await eligibleStaff(business,slot.start.weekday,values.staff_name);
  if(!staff.length)return {success:false,error:'Requested staff is not scheduled at that time.'};
  const sql=db();
  for(const member of staff){
    if(!(await canStaffTake(business,member,slot.start,slot.end)))continue;
    try{
      const starts=slot.start.toUTC().toISO(),ends=slot.end.toUTC().toISO();
      const rows=review?await sql`WITH active_business AS (
        SELECT id FROM businesses WHERE id=${business.id} AND active AND hours_verified
          AND brain_revision=${business.brain_revision??0} FOR SHARE
      ), eligible AS (
        SELECT r.id,r.business_id FROM messenger_booking_reviews r
        JOIN active_business b ON b.id=r.business_id
        JOIN channel_conversations v ON v.business_id=r.business_id AND v.session_id=r.session_id
        JOIN business_channels c ON c.id=v.channel_id AND c.business_id=v.business_id
        JOIN owner_users u ON u.id=c.connected_owner_id AND u.active AND NOT u.force_password_change
        JOIN business_memberships m ON m.business_id=r.business_id AND m.owner_user_id=u.id AND m.active AND m.role='owner'
        WHERE r.id=${review.id} AND r.session_id=${review.session} AND r.status='pending'
          AND r.expires_at>now() AND r.brain_revision=${business.brain_revision??0}
          AND c.provider='messenger' AND c.subscribed AND c.auto_reply AND c.expires_at>now()
          AND v.last_customer_message_at>now()-interval '24 hours'
          AND NOT EXISTS(SELECT 1 FROM chat_controls WHERE business_id=r.business_id AND session_id=r.session_id AND mode='human')
          AND EXISTS(SELECT 1 FROM services s WHERE s.id=${service.id} AND s.business_id=r.business_id AND s.active)
          AND EXISTS(SELECT 1 FROM staff_members s WHERE s.id=${member.id} AND s.business_id=r.business_id AND s.active)
        FOR UPDATE OF r
      ), appointment AS (
        INSERT INTO appointments(id,business_id,staff_id,service_id,starts_at,ends_at,customer_name,customer_phone,customer_email)
        SELECT id,business_id,${member.id}::uuid,${service.id}::uuid,${starts}::timestamptz,${ends}::timestamptz,${name},${phone},${email}
        FROM eligible RETURNING id
      ) UPDATE messenger_booking_reviews r SET status='confirmed',details=NULL FROM appointment a WHERE r.id=a.id RETURNING a.id`:
      await sql`INSERT INTO appointments(business_id,staff_id,service_id,starts_at,ends_at,customer_name,customer_phone,customer_email)
        VALUES(${business.id},${member.id},${service.id},${starts},${ends},${name},${phone},${email}) RETURNING id`;
      if(!rows.length)return {success:false,error:'The booking review is no longer available. Please request a new time.'};
      const appointmentId=String(rows[0].id);
      const notices=async()=>{
        const notification=await notifyBooking(business,{id:appointmentId,service:service.name,customer_name:name,customer_email:email,date:values.date,time:values.start_time,staff_name:member.name},'confirmed');
        try{await notifyOwners(business,'booking_created',`Customer: ${name}\nService: ${service.name}\nStaff: ${member.name}\nWhen: ${values.date} ${values.start_time} (${business.timezone})`,{appointmentId});}catch(e){console.error('Owner booking email failed',e);}
        return notification;
      };
      const notificationTask=notices();
      if(review?.trackNotification)review.trackNotification(notificationTask.then(()=>{},()=>console.error('Booking notification failed.')));
      const notification=review?.trackNotification?'queued':await notificationTask;
      return {success:true,appointment_id:appointmentId,service:service.name,date:values.date,time:values.start_time,staff_name:member.name,timezone:business.timezone,email_notification:notification};
    }catch(e:unknown){
      if(typeof e==='object'&&e!==null&&'code' in e&&(e as {code:string}).code==='23P01')continue;
      console.error('Booking insert error',e);
      return {success:false,error:'Booking failed. Please contact staff directly.'};
    }
  }
  return {success:false,error:'That time is no longer available. Choose another slot.'};
}
export async function cancelBooking(business:Business,id:string){
  const sql=db();
  const rows=await sql`UPDATE appointments a SET status='cancelled' WHERE a.id=${id} AND a.business_id=${business.id} AND a.status='confirmed'
    RETURNING a.id,a.customer_name,a.customer_email,a.starts_at,
      (SELECT name FROM services WHERE id=a.service_id) AS service_name,
      (SELECT name FROM staff_members WHERE id=a.staff_id) AS staff_name`;
  if(!rows.length)return {success:false,error:'Active appointment not found.'};
  const a=rows[0];const local=DateTime.fromJSDate(new Date(a.starts_at)).setZone(business.timezone);
  const notification=await notifyBooking(business,{id:String(a.id),service:String(a.service_name),customer_name:String(a.customer_name),customer_email:a.customer_email?String(a.customer_email):null,date:local.toISODate() as string,time:local.toFormat('HH:mm'),staff_name:String(a.staff_name||'')},'cancelled');
  try{await notifyOwners(business,'booking_cancelled',`Customer: ${a.customer_name}\nService: ${a.service_name}\nCancelled: ${local.toFormat('yyyy-MM-dd HH:mm')} (${business.timezone})`,{appointmentId:id});}catch(e){console.error('Owner cancellation email failed',e);}
  return {success:true,email_notification:notification};
}
export async function rescheduleBooking(business:Business,id:string,date:string,time:string,staffName?:string|null){
  const sql=db();
  const old=await sql`SELECT a.id,a.customer_name,a.customer_email,a.service_id,s.name AS service_name,s.duration_minutes,a.staff_id
    FROM appointments a JOIN services s ON s.id=a.service_id WHERE a.business_id=${business.id} AND a.id=${id} AND a.status='confirmed' LIMIT 1`;
  if(!old.length)return {success:false,error:'Confirmed appointment not found.'};
  const slot=getSlot(business,date,time,Number(old[0].duration_minutes));
  if(!slot)return {success:false,error:'New time is invalid or outside opening hours.'};
  const staff=await eligibleStaff(business,slot.start.weekday,staffName);
  for(const member of staff){
    if(!(await canStaffTake(business,member,slot.start,slot.end,id)))continue;
    try{
      const rows=await sql`UPDATE appointments SET staff_id=${member.id},starts_at=${slot.start.toUTC().toISO() as string},ends_at=${slot.end.toUTC().toISO() as string}
        WHERE business_id=${business.id} AND id=${id} AND status='confirmed' RETURNING id`;
      if(!rows.length)return {success:false,error:'Appointment was changed by someone else.'};
      await sql`DELETE FROM reminder_claims WHERE appointment_id=${id}`;
      const notification=await notifyBooking(business,{id,service:String(old[0].service_name),customer_name:String(old[0].customer_name),customer_email:old[0].customer_email?String(old[0].customer_email):null,date,time,staff_name:member.name},'rescheduled');
      try{await notifyOwners(business,'booking_rescheduled',`Customer: ${old[0].customer_name}\nService: ${old[0].service_name}\nStaff: ${member.name}\nNew time: ${date} ${time} (${business.timezone})`,{appointmentId:id});}catch(e){console.error('Owner reschedule email failed',e);}
      return {success:true,email_notification:notification};
    }catch(e:unknown){
      if(typeof e==='object'&&e!==null&&'code' in e&&(e as {code:string}).code==='23P01')continue;
      console.error('Reschedule error',e);return {success:false,error:'Could not reschedule.'};
    }
  }
  return {success:false,error:'No staff available for that new time.'};
}
