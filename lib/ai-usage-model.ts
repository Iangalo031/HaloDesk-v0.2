export const aiUsageCaps={daily:150,monthly:4650} as const;
export type AIUsageLimits={daily:number;monthly:number;revision:number};
export type BusinessUsage={
  plan:string;status:string;trial_ends_at?:string;conversations?:number;limit?:number;
  daily_requests:number;daily_limit:number;monthly_requests:number;monthly_limit:number;
  daily_resets_at:string;monthly_resets_at:string;timezone:string;
  limits:AIUsageLimits;platform_caps:typeof aiUsageCaps;billing_enabled:false;
};
export function usageState(usage:Pick<BusinessUsage,'daily_requests'|'daily_limit'|'monthly_requests'|'monthly_limit'>){
  const fraction=Math.max(usage.daily_limit===0?1:usage.daily_requests/usage.daily_limit,
    usage.monthly_limit===0?1:usage.monthly_requests/usage.monthly_limit);
  return fraction>=1?'paused':fraction>=0.8?'near-limit':'available';
}
