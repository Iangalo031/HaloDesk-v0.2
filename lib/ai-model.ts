export const aiTiers=['default','economy','smart','premium'] as const;
export type AITier=(typeof aiTiers)[number];
export function isAITier(value:unknown):value is AITier {
  return typeof value==='string' && (aiTiers as readonly string[]).includes(value);
}
export function modelForTier(tier:string) {
  const fallback=process.env.OPENAI_MODEL || 'gpt-4.1-mini';
  if(tier==='economy') return process.env.OPENAI_MODEL_ECONOMY || fallback;
  if(tier==='smart') return process.env.OPENAI_MODEL_SMART || fallback;
  if(tier==='premium') return process.env.OPENAI_MODEL_PREMIUM || fallback;
  return fallback;
}
