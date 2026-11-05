'use client';
import { useRouter } from 'next/navigation';
export default function OwnerControls(){
  const router=useRouter();
  async function logout(){await fetch('/api/owner/logout',{method:'POST'});router.push('/owner/login');router.refresh();}
  return <button className="btn btn-secondary" type="button" onClick={logout}>Log out</button>;
}
