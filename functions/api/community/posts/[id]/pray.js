// POST /api/community/posts/:id/pray — "I'm praying" for a partner's post. DELETE undoes it.
import { json } from "../../../../../lib/auth.js";
import { db } from "../../../../../lib/members.js";
import { route, idParam, HttpError } from "../../../../../lib/api.js";

async function visiblePost(env, params) {
  const id = idParam(params);
  if (!(await db(env).prepare("SELECT id FROM posts WHERE id = ? AND hidden = 0").bind(id).first())) throw new HttpError(404, "Not found");
  return id;
}

export const onRequestPost = route(async ({ env, params, member }) => {
  const id = await visiblePost(env, params);
  await db(env).prepare("INSERT OR IGNORE INTO post_prayers (post_id, member_id) VALUES (?, ?)").bind(id, member.id).run();
  return json({ ok: true });
});

export const onRequestDelete = route(async ({ env, params, member }) => {
  const id = await visiblePost(env, params);
  await db(env).prepare("DELETE FROM post_prayers WHERE post_id = ? AND member_id = ?").bind(id, member.id).run();
  return json({ ok: true });
});
