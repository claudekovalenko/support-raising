// GET /api/admin/prayer — prayer requests partners have sent me.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route } from "../../../../lib/api.js";

export const onRequestGet = route(async ({ env }) => {
  const { results } = await db(env).prepare(
    `SELECT p.id, p.body, p.status, p.created_at, m.name, m.email
     FROM prayer_requests p JOIN members m ON m.id = p.member_id
     ORDER BY CASE p.status WHEN 'new' THEN 0 ELSE 1 END, p.id DESC LIMIT 200`,
  ).all();
  return json({ requests: results });
}, { admin: true });
