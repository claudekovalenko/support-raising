// PUT /api/admin/leadings/:id — edit, change status, share/unshare. DELETE removes it.
import { json } from "../../../../../lib/auth.js";
import { db } from "../../../../../lib/members.js";
import { route, readJson, idParam, HttpError, stamp } from "../../../../../lib/api.js";
import { fields } from "../index.js";

export const onRequestPut = route(async ({ request, env, params }) => {
  const l = fields(await readJson(request));
  const r = await db(env)
    .prepare("UPDATE leadings SET title = ?, sensed = ?, scripture = ?, status = ?, shared = ?, updated_at = ? WHERE id = ?")
    .bind(l.title, l.sensed, l.scripture, l.status, l.shared, stamp(), idParam(params))
    .run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
}, { admin: true });

export const onRequestDelete = route(async ({ env, params }) => {
  const id = idParam(params);
  const DB = db(env);
  await DB.batch([
    DB.prepare("DELETE FROM leading_prayers WHERE leading_id = ?").bind(id),
    DB.prepare("DELETE FROM leading_responses WHERE leading_id = ?").bind(id),
    DB.prepare("DELETE FROM leading_notes WHERE leading_id = ?").bind(id),
    DB.prepare("DELETE FROM leadings WHERE id = ?").bind(id),
  ]);
  return json({ ok: true });
}, { admin: true });
