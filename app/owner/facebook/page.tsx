import Link from 'next/link';
import {redirect} from 'next/navigation';
import {getOwner} from '@/lib/owner-auth';
import {facebookMessages} from '@/lib/facebook/config';
import OwnerFacebookPanel from '@/components/OwnerFacebookPanel';
export const dynamic='force-dynamic';
export default async function OwnerFacebookPage({searchParams}:{searchParams:Promise<{error?:string;partial?:string}>}){
 const owner=await getOwner();if(!owner)redirect('/owner/login');if(owner.force_password_change)redirect('/owner/change-password');
 const params=await searchParams,message=params.error?facebookMessages[params.error]||facebookMessages.unavailable:params.partial==='1'?'Only part of the authorized Page list was loaded. Reconnect with just the Pages you need if one is missing.':'';
 return <main className="dashboard-page"><div className="dashboard-wrap"><nav className="navbar"><Link className="brand" href="/"><span className="brand-mark">✳</span> HaloDesk</Link><Link className="table-link" href="/owner">← My businesses</Link></nav><header className="setting-title"><div className="eyebrow">CONNECTED BUSINESS SOURCES</div><h1>Facebook Pages</h1><p>Signed in as {owner.display_name}. Choose a business Page and check its information before use.</p></header><OwnerFacebookPanel initialMessage={message}/></div></main>;
}
