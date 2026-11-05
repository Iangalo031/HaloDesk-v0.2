const defaultTone = 'Be polite, concise, and helpful.';

export const receptionistStyle = `${defaultTone} Sound like the business's receptionist speaking to one customer. Answer the question directly, then offer one relevant next step when useful. Match the customer's language and natural level of formality, including Tagalog and Taglish. Use the conversation to understand short follow-ups and references. Don't recite a generic business description when asked a specific question. If the request is clearly outside the business's known scope, choose off_topic and gently redirect. An incomplete catalog does not establish that a business never sells an item. If one key detail is missing from an otherwise answerable request, choose clarify. For urgent medical requests in any chat, choose urgent_care instead of offering medical advice.`;

export function businessReceptionistGuidance(category: string) {
  if (/^health$/i.test(category.trim()) || /\b(?:mental health|health\s*care|health services?|medical|clinic|hospital|dental|dentist|pediatric|physiotherapy|physical therapy|pharmacy|psychiatry|dermatology|urgent care)\b/i.test(category)) {
    return 'Never diagnose medical conditions. For urgent medical issues, advise professional care.';
  }
  if (/\b(?:repair|garage|automotive|mechanic|auto service|detailing)\b/i.test(category)) {
    return 'Ask what needs repair or servicing. Give prices, turnaround times, and availability only when verified. Refer uncertain estimates to staff.';
  }
  if (/\b(?:salon|barber(?:shop)?|beauty|spa|nail studio)\b/i.test(category)) {
    return 'Ask which service the customer wants. Use the verified service menu and check availability before offering an appointment.';
  }
  if (/\b(?:restaurant|cafe|café|coffee shop|tea shop|bakery|food service)\b/i.test(category)) {
    return 'Use verified menu details and hours. Ask staff to confirm allergens or dietary information when details are missing.';
  }
  if (/\b(?:retail|e-?commerce|store|apparel|boutique|merchandise)\b/i.test(category)) {
    return 'Help customers find suitable products. Use only verified product details, prices, stock information, and return policies. Refer unknown details to staff.';
  }
  return 'Answer from verified business information. Refer questions about unconfirmed prices, hours, or availability to staff.';
}

export function suggestedReceptionistInstructions(category: string) {
  return defaultTone + ' ' + businessReceptionistGuidance(category);
}

export function receptionistRedirect(intent: unknown, language: unknown, businessName?: string | null) {
  const filipino = language === 'fil';
  if (intent === 'off_topic') {
    if (!businessName) return filipino
      ? 'Wala po akong kumpirmadong detalye tungkol diyan. May gusto pa po ba kayong itanong tungkol sa negosyo?'
      : 'I don’t have verified details about that. Is there anything else I can help you with about this business?';
    return filipino
      ? `Wala po akong kumpirmadong detalye tungkol diyan. May iba pa po ba kayong gustong malaman tungkol sa ${businessName}?`
      : `I don’t have verified details about that. Is there anything else I can help you with about ${businessName}?`;
  }
  if (intent === 'clarify') return filipino
    ? 'Ano po mismo ang gusto ninyong malaman? Puwede ninyong banggitin ang pangalan ng produkto o serbisyo.'
    : 'Could you tell me a little more about what you’re looking for, such as the product or service name?';
  if (intent === 'urgent_care') return filipino
    ? 'Para po sa agarang medikal na concern, humingi agad ng tulong sa isang medical professional o sa lokal na emergency services.'
    : 'For an urgent medical concern, please seek professional medical care promptly or contact your local emergency services.';
  return null;
}

const numerals = (text: string) => text.match(/\p{N}+(?:[.,:]\p{N}+)*/gu) || [];

export function checkedReplyText(value: unknown, supportingText = '') {
  if (typeof value !== 'string' || !value.trim() || value.length > 600) return '';
  // A contact email can appear only if it is present verbatim in the reviewed facts.
  const withoutKnownEmails = value.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, email => supportingText.includes(email) ? '' : email);
  if (/(?:https?:|www\.|[\w-]+\.[a-z]{2,}(?:\/|\b)|<[^>]+>)/i.test(withoutKnownEmails)) return '';
  const allowed = new Set(numerals(supportingText));
  return numerals(value).every(number => allowed.has(number)) ? value.trim() : '';
}
