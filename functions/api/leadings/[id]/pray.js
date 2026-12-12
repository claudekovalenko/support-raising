// POST /api/leadings/:id/pray — "I'm praying about this". DELETE undoes it.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, idParam, HttpError } from "../../../../lib/api.js";

async function sharedLeading(env, params) {
  const id = idParam(params);
  const row = await db(env).prepare("SELECT id FROM leadings WHERE id = ? AND shared = 1").bind(id).first();
  if (!row) throw new HttpError(404, "Not found");
  return id;
}

export const onRequestPost = route(async ({ env, params, member }) => {
  const id = await sharedLeading(env, params);
  await db(env).prepare("INSERT OR IGNORE INTO leading_prayers (leading_id, member_id) VALUES (?, ?)").bind(id, member.id).run();
  return json({ ok: true });
});

export const onRequestDelete = route(async ({ env, params, member }) => {
  const id = await sharedLeading(env, params);
  await db(env).prepare("DELETE FROM leading_prayers WHERE leading_id = ? AND member_id = ?").bind(id, member.id).run();
  return json({ ok: true });
});
