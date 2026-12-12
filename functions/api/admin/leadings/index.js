// GET /api/admin/leadings — my notebook of ideas from prayer, with partner responses.
// POST records a new one (private until shared).
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, readJson, text, flag, oneOf } from "../../../../lib/api.js";

export const STATUSES = ["praying", "confirmed", "acting", "set-aside"];

export function fields(b) {
  return {
    title: text(b.title, 160, { required: true, name: "Title" }),
    sensed: text(b.sensed, 20000, { name: "What I sensed" }),
    scripture: text(b.scripture, 2000, { name: "Scripture" }),
    status: oneOf(b.status || "praying", STATUSES, "Status"),
    shared: flag(b.shared),
  };
}

export const onRequestGet = route(async ({ env }) => {
  const DB = db(env);
  const { results: leadings } = await DB.prepare(
    `SELECT l.*, (SELECT COUNT(*) FROM leading_prayers p WHERE p.leading_id = l.id) AS praying
     FROM leadings l ORDER BY CASE l.status WHEN 'set-aside' THEN 1 ELSE 0 END, l.id DESC`,
  ).all();
  const { results: responses } = await DB.prepare(
    `SELECT r.id, r.leading_id, r.body, r.hidden, r.created_at, m.name, m.email
     FROM leading_responses r JOIN members m ON m.id = r.member_id ORDER BY r.id`,
  ).all();
  const { results: notes } = await DB.prepare("SELECT id, leading_id, body, created_at FROM leading_notes ORDER BY id").all();
  return json({
    leadings: leadings.map((l) => ({
      ...l,
      notes: notes.filter((n) => n.leading_id === l.id),
      responses: responses.filter((r) => r.leading_id === l.id),
    })),
  });
}, { admin: true });

export const onRequestPost = route(async ({ request, env }) => {
  const l = fields(await readJson(request));
  const r = await db(env)
    .prepare("INSERT INTO leadings (title, sensed, scripture, status, shared) VALUES (?, ?, ?, ?, ?)")
    .bind(l.title, l.sensed, l.scripture, l.status, l.shared)
    .run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
}, { admin: true });
