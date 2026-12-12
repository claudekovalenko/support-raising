// POST /api/community/posts {kind, body} — share with the other partners.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route, readJson, text, oneOf } from "../../../../lib/api.js";

export const onRequestPost = route(async ({ request, env, member }) => {
  const b = await readJson(request);
  const kind = oneOf(b.kind, ["praise", "prayer", "word"], "Kind");
  const body = text(b.body, 2000, { required: true, name: "Post" });
  const r = await db(env).prepare("INSERT INTO posts (member_id, kind, body) VALUES (?, ?, ?)").bind(member.id, kind, body).run();
  return json({ ok: true, id: r.meta.last_row_id }, 201);
});
