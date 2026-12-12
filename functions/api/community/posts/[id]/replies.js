// POST /api/community/posts/:id/replies {body} — encourage a partner, or share a Scripture.
import { json } from "../../../../../lib/auth.js";
import { db } from "../../../../../lib/members.js";
import { route, idParam, readJson, text, HttpError } from "../../../../../lib/api.js";

export const onRequestPost = route(async ({ request, env, params, member }) => {
  const id = idParam(params);
  if (!(await db(env).prepare("SELECT id FROM posts WHERE id = ? AND hidden = 0").bind(id).first())) throw new HttpError(404, "Not found");
  const body = text((await readJson(request)).body, 1500, { required: true, name: "Reply" });
  const r = await db(env).prepare("INSERT INTO post_replies (post_id, member_id, body) VALUES (?, ?, ?)").bind(id, member.id, body).run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
});
