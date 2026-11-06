import StockAlertCancel from '@/components/StockAlertCancel';
export const dynamic='force-dynamic';
export const metadata={robots:{index:false,follow:false},referrer:'no-referrer' as const};
export default async function Cancel({searchParams}:{searchParams:Promise<{token?:string}>}){const {token}=await searchParams;return <StockAlertCancel token={typeof token==='string'?token:''}/>;}
