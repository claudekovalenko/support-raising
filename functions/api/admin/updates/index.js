// GET /api/admin/updates — all updates, drafts too. POST creates one.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, readJson, text, flag, dateString } from "../../../../lib/api.js";

export function fields(b) {
  return {
    date: dateString(b.date),
    title: text(b.title, 160, { required: true, name: "Title" }),
    body: text(b.body, 20000, { name: "Body" }),
    prayer: text(b.prayer, 4000, { name: "Prayer requests" }),
    published: flag(b.published),
  };
}

export const onRequestGet = route(async ({ env }) => {
  const { results } = await db(env).prepare("SELECT * FROM updates ORDER BY date DESC, id DESC").all();
  return json({ updates: results });
}, { admin: true });

export const onRequestPost = route(async ({ request, env }) => {
  const u = fields(await readJson(request));
  const r = await db(env)
    .prepare("INSERT INTO updates (date, title, body, prayer, published) VALUES (?, ?, ?, ?, ?)")
    .bind(u.date, u.title, u.body, u.prayer, u.published)
    .run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
}, { admin: true });
