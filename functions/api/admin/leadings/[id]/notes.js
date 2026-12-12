// POST /api/admin/leadings/:id/notes {body} — add a dated progress note to an idea from prayer.
import { json } from "../../../../../lib/auth.js";
import { db } from "../../../../../lib/members.js";
import { route, readJson, text, idParam, HttpError } from "../../../../../lib/api.js";

export const onRequestPost = route(async ({ request, env, params }) => {
  const id = idParam(params);
  if (!(await db(env).prepare("SELECT id FROM leadings WHERE id = ?").bind(id).first())) throw new HttpError(404, "Not found");
  const body = text((await readJson(request)).body, 4000, { required: true, name: "Note" });
  const r = await db(env).prepare("INSERT INTO leading_notes (leading_id, body) VALUES (?, ?)").bind(id, body).run();
  await db(env).prepare("UPDATE leadings SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?").bind(id).run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
}, { admin: true });
