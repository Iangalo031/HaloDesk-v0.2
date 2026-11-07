import {timingSafeEqual} from 'node:crypto';
import {businessSyncEnabled,dispatchBusinessSync} from '../../lib/business-sync';
import {runBusinessSync} from '../../lib/business-sync-worker';

export default async function handler(request:Request) {
  const secret=process.env.REMINDER_CRON_SECRET;
  const token=request.headers.get('authorization')?.replace(/^Bearer /i,'')??'';
  if (request.method!=='POST'||!businessSyncEnabled()||!secret||secret.length<32||
      Buffer.byteLength(token)!==Buffer.byteLength(secret)||!timingSafeEqual(Buffer.from(token),Buffer.from(secret))) return;
  const result=await runBusinessSync();
  if (result.more) await dispatchBusinessSync();
}

export const config={background:true};
