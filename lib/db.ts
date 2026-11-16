import { neon } from '@neondatabase/serverless';

export function db() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing');
  return neon(process.env.DATABASE_URL);
}

export type Business = {
  id: string; slug: string; name: string; category: string;
  description: string; instructions: string; timezone: string;
  open_time: string; close_time: string; open_days: number[]; hours_verified?:boolean; active: boolean; ai_tier:string; stock_alerts_enabled?:boolean;
  brain_revision?:number; brain_changed_at?:string;
};
export type Service = {
  id: string; business_id: string; name: string; description: string;
  duration_minutes: number; price: string | null; currency: string | null; active: boolean;
  price_note?: string; duration_note?: string;
};

export async function findBusiness(slug: string): Promise<Business | null> {
  const sql = db();
  const rows = await sql`SELECT * FROM businesses WHERE slug=${slug} AND active=true LIMIT 1`;
  return rows.length ? (rows[0] as Business) : null;
}
export async function getServices(businessId: string): Promise<Service[]> {
  const sql = db();
  return (await sql`SELECT * FROM services WHERE business_id=${businessId} AND active=true ORDER BY name`) as Service[];
}
