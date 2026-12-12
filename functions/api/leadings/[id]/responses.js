// POST /api/leadings/:id/responses — a partner shares what they sense, or a Scripture,
// about a shared idea. Other partners can read it.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, idParam, readJson, text, HttpError } from "../../../../lib/api.js";

export const onRequestPost = route(async ({ request, env, params, member }) => {
  const id = idParam(params);
  const row = await db(env).prepare("SELECT id FROM leadings WHERE id = ? AND shared = 1").bind(id).first();
  if (!row) throw new HttpError(404, "Not found");
  const body = text((await readJson(request)).body, 1500, { required: true, name: "Response" });
  const r = await db(env)
    .prepare("INSERT INTO leading_responses (leading_id, member_id, body) VALUES (?, ?, ?)")
    .bind(id, member.id, body)
    .run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
});
