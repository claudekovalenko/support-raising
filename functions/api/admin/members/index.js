// GET /api/admin/members — everyone (pending requests first). POST adds or approves an email.
import { json, normalizeEmail } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, readJson, text, oneOf, HttpError, stamp } from "../../../../lib/api.js";

export const onRequestGet = route(async ({ env }) => {
  const { results } = await db(env).prepare(
    `SELECT m.*, (SELECT COUNT(*) FROM prayer_requests p WHERE p.member_id = m.id) AS prayer_requests,
       i.name AS invited_by_name, i.email AS invited_by_email,
       (SELECT COUNT(*) FROM members x WHERE x.invited_by = m.id) AS invited_count
     FROM members m LEFT JOIN members i ON i.id = m.invited_by ORDER BY CASE m.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, lower(m.name), m.email`,
  ).all();
  return json({ members: results });
}, { admin: true });

export const onRequestPost = route(async ({ request, env }) => {
  const b = await readJson(request);
  const email = normalizeEmail(text(b.email, 254, { required: true, name: "Email" }));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "That doesn't look like an email address");
  const name = text(b.name, 80, { name: "Name" });
  const status = oneOf(b.status || "approved", ["approved", "pending", "declined"], "Status");
  const DB = db(env);
  const existing = await DB.prepare("SELECT id FROM members WHERE email = ?").bind(email).first();
  if (existing) {
    await DB.prepare(
      "UPDATE members SET status = ?, name = CASE WHEN ? = '' THEN name ELSE ? END, approved_at = CASE WHEN ? = 'approved' THEN COALESCE(approved_at, ?) ELSE approved_at END, updated_at = ? WHERE id = ?",
    ).bind(status, name, name, status, stamp(), stamp(), existing.id).run();
    return json({ ok: true, id: existing.id });
  }
  const r = await DB.prepare("INSERT INTO members (email, name, status, approved_at, joined_via) VALUES (?, ?, ?, ?, 'admin')")
    .bind(email, name, status, status === "approved" ? stamp() : null)
    .run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
}, { admin: true });
