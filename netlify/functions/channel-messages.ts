import {timingSafeEqual} from 'node:crypto';
import {runChannelWorker} from '../../lib/channel-worker';
export default async function handler(request:Request){
 const expected=process.env.REMINDER_CRON_SECRET||'',actual=request.headers.get('authorization')?.replace(/^Bearer /i,'')||'';
 if(request.method!=='POST'||expected.length<32||Buffer.byteLength(expected)!==Buffer.byteLength(actual)||!timingSafeEqual(Buffer.from(expected),Buffer.from(actual)))return;
 await runChannelWorker();
}
export const config={background:true};
