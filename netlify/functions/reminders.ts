// Deploy-time Netlify Scheduled Function. NOT active during npm run dev.
// Runs hourly and calls the private protected reminder route.
export default async function handler(){
  const base=process.env.HALODESK_BASE_URL||process.env.URL;
  const token=process.env.REMINDER_CRON_SECRET;
  if(!base||!token){console.error('Reminder scheduler missing URL or REMINDER_CRON_SECRET');return;}
  await fetch(`${base.replace(/\/$/,'')}/api/internal/maintenance`,{method:'POST',headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)}).catch(()=>{});
  const response=await fetch(`${base.replace(/\/$/,'')}/api/internal/reminders`,{
    method:'POST',headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(25000)
  });
  if(!response.ok)console.error('Reminder scheduler request failed:',response.status);
}
export const config={schedule:'0 * * * *'};
