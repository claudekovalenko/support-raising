// PUT /api/admin/responses/:id {hidden} — hide or show a partner's response.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, readJson, flag, idParam, HttpError } from "../../../../lib/api.js";

export const onRequestPut = route(async ({ request, env, params }) => {
  const hidden = flag((await readJson(request)).hidden);
  const r = await db(env).prepare("UPDATE leading_responses SET hidden = ? WHERE id = ?").bind(hidden, idParam(params)).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
}, { admin: true });
