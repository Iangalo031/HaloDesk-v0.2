import Link from 'next/link';
import {redirect} from 'next/navigation';
import {getOwner} from '@/lib/owner-auth';
import {db} from '@/lib/db';
import {ownerBetaEligible} from '@/lib/owner-beta';
import {publicSignupEnabled} from '@/lib/owner-onboarding';
import OwnerSetup from '@/components/OwnerSetup';
export const dynamic='force-dynamic';
export default async function Setup(){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const previous=await db()`SELECT b.slug FROM owner_trial_workspaces t JOIN businesses b ON b.id=t.business_id JOIN business_memberships m ON m.business_id=b.id WHERE t.owner_user_id=${owner.id} AND m.owner_user_id=${owner.id} AND m.active=true AND m.role='owner'`;
 if(previous.length)redirect('/owner/'+previous[0].slug+'/channels');
 return <main className="login-page"><section className="login-card"><Link className="brand" href="/owner"><span className="brand-mark">✳</span> HaloDesk</Link><h1>Set up your business.</h1><p>A 14-day trial with 30 AI conversations. Add your business information, test the receptionist, then connect a channel.</p>{publicSignupEnabled()||ownerBetaEligible(owner.email)?<OwnerSetup/>:<p>Self-serve trials are not open on this installation yet. Your assigned businesses remain available in <Link href="/owner">My businesses</Link>.</p>}<Link className="login-back" href="/owner">← My businesses</Link></section></main>;
}
