export type WebsiteBusinessPage = {url: string; title: string; text: string; knowledgeText?: string};

export const websiteClaimKinds = ['contact_name', 'professional', 'owner', 'founder', 'manager', 'team', 'on_location'] as const;
type WebsiteClaimKind = typeof websiteClaimKinds[number];
export type WebsiteBusinessFact = {
  kind: WebsiteClaimKind | 'email' | 'phone';
  value: string;
  quote: string;
  url: string;
};

export const websiteFactLabels: Record<WebsiteBusinessFact['kind'], string> = {
  contact_name: 'Public contact', professional: 'Professional profile', owner: 'Owner', founder: 'Founder', manager: 'Manager',
  team: 'Team size', on_location: 'Travel or on-location service', email: 'Business email', phone: 'Business phone',
};

const clean = (value: unknown) => typeof value === 'string' ? value.replace(/[\u200B\uFEFF]/g, '').replace(/\s+/g, ' ').trim() : '';
const contactPattern = /\b(?:contact(?: us)?|get in touch|reach us|makipag ugnayan)\b/i;
const bioPattern = /\b(?:about(?: us)?|bio(?:graphy)?|our story|our team|team|who we are|meet (?:us|the team)|founder)\b/i;
const reviewPattern = /\b(?:reviews?|testimonials?|blog|news|portfolio)\b/i;
const servicePattern = /\b(?:services?|menu|pricing|prices|rates?|mobile services?)\b/i;

export function websiteLinkPriority(label: string, path: string) {
  const labelText = clean(label);
  if (reviewPattern.test(labelText)) return {score: 0, profile: false};
  const pathText = path.replace(/[^a-z0-9]+/gi, ' ');
  const contact = contactPattern.test(labelText) || contactPattern.test(pathText);
  const bio = bioPattern.test(labelText) || bioPattern.test(pathText);
  if (contact || bio) return {score: contact ? 13 : 12, profile: true};
  const combined = `${labelText} ${pathText}`;
  if (servicePattern.test(combined)) return {score: 10, profile: false};
  if (/\b(?:shop|store|collections?|catalog)\b/i.test(combined)) return {score: 8, profile: false};
  return {score: /\b(?:hours?|faqs?|locations?|policies)\b/i.test(combined) ? 6 : 0, profile: false};
}

function pagePurpose(page: WebsiteBusinessPage) {
  const url = new URL(page.url);
  const title = page.title.split('|')[0];
  const path = url.pathname.replace(/[^a-z0-9]+/gi, ' ');
  const purpose = `${title} ${path}`;
  return {contact: contactPattern.test(purpose), bio: bioPattern.test(purpose), home: url.pathname === '/', review: reviewPattern.test(purpose)};
}

const namePattern = /^[\p{L}][\p{L}\p{M} .’'-]{1,99}$/u;
const emailPattern = /\b[A-Z0-9][A-Z0-9._%+-]{0,63}@[A-Z0-9.-]+\.[A-Z]{2,24}\b/gi;
const formattedPhone = /(?:\+1[-. ]?)?(?:\(\d{3}\)|\b\d{3})[-. ]\d{3}[-. ]\d{4}\b/g;
const labeledPhone = /\b(?:telephone|tel|phone|mobile|call(?: us)?|m)\s*[:.]?\s*(\+?[\d(][\d(). -]{5,23}\d)/gi;
const travelNote = /\btravel fee\s*\([^()]{3,175}\)/i;
const travelTopic = /\b(?:travel fee|on[ -](?:site|location)|home (?:service|visits?)|house calls?|mobile (?:service|makeup)|travel to|come to (?:you|your)|service area)\b/i;

function exactRole(kind: 'owner' | 'founder' | 'manager', name: string, quote: string, surrounding: string) {
  if (/\b(?:not|former|previous|retired|ex[- ]|alleged|unconfirmed|no longer|may be|might be)\b/i.test(surrounding)) return false;
  const escaped = name.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
  const verbs = {owner: 'owned by', founder: 'founded by', manager: 'managed by'};
  const role = `(?:co[- ]?|business |current )?${kind}`;
  const business = '(?:business|company|studio|practice|store|shop|salon|agency|restaurant)';
  return new RegExp(`(?:${escaped}\\s*(?:[,–—:-]|\\bis\\b)\\s*(?:(?:the|our|a)\\s+)?${role}\\b|\\b${role}\\s*[:–—-]\\s*${escaped}(?![\\p{L}\\p{M}])|\\b${business}\\s+(?:(?:is|was)\\s+)?${verbs[kind]}\\s+${escaped}(?![\\p{L}\\p{M}]))`, 'iu').test(quote);
}

export function readWebsiteBusinessFacts(pages: WebsiteBusinessPage[], claims: unknown) {
  const facts = new Map<string, WebsiteBusinessFact>();
  const add = (kind: WebsiteBusinessFact['kind'], value: string, quote: string, url: string) => {
    const digits = value.replace(/\D/g, '');
    const key = kind === 'phone' ? (digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits) : value.toLowerCase();
    const identity = `${kind}:${key}`;
    if (!facts.has(identity)) facts.set(identity, {kind, value, quote, url});
  };
  const normalized = pages.map(page => ({...page, text: clean(page.text), purpose: pagePurpose(page)}));
  for (const {url, text, purpose} of normalized) {
    if (purpose.review) continue;
    if (purpose.contact || purpose.bio || purpose.home) {
      const emails = [...text.matchAll(emailPattern)].slice(0, 4);
      for (const [email] of emails) add('email', email, email, url);
      const phones = [...text.matchAll(labeledPhone)].map(match => match[1]);
      if (purpose.contact || emails.length) phones.push(...[...text.matchAll(formattedPhone)].map(match => match[0]));
      for (const phone of phones.slice(0, 6)) {
        const count = phone.replace(/\D/g, '').length;
        if (count >= 7 && count <= 15) add('phone', phone, phone, url);
      }
    }
    const travel = text.match(travelNote)?.[0];
    if (travel) add('on_location', travel, travel, url);
  }

  if (Array.isArray(claims)) for (const claim of claims.slice(0, 20)) {
    if (!claim || typeof claim !== 'object') continue;
    const kind = websiteClaimKinds.find(option => option === claim.kind);
    const page = normalized.find(item => item.url === claim.source_url);
    const value = clean(claim.value), quote = clean(claim.quote);
    if (!kind || !page || page.purpose.review || quote.length < 5 || quote.length > 320) continue;
    const index = page.text.indexOf(quote);
    if (index < 0) continue;
    if (kind === 'on_location' || kind === 'team') {
      const explicit = kind === 'on_location' ? travelTopic.test(quote)
        : /\b(?:(?:team|staff) of|we have|there are|team size:)\s+(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(quote);
      if (explicit) add(kind, quote, quote, page.url);
      continue;
    }
    if (!namePattern.test(value) || !quote.includes(value)) continue;
    if (kind === 'contact_name') {
      if (page.purpose.contact) add(kind, value, quote, page.url);
    } else if (kind === 'professional') {
      if ((page.purpose.home || page.purpose.bio || page.purpose.contact) && /\b(?:artist|stylist|practitioner|photographer|consultant|trainer|dentist|therapist|chef|florist|technician)\b/i.test(quote)) add(kind, value, quote, page.url);
    } else {
      const before = page.text.slice(Math.max(0, index - 60), index).split(/[.!?]\s+/).at(-1) ?? '';
      const after = /[.!?]$/.test(quote) ? '' : page.text.slice(index + quote.length, index + quote.length + 28).split(/[.!?]\s+/)[0];
      const surrounding = before + quote + after;
      if ((page.purpose.home || page.purpose.bio || page.purpose.contact) && exactRole(kind, value, quote, surrounding)) add(kind, value, quote, page.url);
    }
  }
  return [...facts.values()].slice(0, 24);
}
