// PUT /api/admin/community/replies/:id {hidden} — hide or show a reply.
import { json } from "../../../../../lib/auth.js";
import { db } from "../../../../../lib/members.js";
import { route, readJson, flag, idParam, HttpError } from "../../../../../lib/api.js";

export const onRequestPut = route(async ({ request, env, params }) => {
  const hidden = flag((await readJson(request)).hidden);
  const r = await db(env).prepare("UPDATE post_replies SET hidden = ? WHERE id = ?").bind(hidden, idParam(params)).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
}, { admin: true });
