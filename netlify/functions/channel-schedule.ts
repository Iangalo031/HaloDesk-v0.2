import {dispatchChannelWorker} from '../../lib/channel-worker';
export default async function handler(){await dispatchChannelWorker();}
export const config={schedule:'* * * * *'};
