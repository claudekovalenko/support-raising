// PUT /api/community/posts/:id {kind, body} — edit your own post.
// DELETE /api/community/posts/:id — remove your own post (the admin can delete any).
import { json } from "../../../../../lib/auth.js";
import { db } from "../../../../../lib/members.js";
import { route, idParam, readJson, text, oneOf, HttpError } from "../../../../../lib/api.js";

export const onRequestDelete = route(async ({ env, params, member }) => {
  const id = idParam(params);
  const DB = db(env);
  const post = await DB.prepare("SELECT member_id FROM posts WHERE id = ?").bind(id).first();
  if (!post || (post.member_id !== member.id && !member.isAdmin)) throw new HttpError(404, "Not found");
  await DB.batch([
    DB.prepare("DELETE FROM post_prayers WHERE post_id = ?").bind(id),
    DB.prepare("DELETE FROM post_replies WHERE post_id = ?").bind(id),
    DB.prepare("DELETE FROM posts WHERE id = ?").bind(id),
  ]);
  return json({ ok: true });
});

export const onRequestPut = route(async ({ request, env, params, member }) => {
  const id = idParam(params);
  const b = await readJson(request);
  const kind = oneOf(b.kind, ["praise", "prayer", "word"], "Kind");
  const body = text(b.body, 2000, { required: true, name: "Post" });
  const r = await db(env).prepare("UPDATE posts SET kind = ?, body = ? WHERE id = ? AND member_id = ?").bind(kind, body, id, member.id).run();
  if (!r.meta.changes) throw new HttpError(404, "Not found");
  return json({ ok: true });
});
