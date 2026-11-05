import {getOwner} from './owner-auth';
import {ownerBetaEligible} from './owner-beta';
import {previewConfiguration} from './preview-config';
import {rateLimit, RequestError} from './request-security';
import type {PreviewSession} from './preview-session';

const DAY = 24 * 60 * 60;
const dailyLimits = {
  import: {owner: 1, all: 15},
  reply: {owner: 10, all: 150},
} as const;

export async function requireOwnerPreviewAccess() {
  const owner = await getOwner();
  if (!owner || owner.force_password_change) {
    throw new RequestError('Sign in to your HaloDesk owner account to analyze a website or file.', 401, 'PREVIEW_OWNER_REQUIRED');
  }
  if (!ownerBetaEligible(owner.email)) {
    throw new RequestError('Live analysis is available to invited beta owners. You can still try the example.', 403, 'PREVIEW_BETA_REQUIRED');
  }
  return owner;
}

export async function reserveOwnerPreview(ownerId: string, action: keyof typeof dailyLimits) {
  const {owner, all} = dailyLimits[action];
  await rateLimit(`owner-preview-${action}:${ownerId}`, owner, DAY);
  await rateLimit(`owner-preview-${action}-global`, all, DAY);
}

export async function reserveOwnerPreviewReply(session: PreviewSession) {
  if (session.facebook_page_id) return;
  const config = previewConfiguration();
  if (session.owner_user_id) {
    if (!config.ownerEnabled) throw new RequestError('Owner preview is turned off.', 503, 'PREVIEW_DISABLED');
    const owner = await requireOwnerPreviewAccess();
    await reserveOwnerPreview(owner.id, 'reply');
  } else if (config.ownerEnabled) {
    throw new RequestError('Start a new preview from an invited owner account.', 403, 'PREVIEW_OWNER_REQUIRED');
  }
}
