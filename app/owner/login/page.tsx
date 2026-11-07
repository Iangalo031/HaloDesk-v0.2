import { redirect } from 'next/navigation';
import { getOwner } from '@/lib/owner-auth';
import {googleOwnerConfiguration} from '@/lib/google-owner';
import OwnerLogin from '@/components/OwnerLogin';
import {facebookReadiness} from '@/lib/facebook/config';
import {publicSignupEnabled} from '@/lib/owner-onboarding';
export const dynamic='force-dynamic';
export default async function OwnerLoginPage({searchParams}: {searchParams: Promise<{google?: string}>}){
  const user=await getOwner();
  if(user)redirect(user.force_password_change?'/owner/change-password':'/owner');
  return <main className="login-page"><OwnerLogin googleEnabled={!!googleOwnerConfiguration()} facebookEnabled={facebookReadiness().ready} signupEnabled={publicSignupEnabled()} googleStatus={(await searchParams).google}/></main>;
}
