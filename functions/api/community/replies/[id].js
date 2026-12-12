// DELETE /api/community/replies/:id — remove your own reply (the admin can delete any).
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, idParam, HttpError } from "../../../../lib/api.js";

export const onRequestDelete = route(async ({ env, params, member }) => {
  const id = idParam(params);
  const sql = member.isAdmin ? "DELETE FROM post_replies WHERE id = ?" : "DELETE FROM post_replies WHERE id = ? AND member_id = ?";
  const stmt = db(env).prepare(sql);
  const r = await (member.isAdmin ? stmt.bind(id) : stmt.bind(id, member.id)).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
});
