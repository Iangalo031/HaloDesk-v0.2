import type {ImportDraft} from './import-draft';

type WebsiteService = ImportDraft['services'][number];
type ServicePrice = {price: string | number | null; currency: string | null; price_note?: string};
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function bookingDuration(value: unknown) {
  const minutes = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isInteger(minutes) && minutes >= 15 && minutes <= 240 && minutes % 15 === 0 ? minutes : null;
}

export function suggestedBookingDuration(service: WebsiteService) {
  if (service.duration_mode === 'exact') return bookingDuration(service.duration_minutes);
  if (service.duration_mode !== 'range') return null;
  const range = /^(?:duration:\s*)?(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?|h)?\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?|h)\.?$/i.exec(service.duration_text.trim());
  if (!range) return null;
  const [, start, startUnit, end, endUnit] = range;
  const minutes = (amount: string, unit: string) => Number(amount) * (/^h/i.test(unit) ? 60 : 1);
  const low = minutes(start, startUnit || endUnit), high = minutes(end, endUnit);
  return low > 0 && high >= low ? bookingDuration(Math.ceil(high / 15) * 15) : null;
}

export function websiteServicePrice(service: WebsiteService): ServicePrice {
  if (service.price_mode === 'exact' && service.price !== null && service.currency) {
    return {price: service.price, currency: service.currency};
  }
  return {price: null, currency: null, price_note: service.price_text};
}

export function servicePriceLabel(service: ServicePrice) {
  return service.price !== null && service.currency
    ? `${service.currency} ${Number(service.price).toLocaleString('en-PH')}`
    : service.price_note || 'Price confirmed by the business';
}

export function websiteServiceReviewKey(service: WebsiteService) {
  return JSON.stringify([service.name, service.description, service.price, service.currency,
    service.price_mode, service.price_text, service.duration_mode, service.duration_minutes, service.duration_text]);
}

export function bookingHoursInput(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const {timezone, open_time, close_time, open_days} = value as Record<string, unknown>;
  if (typeof timezone !== 'string' || !timezone.trim() || timezone.length > 60 ||
    typeof open_time !== 'string' || !timePattern.test(open_time) ||
    typeof close_time !== 'string' || !timePattern.test(close_time) || close_time <= open_time ||
    !Array.isArray(open_days) || open_days.length < 1 || open_days.length > 7 ||
    new Set(open_days).size !== open_days.length || !open_days.every(day=>Number.isInteger(day) && day >= 1 && day <= 7)) return null;
  const zone = timezone.trim();
  try { new Intl.DateTimeFormat('en-US', {timeZone: zone}); } catch { return null; }
  return {timezone: zone, open_time, close_time, open_days: open_days as number[]};
}

export function serviceSettingsInput(body: Record<string, unknown>) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const duration = bookingDuration(body.duration_minutes);
  if (name.length < 2 || name.length > 90 || description.length > 350 || duration === null) return null;
  if (body.pricing === 'quote') {
    const priceNote = typeof body.price_note === 'string' ? body.price_note.trim() : '';
    return priceNote.length <= 140 ? {name, description, duration, price: null, currency: null, priceNote} : null;
  }
  const currency = typeof body.currency === 'string' ? body.currency.trim().toUpperCase() : '';
  const price = typeof body.price === 'number' || (typeof body.price === 'string' && body.price.trim()) ? Number(body.price) : NaN;
  if (!Intl.supportedValuesOf('currency').includes(currency) || !Number.isFinite(price) || price < 0 || price > 9999999) return null;
  return {name, description, duration, price, currency, priceNote: ''};
}
