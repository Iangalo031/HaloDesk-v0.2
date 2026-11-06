import {catalogKey, websiteSource, type WebsiteLink} from './preview-catalog';
import {websiteFactLabels, websiteLinkPriority, type WebsiteBusinessFact} from './website-business';

export const websiteQuestionTopics = ['owner', 'manager', 'founder', 'contact', 'team', 'on_location'] as const;
type WebsiteTopic = typeof websiteQuestionTopics[number];

function requestedTopics(message: string, classified: unknown) {
  const topics = new Set<WebsiteTopic>();
  if (Array.isArray(classified)) for (const topic of websiteQuestionTopics) if (classified.includes(topic)) topics.add(topic);
  const text = catalogKey(message);
  const asksWho = /\b(?:who|sino|sinong|whose|name|pangalan)\b/.test(text);
  if ((asksWho || /^owner\b/.test(text)) && /\b(?:owner|owns|may ?ari)\b/.test(text)) topics.add('owner');
  if ((asksWho || /^manager\b/.test(text)) && /\bmanager\b/.test(text)) topics.add('manager');
  if ((asksWho || /^founder\b/.test(text)) && /\b(?:founder|founded|nagtatag)\b/.test(text)) topics.add('founder');
  const contactInquiry = /\b(?:contact (?:details|info|information|you|the business)|email address|your email|email (?:nyo|ninyo)|phone number|mobile number|makocontact|mako contact|makontak|kokontakin|ma reach|reach you|makipag ugnayan|tawagan)\b/.test(text);
  if (contactInquiry || /^(?:contact|email|phone|telephone|number)(?: po)?$/.test(text)) topics.add('contact');
  if (/\b(?:how many|ilan)\b.{0,75}\b(?:artists?|makeupartists?|stylists?|staff|team|providers?|employees?|technicians?)\b/.test(text)) topics.add('team');
  if (/\b(?:home services?|home visits?|house calls?|on location|on site|travel fees?|mobile (?:makeup|services?)|do you travel|do you come to|sa bahay|pumupunta sa)\b/.test(text)) topics.add('on_location');
  return topics;
}

export function websiteBusinessReply(message: string, classified: unknown, facts: WebsiteBusinessFact[], sources: string[], filipino: boolean) {
  const topics = requestedTopics(message, classified);
  if (!topics.size) return null;
  const site = websiteSource(sources[0]);
  const links: WebsiteLink[] = [];
  const addLink = (label: string, raw: string | undefined) => {
    const url = websiteSource(raw);
    if (site && url?.origin === site.origin && !links.some(link => link.url === url.href) && links.length < 4) links.push({label, url: url.href});
  };
  const contactPage = sources.find(source => {
    const url = websiteSource(source);
    return url && websiteLinkPriority('', url.pathname).score === 13;
  });
  const contactLink = (fallback?: string) => addLink(contactPage || fallback ? 'Contact page' : filipino ? 'Bisitahin ang website' : 'Visit the website', contactPage ?? fallback ?? sources[0]);
  const lines: string[] = [];
  const missingRoles: string[] = [];
  const publicContact = facts.find(fact => fact.kind === 'contact_name');
  const professional = facts.find(fact => fact.kind === 'professional');

  for (const role of ['owner', 'manager', 'founder'] as const) {
    if (!topics.has(role)) continue;
    const named = facts.filter(fact => fact.kind === role);
    if (!named.length) { missingRoles.push(role); continue; }
    for (const fact of named) addLink(websiteFactLabels[role], fact.url);
    if (named.length === 1) {
      lines.push(filipino ? `Nakalista si ${named[0].value} bilang ${role}.` : `The website lists ${named[0].value} as ${role}.`);
    } else {
      lines.push(filipino ? `May iba't ibang pangalan na nakalista para sa ${role}. Pakikumpirma po sa negosyo.` : `The website lists more than one name for ${role}. Please confirm with the business.`);
    }
  }
  if (missingRoles.length) {
    const named = publicContact ?? professional;
    if (named) {
      const descriptor = publicContact ? 'public contact' : 'professional profile';
      lines.push(filipino
        ? `Nakalista si ${named.value} sa website bilang ${publicContact ? 'public contact' : 'featured professional'}.`
        : `The website identifies ${named.value} in its ${descriptor}.`);
      addLink(publicContact ? 'Contact page' : websiteFactLabels[named.kind], named.url);
    }
    const roles = missingRoles.join(filipino ? ' o ' : ' or ');
    lines.push(filipino ? `Wala pong malinaw na kumpirmasyon sa website kung sino ang ${roles}.` : `The reviewed website does not confirm who the ${roles} is.`);
    if (!named) contactLink();
  }

  if (topics.has('contact')) {
    const emails = facts.filter(fact => fact.kind === 'email');
    const phones = facts.filter(fact => fact.kind === 'phone');
    if (emails.length === 1) lines.push(filipino ? `Puwede po kayong mag-email sa ${emails[0].value}.` : `You can email ${emails[0].value}.`);
    if (phones.length === 1) lines.push(filipino ? `Nakalistang business phone ang ${phones[0].value}.` : `The listed business phone is ${phones[0].value}.`);
    if (phones.length > 1) lines.push(filipino ? 'Magkakaiba ang phone numbers na nakalista sa website. Pakikumpirma po sa Contact page.' : 'The website lists different phone numbers. Check the Contact page to confirm which to use.');
    if (emails.length > 1) lines.push(filipino ? 'May ilang email na nakalista. Tingnan po ang Contact page para sa tamang contact.' : 'Several emails are listed. Check the Contact page for the right one.');
    if (!emails.length && !phones.length) lines.push(filipino ? 'Puwede po kayong dumaan sa website para makipag-ugnayan.' : 'You can reach the business through its website.');
    contactLink(emails[0]?.url ?? phones[0]?.url ?? publicContact?.url);
  }

  if (topics.has('team')) {
    const team = facts.find(fact => fact.kind === 'team');
    const role = /\bmakeup ?artists?\b/i.test(message) ? 'makeup artists' : 'team';
    lines.push(team ? (filipino ? `Ayon po sa website, “${team.quote}”` : `The website says, “${team.quote}”`)
      : filipino ? `Wala pong nakalistang bilang ng ${role} sa na-review na website.` : `The reviewed website does not give a ${role === 'team' ? 'team size' : 'makeup artist headcount'}.`);
    if (team) addLink('Team details', team.url);
  }
  if (topics.has('on_location')) {
    const travel = facts.find(fact => fact.kind === 'on_location' && /\btravel fee\b/i.test(fact.quote)) ?? facts.find(fact => fact.kind === 'on_location');
    if (travel) {
      lines.push(filipino ? `May note po ang website tungkol sa travel o on-location service. “${travel.quote}”` : `The website has a note on travel or on-location service. “${travel.quote}”`);
      addLink('Service details', travel.url);
    } else {
      lines.push(filipino ? 'Wala pong malinaw na home-service policy sa na-review na website.' : 'The reviewed website does not give a home-visit policy.');
    }
    lines.push(filipino ? 'Ibigay po ang location at date sa negosyo para ma-confirm kung puwedeng mag-home service.' : 'Share your location and date with the business to check whether a home visit is possible.');
    contactLink();
  }
  if (!links.length) contactLink();
  return {reply: lines.join('\n\n'), links};
}
