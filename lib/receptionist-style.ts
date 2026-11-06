const defaultTone = 'Be polite, concise, and helpful.';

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

