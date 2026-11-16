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

    const duration = bookingDuration(body.duration_minutes);
    if (duration === null) return NextResponse.json({error: 'Choose a booking length between 15 minutes and 4 hours.'}, {status: 400});
    const hours = body.hours === undefined ? null : bookingHoursInput(body.hours);
    if (body.hours !== undefined && !hours) {
      return NextResponse.json({error: 'Choose at least one day, an opening and closing time, and a valid time zone.'}, {status: 400});
    }

    const booking = await readPublishedBookingDrafts(business.id);
    const service = booking?.suggestions.find(candidate=>candidate.name === body.service_name);
    if (!service || websiteServiceReviewKey(service) !== body.review_key) {
      return NextResponse.json({error: 'The website services changed. Reopen booking setup to review the latest details.'}, {status: 409});
    }
    const {price, currency, price_note} = websiteServicePrice(service);
    const durationNote = service.duration_minutes === duration ? '' : service.duration_text;
    const days = hours ? `{${hours.open_days.join(',')}}` : null;
    const [result] = await db()`SELECT halodesk_enable_website_booking(
      ${business.id}::uuid,${owner.id}::uuid,${revision}::integer,${service.name}::text,${service.description}::text,
      ${duration}::integer,${price}::numeric,${currency}::text,${price_note || ''}::text,${durationNote}::text,
      ${days}::smallint[],${hours?.open_time ?? null}::time,${hours?.close_time ?? null}::time,${hours?.timezone ?? null}::text
    ) AS outcome`;
    if (result.outcome === 'enabled') return NextResponse.json({ok: true});
    return NextResponse.json({error: outcomes[result.outcome as keyof typeof outcomes] ?? 'Could not enable booking. Review your schedule and try again.'}, {status: 409});
  } catch (error) {
    if (error instanceof RequestError) return NextResponse.json({error: error.message}, {status: error.status});
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (code === '23505') return NextResponse.json({error: outcomes.service_exists}, {status: 409});
    if (code === '42883' || code === '42703') {
      return NextResponse.json({error: 'Booking setup needs the v0.9.34 database update. Contact your HaloDesk administrator.'}, {status: 503});
    }
    console.error('Website booking setup failed', {type: error instanceof Error ? error.name : 'unknown', code});
    return NextResponse.json({error: 'Could not enable booking. Try again in a moment.'}, {status: 503});
  }
}
