import {normalizeEmail} from './credentials';

export function ownerBetaEligible(email: string | null) {
  const normalized = normalizeEmail(email);
  return normalized !== null && (process.env.HALODESK_OWNER_BETA_EMAILS || '')
    .split(',').some(entry => normalizeEmail(entry) === normalized);
}
