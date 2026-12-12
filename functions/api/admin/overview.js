// GET /api/admin/overview — the numbers at the top of /admin.
import { json } from "../../../lib/auth.js";
import { db } from "../../../lib/members.js";
import { route } from "../../../lib/api.js";

export const onRequestGet = route(async ({ env }) => {
  const s = await db(env).prepare(
    `SELECT
       (SELECT COUNT(*) FROM members WHERE status = 'approved') AS partners,
       (SELECT COUNT(*) FROM members WHERE status = 'pending') AS pending,
       (SELECT COUNT(*) FROM members WHERE status = 'approved' AND pray = 1) AS praying,
       (SELECT COUNT(*) FROM members WHERE status = 'approved' AND give_monthly = 1) AS monthly,
       (SELECT COALESCE(SUM(monthly_amount), 0) FROM members WHERE status = 'approved' AND give_monthly = 1) AS monthly_total,
       (SELECT COUNT(*) FROM prayer_requests WHERE status = 'new') AS new_prayer,
       (SELECT COUNT(*) FROM leadings WHERE status IN ('praying', 'confirmed', 'acting')) AS open_leadings,
       (SELECT COUNT(*) FROM leading_responses r JOIN leadings l ON l.id = r.leading_id
          WHERE r.created_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-7 days')) AS responses_week,
       (SELECT COUNT(*) FROM posts WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-7 days')) AS posts_week,
       (SELECT COUNT(*) FROM members WHERE status = 'approved' AND show_in_community = 1) AS listed,
       (SELECT COUNT(*) FROM members WHERE status = 'approved' AND approved_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-30 days')) AS joined_month,
       (SELECT MAX(date) FROM updates WHERE published = 1) AS last_update`,
  ).first();
  return json({ overview: s });
}, { admin: true });
