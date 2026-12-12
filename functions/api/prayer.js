// GET/POST /api/prayer — a partner sends me a prayer request (only the admin sees them).
import { json } from "../../lib/auth.js";
import { db } from "../../lib/members.js";
import { route, readJson, text } from "../../lib/api.js";

export const onRequestGet = route(async ({ env, member }) => {
  const { results } = await db(env)
    .prepare("SELECT id, body, status, created_at FROM prayer_requests WHERE member_id = ? ORDER BY id DESC LIMIT 20")
    .bind(member.id)
    .all();
  return json({ requests: results });
});

export const onRequestPost = route(async ({ request, env, member }) => {
  const b = await readJson(request);
  const body = text(b.body, 2000, { required: true, name: "Prayer request" });
  const r = await db(env).prepare("INSERT INTO prayer_requests (member_id, body) VALUES (?, ?)").bind(member.id, body).run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
});
