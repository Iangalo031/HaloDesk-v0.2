import { redirect } from 'next/navigation';
import { getOwner } from '@/lib/owner-auth';
import OwnerChangePassword from '@/components/OwnerChangePassword';
export const dynamic='force-dynamic';
export default async function ChangePasswordPage(){
  const owner=await getOwner();
  if(!owner)redirect('/owner/login');
  if(!owner.password_hash)redirect('/owner/facebook');
  return <main className="login-page"><OwnerChangePassword/></main>;
}
