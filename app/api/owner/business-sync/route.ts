import {NextResponse} from 'next/server';
import {apiError,noStore} from '@/lib/api-errors';
import {ownerBusiness} from '@/lib/owner-auth';
import {boundedJson,boundedRequest,rateLimit,requireSameOrigin,RequestError} from '@/lib/request-security';
import {businessSyncEnabled,configureSync,dispatchBusinessSync,queueWebsiteSync,reviewSync,stageSyncCsv,syncBusy,syncDispatchConfigured,syncState} from '@/lib/business-sync';
import {runBusinessSync} from '@/lib/business-sync-worker';
import {syncWebsiteUrl} from '@/lib/business-sync-crawl';
import {syncCsvLimitBytes,syncFrequencies,type SyncFrequency} from '@/lib/business-sync-model';
import {readSyncCsv} from '@/lib/business-sync-csv';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authorize(req: Request) {
  const access=await ownerBusiness(new URL(req.url).searchParams.get('slug')??'');
  if (!access?.business.active) throw new RequestError('Not authorized.',403,'NOT_AUTHORIZED');
  if (!businessSyncEnabled()) throw new RequestError('Business data sync is disabled on this deployment.',503,'SYNC_DISABLED');
  return access.business.id;
}

export async function GET(req: Request) {
  try {
    const businessId=await authorize(req);
    const raw=new URL(req.url).searchParams.get('review_page')??'1';
    const page=/^[1-9]\d{0,2}$/.test(raw)?Number(raw):1;
    return NextResponse.json(await syncState(businessId,page),{headers:noStore});
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(req: Request) {
  try {
    requireSameOrigin(req);
    const businessId=await authorize(req);
    if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
      if (await syncBusy(businessId)) throw new RequestError('Finish or discard the current sync first.',409,'SYNC_BUSY');
      await rateLimit('business-sync-csv:'+businessId,3);
      const form=await (await boundedRequest(req,syncCsvLimitBytes+16_000)).formData();
      const file=form.get('file');
      if (!(file instanceof File)) throw new RequestError('Choose a catalog CSV.');
      if (!await stageSyncCsv(businessId,await readSyncCsv(file))) {
        throw new RequestError('Another sync is already in progress.',409,'SYNC_BUSY');
      }
      return NextResponse.json(await syncState(businessId),{status:201,headers:noStore});
    }

    const body=await boundedJson(req,8_000);
    if (body.action==='configure') {
      if (typeof body.url!=='string'||typeof body.frequency!=='string'||!Object.hasOwn(syncFrequencies,body.frequency)) {
        throw new RequestError('Choose a valid website and sync schedule.');
      }
      let url:string;
      try {url=syncWebsiteUrl(body.url);}
      catch (error) {throw new RequestError(error instanceof Error?error.message:'Enter a valid website homepage.');}
      if (!await configureSync(businessId,url,body.frequency as SyncFrequency)) {
        throw new RequestError('Finish or discard the current sync before editing its settings.',409,'SYNC_BUSY');
      }
    } else if (body.action==='start') {
      if (process.env.NODE_ENV==='production'&&!syncDispatchConfigured()) {
        throw new RequestError('Set HALODESK_BASE_URL and REMINDER_CRON_SECRET to enable the hosted sync worker.',503,'SYNC_WORKER_SETUP');
      }
      if (await syncBusy(businessId)) throw new RequestError('A sync is already in progress.',409,'SYNC_BUSY');
      await rateLimit('business-sync-start:'+businessId,3);
      if (!await queueWebsiteSync(businessId)) {
        throw new RequestError('Save a website first, or finish the pending sync.',409,'SYNC_NOT_QUEUED');
      }
      await dispatchBusinessSync();
      return NextResponse.json(await syncState(businessId),{status:202,headers:noStore});
    } else if (body.action==='advance') {
      if (process.env.NODE_ENV==='production') throw new RequestError('The hosted worker processes this sync.',403);
      await runBusinessSync({businessId,budgetMs:34_000});
    } else if (body.action==='publish'||body.action==='discard') {
      const publish=body.action==='publish';
      if (typeof body.run_id!=='string'||!uuid.test(body.run_id)||(publish&&body.confirmed!==true)) {
        throw new RequestError('Review the sync and confirm before publishing.');
      }
      if (!await reviewSync(businessId,body.run_id,publish)) {
        throw new RequestError('This sync is unavailable for review. Refresh and try again.',409,'SYNC_REVIEW_CHANGED');
      }
    } else {
      throw new RequestError('Choose a valid sync action.');
    }
    return NextResponse.json(await syncState(businessId),{headers:noStore});
  } catch (error) {
    return apiError(error);
  }
}
