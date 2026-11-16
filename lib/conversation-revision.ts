import {db} from './db';

/** Messages are append-only. Include channel delivery changes and takeover mode
 * without returning message bodies across the database connection on idle polls. */
export async function conversationRevision(business:string,session:string,since='1970-01-01T00:00:00Z') {
  const [row]=await db()`WITH recent AS (
      SELECT id FROM messages WHERE business_id=${business} AND session_id=${session}
        AND created_at>=${since}::timestamptz ORDER BY id DESC LIMIT 100
    ), control AS (
      SELECT coalesce((SELECT mode FROM chat_controls WHERE business_id=${business} AND session_id=${session}),'ai') AS mode
    ) SELECT control.mode,count(m.id)::int AS message_count,
      md5(coalesce(jsonb_agg(jsonb_build_array(m.id,o.status,o.error,o.media_status) ORDER BY m.id) FILTER(WHERE m.id IS NOT NULL),'[]'::jsonb)::text || ':' || control.mode || ':' || ${since}::text) AS revision
    FROM control LEFT JOIN recent m ON true LEFT JOIN channel_outgoing o ON o.message_id=m.id AND o.business_id=${business}
    GROUP BY control.mode`;
  return row as {mode:'ai'|'human';message_count:number;revision:string};
}
