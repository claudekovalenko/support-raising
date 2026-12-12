// GET /api/admin/community — every post and reply, hidden ones too, with full names and emails.
import { json } from "../../../../lib/auth.js";
import { db } from "../../../../lib/members.js";
import { route } from "../../../../lib/api.js";

export const onRequestGet = route(async ({ env }) => {
  const DB = db(env);
  const [posts, replies] = await DB.batch([
    DB.prepare(
      `SELECT p.id, p.kind, p.body, p.hidden, p.created_at, m.name, m.email,
         (SELECT COUNT(*) FROM post_prayers x WHERE x.post_id = p.id) AS praying
       FROM posts p JOIN members m ON m.id = p.member_id ORDER BY p.id DESC LIMIT 200`,
    ),
    DB.prepare(
      `SELECT r.id, r.post_id, r.body, r.hidden, r.created_at, m.name, m.email
       FROM post_replies r JOIN members m ON m.id = r.member_id ORDER BY r.id`,
    ),
  ]);
  return json({
    posts: posts.results.map((p) => ({ ...p, replies: replies.results.filter((r) => r.post_id === p.id) })),
  });
}, { admin: true });
