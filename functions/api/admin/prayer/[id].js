// PUT /api/admin/prayer/:id {status: "new" | "prayed"}
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, readJson, oneOf, idParam, HttpError } from "../../../../lib/api.js";

export const onRequestPut = route(async ({ request, env, params }) => {
  const status = oneOf((await readJson(request)).status, ["new", "prayed"], "Status");
  const r = await db(env).prepare("UPDATE prayer_requests SET status = ? WHERE id = ?").bind(status, idParam(params)).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
}, { admin: true });
