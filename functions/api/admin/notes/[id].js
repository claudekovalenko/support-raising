// DELETE /api/admin/notes/:id — remove a progress note.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, idParam, HttpError } from "../../../../lib/api.js";

export const onRequestDelete = route(async ({ env, params }) => {
  const r = await db(env).prepare("DELETE FROM leading_notes WHERE id = ?").bind(idParam(params)).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
}, { admin: true });
