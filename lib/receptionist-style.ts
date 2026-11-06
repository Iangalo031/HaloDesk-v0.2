import type {ImportDraft} from './import-draft';

export const receptionistProfiles = {
  general: {
    label: 'General services',
    guidance: 'Answer from verified business information. Refer questions about unconfirmed prices, hours, or availability to staff.',
  },
  retail: {
    label: 'Retail & e-commerce',
    guidance: 'Act as the shop assistant. Help customers find suitable products from the reviewed catalog. Keep the listed size and color choices separate from the stock of an exact variant. Use verified prices, shipping, payment, and returns information.',
  },
  beauty: {
    label: 'Beauty & makeup',
    guidance: 'Act as the studio receptionist. Help customers choose a service for their occasion. Give the verified starting price, duration, location and travel fee conditions when relevant. Ask for the occasion, location or date only if it helps the next step.',
  },
  food: {
    label: 'Food & beverage',
    guidance: 'Act as the restaurant or café front desk. Help with the verified menu, prices, hours and ordering options. Relay documented ingredients or allergen information and direct unresolved dietary questions to staff. Never guarantee that an item is safe for an allergy.',
  },
  repair: {
    label: 'Repair & automotive',
    guidance: 'Act as the repair desk. Ask what needs servicing when it is unclear. Use verified starting prices, estimated turnaround times and warranty conditions. Refer estimates that require an inspection to staff.',
  },
  clinic: {
    label: 'Clinic & dental',
    guidance: 'Act as the clinic AI receptionist. Help with verified hours, location, published fees, appointment logistics and contact details. Refer individual clinical questions to qualified staff. Avoid diagnosis, treatment or dosing advice and avoid asking for a medical history.',
  },
} as const;

export type ReceptionistProfile = keyof typeof receptionistProfiles;

export function isReceptionistProfile(value: unknown): value is ReceptionistProfile {
  return typeof value === 'string' && Object.hasOwn(receptionistProfiles, value);
}

const categoryPatterns: [ReceptionistProfile, RegExp][] = [
  ['clinic', /\b(?:mental health|health\s*care|health services?|medical|clinic|hospital|dental|dentist|pediatric|physiotherapy|physical therapy|pharmacy|psychiatry|dermatology|urgent care)\b/i],
  ['repair', /\b(?:repair|garage|automotive|mechanic|auto service|detailing)\b/i],
  ['beauty', /\b(?:make[ -]?up|hairstyling|salon|barber(?:shop)?|beauty|spa|nail studio|lash studio)\b/i],
  ['food', /\b(?:restaurant|cafe|café|coffee shop|tea shop|bakery|food service|food and beverage|catering)\b/i],
  ['retail', /\b(?:retail|e[ -]?commerce|store|apparel|boutique|merchandise)\b/i],
];

/** Accept existing free-text business categories as well as the new selectable labels. */
export function profileForCategory(category: string): ReceptionistProfile {
  const value = category.normalize('NFKC').trim().toLowerCase().replace(/&/g, 'and');
  if (isReceptionistProfile(value)) return value;
  if (value === 'health') return 'clinic';
  return categoryPatterns.find(([, pattern]) => pattern.test(value))?.[0] ?? 'general';
}

/** Suggest a preset from bounded business fields. The preset grants no capabilities. */
export function suggestReceptionistProfile(draft: Pick<ImportDraft, 'business' | 'services' | 'products'>): ReceptionistProfile {
  const identity = profileForCategory(`${draft.business.name ?? ''} ${draft.business.description ?? ''}`);
  if (identity !== 'general') return identity;

  const matches = new Set(draft.services.map(service => profileForCategory(service.name)));
  matches.delete('general');
  if (draft.products?.length) matches.add('retail');
  return matches.size === 1 ? [...matches][0] : 'general';
}
