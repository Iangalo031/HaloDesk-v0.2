import {dispatchBusinessSync} from '../../lib/business-sync';

export default async function handler() {
  await dispatchBusinessSync();
}

export const config={schedule:'5 * * * *'};
