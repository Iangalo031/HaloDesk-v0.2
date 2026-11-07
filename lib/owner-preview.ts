import {getOwner, type OwnerUser} from './owner-auth';
import {ownerBetaEligible} from './owner-beta';
import {ownerPreviewTestEnabled,previewConfiguration} from './preview-config';
import {rateLimit, RequestError, sourceKey} from './request-security';
import type {PreviewSession} from './preview-session';
import {publicSignupEnabled} from './owner-onboarding';

const DAY = 24 * 60 * 60;
const dailyLimits = {
  import: {owner: 1, all: 15},
  reply: {owner: 10, all: 150},
} as const;
const ownerTestLimits = {import:5,reply:30} as const;
export const GUEST_PREVIEW_CHAT_LIMIT = 5;

export function previewOwner(): Promise<OwnerUser>;
export function previewOwner(allowGuest: boolean): Promise<OwnerUser | null>;
export async function previewOwner(allowGuest = false) {
  const owner = await getOwner();
  if (!owner || owner.force_password_change) {
    if (allowGuest) return null;
    throw new RequestError('Sign in to your HaloDesk owner account to analyze this source.', 401, 'PREVIEW_OWNER_REQUIRED');
  }
  if (!ownerBetaEligible(owner.email) && !publicSignupEnabled()) {
    if (allowGuest) return null;
    throw new RequestError('Live analysis is available to invited beta owners. You can still try the example.', 403, 'PREVIEW_BETA_REQUIRED');
  }
  return owner;
}

export async function reserveOwnerPreview(ownerId: string, action: keyof typeof dailyLimits) {
  const testing=ownerPreviewTestEnabled();
  const accountLimit=testing?ownerTestLimits[action]:dailyLimits[action].owner;
  const operation=action==='import'?'scans':'replies and summaries';
  const scope=testing?'owner-preview-test':'owner-preview';
  await rateLimit(`${scope}-${action}:${ownerId}`,accountLimit,DAY,{
    message:`This owner account has used its ${accountLimit} preview ${operation} for the current daily window.`,
    code:'PREVIEW_OWNER_LIMIT',
  });
  await rateLimit(`owner-preview-${action}-global`,dailyLimits[action].all,DAY,{
    message:`The site has reached its daily allowance for owner preview ${operation}.`,
  });
}

export async function reserveGuestWebsiteImport(request: Request, ownerPreviewEnabled: boolean) {
  await rateLimit('guest-preview-source:' + sourceKey(request),2,3600,{
    message:'This connection has used its two guest website scans for the current hour.',
    code:ownerPreviewEnabled?'PREVIEW_GUEST_SCAN_LIMIT':'RATE_LIMITED',
  });
  await rateLimit('guest-preview-import-global',15,DAY,{
    message:'The site has reached its daily allowance for guest website scans.',
  });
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
    await rateLimit('guest-preview-reply-global',75,DAY,{
      message:'The site has reached its daily allowance for guest preview replies and summaries.',
    });
  }
}
