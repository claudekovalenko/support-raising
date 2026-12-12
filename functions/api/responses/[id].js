// DELETE /api/responses/:id — a partner removes their own response.
import { json } from "../../../lib/auth.js";
import { db } from "../../../lib/members.js";
import { route, idParam, HttpError } from "../../../lib/api.js";

export const onRequestDelete = route(async ({ env, params, member }) => {
  const r = await db(env).prepare("DELETE FROM leading_responses WHERE id = ? AND member_id = ?").bind(idParam(params), member.id).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
});
