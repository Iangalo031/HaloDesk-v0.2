import { redirect } from 'next/navigation';
import { getOwner } from '@/lib/owner-auth';
import OwnerLogin from '@/components/OwnerLogin';
export const dynamic='force-dynamic';
export default async function OwnerLoginPage(){
  const user=await getOwner();
  if(user)redirect(user.force_password_change?'/owner/change-password':'/owner');
  return <main className="login-page"><OwnerLogin/></main>;
}
