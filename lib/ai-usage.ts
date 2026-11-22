import {db} from './db';
import {RequestError} from './request-security';

/** Every workspace-owned provider call shares this atomic budget. Public previews have their own budget. */
export async function reserveBusinessAIRequest(businessId:string,customer=false){
  const [result]=await db()`SELECT * FROM halodesk_reserve_ai_request(${businessId}::uuid)`;
  if(result?.allowed===true)return;
  if(result?.reason==='unavailable')throw new RequestError('This business is unavailable.',404);
  const period=result?.reason==='monthly'?'monthly':'daily';
  throw new RequestError(customer
    ?'AI replies are temporarily paused. You can still ask to speak to the team.'
    :`The ${period} AI usage limit has been reached. Open Settings → AI usage & limits to review usage or adjust your limit.`,
    429,period==='monthly'?'AI_MONTHLY_LIMIT':'AI_DAILY_LIMIT');
}
