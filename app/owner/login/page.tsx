import { redirect } from 'next/navigation';
import { getOwner } from '@/lib/owner-auth';
import {googleOwnerReadiness} from '@/lib/google-config';
import OwnerLogin from '@/components/OwnerLogin';
import {facebookReadiness} from '@/lib/facebook/config';
import {publicSignupEnabled} from '@/lib/owner-onboarding';
export const dynamic='force-dynamic';
export default async function OwnerLoginPage({searchParams}: {searchParams: Promise<{google?: string;ref?:string}>}){
  const user=await getOwner();
  if(user)redirect(user.force_password_change?'/owner/change-password':'/owner');
  const params=await searchParams;
  const google=googleOwnerReadiness();
  return <main className="login-page"><OwnerLogin googleEnabled={google.ready} googleSetupPending={google.enabled&&!google.ready} facebookEnabled={facebookReadiness().ready} signupEnabled={publicSignupEnabled()} googleStatus={params.google} googleReference={params.ref}/></main>;
}
