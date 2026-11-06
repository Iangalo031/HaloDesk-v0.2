import {catalogKey, websiteSource, type WebsiteLink} from './preview-catalog';
import {businessPhoneKey, contactFactPriority, mobilePhone, websiteFactLabels, websiteLinkPriority, type WebsiteBusinessFact} from './website-business';

export const websiteQuestionTopics = ['owner', 'manager', 'founder', 'contact', 'team', 'on_location', 'history'] as const;
type WebsiteTopic = typeof websiteQuestionTopics[number];

const phoneInquiry = /\b(?:(?:phone|telephone|mobile) number|your (?:number|phone|telephone)|business phone|call you|call the business|can i call|makatawag|matatawagan|tawagan|telepono)\b|^(?:phone|telephone|number)(?: po)?$/;
const emailInquiry = /\b(?:email address|your email|email (?:nyo|niyo|ninyo)|email you|e mail)\b/;
const businessDuration = /\b(?:how long|how old|(?:how many|ilang) years?|(?:gano|gaano) (?:na )?katagal)\b.{0,65}\b(?:business|company|studio|salon|negosyo|been around|operating)\b/;
const foundingDate = /\b(?:when (?:did|was)|kelan|kailan|since when)\b.{0,65}\b(?:started|start|opened|founded|established|nagsimula|nagbukas)\b/;

function requestedTopics(message: string, classified: unknown) {
  const topics = new Set<WebsiteTopic>();
  if (Array.isArray(classified)) for (const topic of websiteQuestionTopics) if (classified.includes(topic)) topics.add(topic);
  const text = catalogKey(message);
  const asksWho = /\b(?:who|sino|sinong|whose|name|pangalan)\b/.test(text);
  if ((asksWho || /^owner\b/.test(text)) && /\b(?:owner|owns|may ?ari)\b/.test(text)) topics.add('owner');
  if ((asksWho || /^manager\b/.test(text)) && /\bmanager\b/.test(text)) topics.add('manager');
  if ((asksWho || /^founder\b/.test(text)) && /\b(?:founder|founded|nagtatag)\b/.test(text)) topics.add('founder');
  const contactInquiry = /\b(?:contact (?:details|info|information|you|the business)|makocontact|mako contact|makontak|kokontakin|ma reach|reach you|makipag ugnayan)\b/.test(text);
  if (contactInquiry || phoneInquiry.test(text) || emailInquiry.test(text) || /^(?:contact|email|phone|telephone|number)(?: po)?$/.test(text)) topics.add('contact');
  if (/\b(?:how many|ilang?)\b.{0,75}\b(?:artists?|makeupartists?|stylists?|staff|team|providers?|employees?|technicians?)\b/.test(text)) topics.add('team');
  if (/\b(?:home services?|home visits?|house calls?|on location|on site|travel fees?|mobile (?:makeup|services?)|do you travel|do you come to|sa bahay|pumupunta sa)\b/.test(text)) topics.add('on_location');
  if (!/\b(?:hours?|today|ngayon)\b/.test(text) && (businessDuration.test(text) || foundingDate.test(text))) topics.add('history');
  return topics;
}

function professionalIntroduction(fact: WebsiteBusinessFact, filipino: boolean) {
  const isMakeup = /\bmakeup artist\b/i.test(fact.quote);
  const isHair = /\bhair (?:artist|stylist)\b/i.test(fact.quote);
  if (isMakeup && isHair) {
    return filipino ? `Ipinapakilala sa website si ${fact.value} bilang makeup at hair artist.` : `The website introduces ${fact.value} as a makeup and hair artist.`;
  }
  if (isMakeup) {
    return filipino ? `Ipinapakilala sa website si ${fact.value} bilang makeup artist.` : `The website introduces ${fact.value} as a makeup artist.`;
  }
  return filipino ? `Si ${fact.value} ang professional na ipinapakilala sa website.` : `The website features ${fact.value}'s professional profile.`;
}

function contactDetails(message: string, facts: WebsiteBusinessFact[], filipino: boolean, brief: boolean) {
  const text = catalogKey(message);
  const wantsPhone = phoneInquiry.test(text);
  const wantsEmail = emailInquiry.test(text) || /^email(?: po)?$/.test(text);
  const phones = facts.filter(fact => fact.kind === 'phone').sort((a, b) => contactFactPriority(b) - contactFactPriority(a));
  const emails = facts.filter(fact => fact.kind === 'email').sort((a, b) => contactFactPriority(b) - contactFactPriority(a));
  const seen = new Set<string>();
  const uniquePhones = phones.filter(phone => {
    const key = businessPhoneKey(phone.value);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const [phone, alternate] = uniquePhones;
  const [email, otherEmail] = emails;
  const lines: string[] = [];
  const used: WebsiteBusinessFact[] = [];

  if (wantsPhone && !phone) lines.push(filipino ? 'Wala pong nakalistang numero para matawagan sila.' : 'The reviewed site does not list a phone number.');
  if (wantsEmail && !email) lines.push(filipino ? 'Wala pong nakalistang email address.' : 'The reviewed site does not list an email address.');
  if (phone && (!wantsEmail || wantsPhone || !email)) {
    const isMobile = mobilePhone(phone);
    lines.push(filipino
      ? `Puwede po kayong tumawag sa ${phone.value}${isMobile ? ', ang nakalistang mobile number' : ''}.`
      : `You can call ${phone.value}${isMobile ? ', the listed mobile number' : ''}.`);
    used.push(phone);
    if (alternate && !brief) {
      lines.push(filipino ? `Nakalista rin ang ${alternate.value}.` : `The website also lists ${alternate.value}.`);
      used.push(alternate);
    }
  }
  if (email) {
    lines.push(filipino ? `Puwede${used.length ? ' rin' : ''} po kayong mag-email sa ${email.value}.` : `You can${used.length ? ' also' : ''} email ${email.value}.`);
    used.push(email);
    if (otherEmail && wantsEmail && !brief) {
      lines.push(filipino ? `Nakalista rin ang ${otherEmail.value}.` : `The website also lists ${otherEmail.value}.`);
      used.push(otherEmail);
    }
  }
  return {lines, used};
}

export function websiteBusinessReply(
  message: string,
  classified: unknown,
  facts: WebsiteBusinessFact[],
  sources: string[],
  filipino: boolean,
  offerContact = false,
) {
  const topics = requestedTopics(message, classified);
  if (!topics.size && !offerContact) return null;
  const site = websiteSource(sources[0]);
  if (!site) return null;
  const reviewed = facts.filter(fact => websiteSource(fact.url)?.origin === site.origin);
  const links: WebsiteLink[] = [];
  const addLink = (label: string, raw: string | undefined) => {
    const url = websiteSource(raw);
    if (url?.origin === site.origin && !links.some(link => link.url === url.href) && links.length < 4) links.push({label, url: url.href});
  };
  const isContactPage = (url: string) => {
    const source = websiteSource(url);
    return source?.origin === site.origin && websiteLinkPriority('', source.pathname).score === 13;
  };
  const contactPage = sources.find(isContactPage);
  const lines: string[] = [];
  const missingRoles: string[] = [];
  const publicContact = reviewed.find(fact => fact.kind === 'contact_name');
  const professional = reviewed.find(fact => fact.kind === 'professional');
  const roleNames = {owner: 'may-ari', manager: 'manager', founder: 'nagtatag'};
  const wantsTeam = topics.has('team');
  const team = reviewed.find(fact => fact.kind === 'team');

  for (const role of ['owner', 'manager', 'founder'] as const) {
    if (!topics.has(role)) continue;
    const named = reviewed.filter(fact => fact.kind === role);
    const label = filipino ? roleNames[role] : role;
    if (!named.length) {
      missingRoles.push(label);
      continue;
    }
    if (named.length === 1) {
      lines.push(filipino ? `Nakalista si ${named[0].value} bilang ${label}.` : `The website lists ${named[0].value} as ${label}.`);
    } else {
      const names = named.slice(0, 3).map(fact => fact.value).join(', ');
      lines.push(filipino ? `Iba-ibang pangalan ang nakalista para sa ${label} (${names}). Pakikumpirma po sa negosyo.` : `The website lists different names for ${label} (${names}). Please confirm with the business.`);
    }
    for (const fact of named) addLink(websiteFactLabels[role], fact.url);
  }

  if (professional && (missingRoles.length || (wantsTeam && !team))) {
    lines.push(professionalIntroduction(professional, filipino));
    addLink(websiteFactLabels.professional, professional.url);
  } else if (missingRoles.length && publicContact) {
    lines.push(filipino ? `Si ${publicContact.value} ang nakalistang contact ng negosyo.` : `${publicContact.value} is the listed business contact.`);
    addLink('Contact page', publicContact.url);
  }
  if (missingRoles.length) {
    const roles = missingRoles.join(filipino ? ' o ' : ' or ');
    lines.push(filipino ? `Wala pong nakasaad kung sino ang ${roles}.` : `The reviewed site does not say who the ${roles} is.`);
  }

  if (wantsTeam) {
    const role = /\bmakeup ?artists?\b/i.test(message) ? 'makeup artists' : 'team';
    lines.push(team ? (filipino ? `Ayon po sa website, “${team.quote}”` : `The website says, “${team.quote}”`)
      : filipino ? `Wala pong nakalistang kabuuang bilang ng ${role}.` : `The reviewed website does not give a ${role === 'team' ? 'team size' : 'makeup artist headcount'}.`);
    if (team) addLink('Team details', team.url);
  }

  if (topics.has('history')) {
    const history = reviewed.find(fact => fact.kind === 'business_history');
    const experience = reviewed.find(fact => fact.kind === 'professional_history');
    if (history) {
      lines.push(filipino ? `Ito po ang nakasaad tungkol sa tagal ng negosyo. “${history.quote}”` : `The site gives this business history. “${history.quote}”`);
      addLink('Business history', history.url);
    } else if (experience) {
      lines.push(filipino
        ? `Sa bio, ito ang nabanggit tungkol sa experience. “${experience.quote}” Walang nakasaad na founding date ng business.`
        : `The bio mentions this professional experience. “${experience.quote}” It does not give the business's founding date.`);
      addLink('Bio', experience.url);
    } else {
      // Let the general evidence answer handle a timeline that has no extracted fact.
      topics.delete('history');
    }
  }

  if (topics.has('on_location')) {
    const travel = reviewed.find(fact => fact.kind === 'on_location' && /\btravel fee\b/i.test(fact.quote)) ?? reviewed.find(fact => fact.kind === 'on_location');
    if (travel) {
      lines.push(filipino ? `May note po ang website tungkol sa travel o on-location service. “${travel.quote}”` : `The website has a note on travel or on-location service. “${travel.quote}”`);
      addLink('Service details', travel.url);
    } else {
      lines.push(filipino ? 'Wala pong malinaw na home-service policy sa na-review na website.' : 'The reviewed website does not give a home-visit policy.');
    }
    lines.push(filipino ? 'Ibigay po ang location at date sa negosyo para ma-check kung puwedeng mag-home service.' : 'Share your location and date with the business to check whether a home visit is possible.');
    addLink('Contact page', contactPage);
  }

  if (topics.has('contact') || offerContact) {
    const contact = contactDetails(message, reviewed, filipino, offerContact && !topics.has('contact'));
    lines.push(...contact.lines);
    for (const fact of contact.used) {
      addLink(isContactPage(fact.url) ? 'Contact page' : websiteFactLabels[fact.kind], fact.url);
    }
    if (!contact.used.length) {
      if (!contact.lines.length && topics.has('contact')) {
        lines.push(filipino ? 'Wala pong nakalistang phone number o email sa mga pahinang na-review.' : 'The reviewed pages do not list a phone number or email.');
      }
      addLink('Contact page', contactPage);
    }
  }

  if (!lines.length && !links.length) return null;
  return {
    reply: lines.join(' '),
    links,
    covers: (part: string) => [...requestedTopics(part, [])].some(topic => topics.has(topic)),
  };
}
