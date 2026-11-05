import {getOwner, type OwnerUser} from './owner-auth';
import {ownerBetaEligible} from './owner-beta';
import {previewConfiguration} from './preview-config';
import {rateLimit, RequestError, sourceKey} from './request-security';
import type {PreviewSession} from './preview-session';

const DAY = 24 * 60 * 60;
const dailyLimits = {
  import: {owner: 1, all: 15},
  reply: {owner: 10, all: 150},
} as const;
export const GUEST_PREVIEW_CHAT_LIMIT = 5;

export function previewOwner(): Promise<OwnerUser>;
export function previewOwner(allowGuest: boolean): Promise<OwnerUser | null>;
export async function previewOwner(allowGuest = false) {
  const owner = await getOwner();
  if (!owner || owner.force_password_change) {
    if (allowGuest) return null;
    throw new RequestError('Sign in to your HaloDesk owner account to analyze this source.', 401, 'PREVIEW_OWNER_REQUIRED');
  }
  if (!ownerBetaEligible(owner.email)) {
    if (allowGuest) return null;
    throw new RequestError('Live analysis is available to invited beta owners. You can still try the example.', 403, 'PREVIEW_BETA_REQUIRED');
  }
  return owner;
}

export async function reserveOwnerPreview(ownerId: string, action: keyof typeof dailyLimits) {
  const {owner, all} = dailyLimits[action];
  await rateLimit(`owner-preview-${action}:${ownerId}`, owner, DAY);
  await rateLimit(`owner-preview-${action}-global`, all, DAY);
}

export async function reserveGuestWebsiteImport(request: Request) {
  await rateLimit('guest-preview-source:' + sourceKey(request), 2);
  await rateLimit('guest-preview-import-global', 15, DAY);
}

export function previewReplyMode(session: PreviewSession) {
  if (session.facebook_page_id) return 'facebook';
  const config = previewConfiguration();
  if (session.owner_user_id) {
    if (!config.ownerEnabled) throw new RequestError('Owner preview is turned off.', 503, 'PREVIEW_DISABLED');
    return 'owner';
  }
  if (config.guestWebsiteEnabled) return 'guest';
  if (config.ownerEnabled) {
    throw new RequestError('Start a new preview from an invited owner account.', 403, 'PREVIEW_OWNER_REQUIRED');
  }
  if (!config.enabled) throw new RequestError('Live preview is turned off.', 503, 'PREVIEW_DISABLED');
  return 'public';
}

export async function reservePreviewReply(mode: ReturnType<typeof previewReplyMode>) {
  if (mode === 'owner') {
    const owner = await previewOwner();
    await reserveOwnerPreview(owner.id, 'reply');
  } else if (mode === 'guest') {
    await rateLimit('guest-preview-reply-global', 75, DAY);
  }
}
