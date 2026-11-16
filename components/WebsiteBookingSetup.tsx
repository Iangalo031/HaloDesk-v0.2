'use client';

import {useId, useState, type FormEvent} from 'react';
import type {BookingCalendarStatus} from '@/lib/booking';
import {servicePriceLabel, suggestedBookingDuration, websiteServicePrice, websiteServiceReviewKey} from '@/lib/booking-setup';
import type {ImportDraft} from '@/lib/import-draft';
import type {BusinessSettingsInitial} from './BusinessSettings';
import styles from './workspace-settings.module.css';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const durations = Array.from({length: 16}, (_, index) => (index + 1) * 15);
function zoneLabel(value: string) {
  const parts = value.replaceAll('_', ' ').split('/');
  const city = parts.pop() ?? value;
  return parts.length ? `${city} (${parts.join(' / ')})` : city;
}
const timeZones = ['UTC', ...Intl.supportedValuesOf('timeZone')].sort((a, b) => zoneLabel(a).localeCompare(zoneLabel(b), 'en'));

export default function WebsiteBookingSetup({initial, calendar, services, preferredService, onEnabled, refreshing}: {
  initial: BusinessSettingsInitial;
  calendar: BookingCalendarStatus;
  services: ImportDraft['services'];
  preferredService?: string;
  onEnabled: (names: string[]) => void;
  refreshing: boolean;
}) {
  const [serviceName, setServiceName] = useState(preferredService);
  const [enableTogether,setEnableTogether] = useState(!preferredService);
  const [durationChoice, setDurationChoice] = useState<{name: string; minutes: string}>();
  const [hours, setHours] = useState({open_time: initial.open_time, close_time: initial.close_time, open_days: initial.open_days, timezone: ''});
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  const slotHelpId = useId();
  const service = services.find(item => item.name === serviceName) ?? services[0];
  if (!service) return null;

  const suggested = suggestedBookingDuration(service);
  const duration = durationChoice?.name === service.name ? durationChoice.minutes : String(suggested ?? '');
  const pricing = websiteServicePrice(service);
  const solo = calendar.staff_names.length <= 1 && !calendar.staff_scheduled;
  const blockedByTeam = !calendar.staff && !solo && (calendar.hours || !calendar.staff_scheduled);
  const confirmHours = !calendar.hours && !blockedByTeam;
  const ready=services.flatMap(item=>{
    const minutes=suggestedBookingDuration(item);
    return minutes ? [{item,minutes}] : [];
  });
  const batch=ready.length>1&&enableTogether;

  async function enableBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || refreshing || blockedByTeam) return;
    setSaving(true);
    setError('');
    try {
      const selected=batch?ready:[{item:service,minutes:Number(duration)}];
      const values=selected.map(({item,minutes})=>({service_name:item.name,review_key:websiteServiceReviewKey(item),duration_minutes:minutes}));
      const response = await fetch('/api/owner/booking-setup', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({slug: initial.slug, revision: initial.revision ?? 0,
          ...(batch?{services:values}:values[0]),
          ...(confirmHours ? {hours} : {})}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not enable booking.');
      onEnabled(selected.map(({item})=>item.name));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not enable booking.');
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={enableBooking}>
    <fieldset className={styles.bookingFields} disabled={saving || refreshing}>
      {ready.length>1&&<label className={styles.check}><input type="checkbox" checked={enableTogether}
        onChange={event=>{setEnableTogether(event.target.checked);setError('');}}/> Review {ready.length} services together</label>}
      {batch ? <div className={styles.bookingIntro}>
        <h3>Ready for booking setup</h3>
        <ul className={styles.batchServices}>{ready.map(({item,minutes})=><li key={item.name}>
          <strong>{item.name}</strong><span>{minutes} min reserved · {servicePriceLabel(websiteServicePrice(item))}</span>
        </li>)}</ul>
        {ready.length<services.length&&<p className={styles.bookingHelp}>{services.length-ready.length} other {services.length-ready.length===1?'service needs':'services need'} a booking length. You can review those individually.</p>}
      </div> : <>
      <div className={styles.bookingIntro}>
        <span className={styles.sourceTag}>From your website</span>
        {services.length > 1 ? <label>Service to book
          <select value={service.name} onChange={event => {setServiceName(event.target.value); setError('');}}>
            {services.map(item => <option key={item.name}>{item.name}</option>)}
          </select>
        </label> : <h3>{service.name}</h3>}
        <dl className={styles.sourceDetails}>
          <div><dt>Listed price</dt><dd>{pricing.price === null && !pricing.price_note ? 'Ask the business' : servicePriceLabel(pricing)}</dd></div>
          <div><dt>Listed duration</dt><dd>{service.duration_text || (service.duration_minutes ? `${service.duration_minutes} minutes` : 'Ask the business')}</dd></div>
        </dl>
        {pricing.price === null && <p className={styles.bookingHelp}>Customers can reserve a time. You confirm the final price with them.</p>}
      </div>

      <div className={styles.slotChoice}>
        <label>Time to reserve
          <select aria-describedby={slotHelpId} value={duration} required onChange={event => setDurationChoice({name: service.name, minutes: event.target.value})}>
            <option value="" disabled>Choose the length of a booking</option>
            {durations.map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </select>
        </label>
        <p className={styles.bookingHelp} id={slotHelpId}>{suggested
          ? `${suggested} minutes suggested from your website. Change it if you need more or less time.`
          : 'How much time should your calendar hold for one customer?'}</p>
      </div>
      </>}

      {confirmHours && <div className={styles.bookingAvailability}>
        <h3>When can you take appointments?</h3>
        <p className={styles.bookingHelp}>Check your days and times, then choose the time zone for your appointments.</p>
        <div className={styles.bookingDays} role="group" aria-label="Booking days">
          {weekdays.map((day, index) => {
            const number = index + 1, selected = hours.open_days.includes(number);
            return <button type="button" key={day} aria-pressed={selected} onClick={() => setHours(current => ({...current,
              open_days: selected ? current.open_days.filter(value => value !== number) : [...current.open_days, number].sort(),
            }))}>{day}</button>;
          })}
        </div>
        <div className={styles.bookingTimes}>
          <label>Starts at<input type="time" value={hours.open_time} required onChange={event => setHours({...hours, open_time: event.target.value})}/></label>
          <label>Ends at<input type="time" value={hours.close_time} required onChange={event => setHours({...hours, close_time: event.target.value})}/></label>
        </div>
        <label>Time zone
          <select required value={hours.timezone} onChange={event => setHours({...hours, timezone: event.target.value})}>
            <option value="" disabled>Choose your time zone</option>
            <option value={initial.timezone}>{zoneLabel(initial.timezone)} (saved setting)</option>
            {timeZones.filter(zone => zone !== initial.timezone).map(zone => <option key={zone} value={zone}>{zoneLabel(zone)}</option>)}
          </select>
        </label>
      </div>}
      {calendar.hours && !blockedByTeam && <p className={styles.calendarReady}>
        {calendar.staff ? 'Uses your current booking calendar' : 'Sets up one calendar using your saved hours'} · {zoneLabel(initial.timezone)}
      </p>}

      {blockedByTeam ? <p className={styles.bookingHelp}>Set an overlapping schedule in <a href={`/owner/${initial.slug}/staff`}>Team schedules</a> to offer bookings.</p>
        : <div className={styles.bookingSubmit}>
          {error && <p role="alert" className={styles.formError}>{error}</p>}
          {(error || confirmHours) && !solo && <a href={`/owner/${initial.slug}/staff`}>Team schedules</a>}
          {error && calendar.hours && <a href={`/owner/${initial.slug}/settings#hours`}>Business hours</a>}
          {confirmHours && !hours.open_days.length && <p className={styles.bookingHelp}>Choose at least one booking day.</p>}
          <button type="submit" className="btn" disabled={confirmHours && !hours.open_days.length}>{saving || refreshing ? 'Saving…' : batch?`Enable ${ready.length} services`:'Enable booking'}</button>
        </div>}
    </fieldset>
  </form>;
}
