// PUT /api/admin/updates/:id — edit or publish/unpublish. DELETE removes it.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, readJson, idParam, HttpError, stamp } from "../../../../lib/api.js";
import { fields } from "./index.js";

export const onRequestPut = route(async ({ request, env, params }) => {
  const u = fields(await readJson(request));
  const r = await db(env)
    .prepare("UPDATE updates SET date = ?, title = ?, body = ?, prayer = ?, published = ?, updated_at = ? WHERE id = ?")
    .bind(u.date, u.title, u.body, u.prayer, u.published, stamp(), idParam(params))
    .run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
}, { admin: true });

export const onRequestDelete = route(async ({ env, params }) => {
  const r = await db(env).prepare("DELETE FROM updates WHERE id = ?").bind(idParam(params)).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
}, { admin: true });
