import {NextResponse} from 'next/server';
import {bookingDuration, bookingHoursInput, websiteServicePrice, websiteServiceReviewKey} from '@/lib/booking-setup';
import {readPublishedBookingDrafts} from '@/lib/business-sync';
import {db} from '@/lib/db';
import {ownerBusiness, sameOrigin} from '@/lib/owner-auth';
import {boundedJson, RequestError} from '@/lib/request-security';

export const runtime = 'nodejs';

const outcomes = {
  workspace_changed: 'Your workspace changed. Reopen booking setup and try again.',
  service_exists: 'This service is already saved. Open it under Manage services.',
  hours_changed: 'Your business hours were saved in another window. Reopen booking setup to use them.',
  hours_required: 'Set the days, times, and time zone you can take appointments.',
  slot_too_long: 'The booking length does not fit within your hours. Choose a shorter slot or adjust your hours.',
  team_hours_required: 'No team member can take a slot of this length during these hours. Check Team schedules or change the booking length.',
} as const;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({error: 'Invalid request origin.'}, {status: 403});
  try {
    const body = await boundedJson(req);
    const access = await ownerBusiness(typeof body.slug === 'string' ? body.slug : '');
    if (!access) return NextResponse.json({error: 'Not authorized for this business.'}, {status: 403});
    const {business, owner} = access, revision = business.brain_revision ?? 0;
    if (body.revision !== revision) return NextResponse.json({error: outcomes.workspace_changed}, {status: 409});

    const hours = body.hours === undefined ? null : bookingHoursInput(body.hours);
    if (body.hours !== undefined && !hours) {
      return NextResponse.json({error: 'Choose at least one day, an opening and closing time, and a valid time zone.'}, {status: 400});
    }

    const booking = await readPublishedBookingDrafts(business.id);
    const requests:unknown[] = body.services === undefined ? [body] : Array.isArray(body.services) ? body.services : [];
    if (!requests.length || requests.length > 12) return NextResponse.json({error:'Choose up to 12 website services.'},{status:400});
    const items:{name:string;description:string;duration:number;price:string|number|null;currency:string|null;price_note:string;duration_note:string}[] = [];
    for (const value of requests) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return NextResponse.json({error:'Invalid website service.'},{status:400});
      const request=value as Record<string,unknown>;
      const duration=bookingDuration(request.duration_minutes);
      if (duration===null) return NextResponse.json({error:'Choose a booking length between 15 minutes and 4 hours.'},{status:400});
      const service=booking?.suggestions.find(candidate=>candidate.name===request.service_name);
      if (!service || websiteServiceReviewKey(service)!==request.review_key) {
        return NextResponse.json({error:'The website services changed. Reopen booking setup to review the latest details.'},{status:409});
      }
      if (items.some(item=>item.name===service.name)) return NextResponse.json({error:'Choose each service once.'},{status:400});
      const {price,currency,price_note}=websiteServicePrice(service);
      items.push({name:service.name,description:service.description,duration,price,currency,price_note:price_note??'',
        duration_note:service.duration_minutes===duration?'':service.duration_text});
    }
    const days = hours ? `{${hours.open_days.join(',')}}` : null;
    const [{result}] = await db()`SELECT halodesk_enable_website_bookings(
      ${business.id}::uuid,${owner.id}::uuid,${revision}::integer,${JSON.stringify(items)}::jsonb,
      ${days}::smallint[],${hours?.open_time ?? null}::time,${hours?.close_time ?? null}::time,${hours?.timezone ?? null}::text
    ) AS result`;
    if (result.outcome === 'enabled') return NextResponse.json({ok: true});
    const message=outcomes[result.outcome as keyof typeof outcomes] ?? 'Could not enable booking. Review your schedule and try again.';
    const failedService=items.length>1&&result.service_name ? `${result.service_name} · ` : '';
    return NextResponse.json({error:failedService+message}, {status:409});
  } catch (error) {
    if (error instanceof RequestError) return NextResponse.json({error: error.message}, {status: error.status});
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (code === '23505') return NextResponse.json({error: outcomes.service_exists}, {status: 409});
    if (code === '42883' || code === '42703') {
      return NextResponse.json({error: 'Booking setup needs the v0.9.35 database update. Contact your HaloDesk administrator.'}, {status: 503});
    }
    console.error('Website booking setup failed', {type: error instanceof Error ? error.name : 'unknown', code});
    return NextResponse.json({error: 'Could not enable booking. Try again in a moment.'}, {status: 503});
  }
}
