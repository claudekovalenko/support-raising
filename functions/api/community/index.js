// GET /api/community — the partners' shared feed (praise, prayer needs, things sensed in
// prayer), who's praying, replies, and the partners who chose to be listed. Partners only.
import { json } from "../../../lib/auth.js";
import { db, isAdminEmail } from "../../../lib/members.js";
import { route, displayName } from "../../../lib/api.js";

export const onRequestGet = route(async ({ env, member }) => {
  const DB = db(env);
  const [posts, replies, people] = await DB.batch([
    DB.prepare(
      `SELECT p.id, p.kind, p.body, p.created_at, p.member_id, m.name, m.email,
         (SELECT COUNT(*) FROM post_prayers x WHERE x.post_id = p.id) AS praying,
         EXISTS (SELECT 1 FROM post_prayers x WHERE x.post_id = p.id AND x.member_id = ?) AS i_am_praying
       FROM posts p JOIN members m ON m.id = p.member_id
       WHERE p.hidden = 0 AND m.status = 'approved' ORDER BY p.id DESC LIMIT 100`,
    ).bind(member.id),
    DB.prepare(
      `SELECT r.id, r.post_id, r.body, r.created_at, r.member_id, m.name, m.email
       FROM post_replies r JOIN members m ON m.id = r.member_id
       WHERE r.hidden = 0 AND m.status = 'approved'
         AND r.post_id IN (SELECT id FROM posts WHERE hidden = 0 ORDER BY id DESC LIMIT 100)
       ORDER BY r.id`,
    ),
    DB.prepare(
      `SELECT name, about FROM members WHERE status = 'approved' AND show_in_community = 1 ORDER BY lower(name)`,
    ),
  ]);
  return json({
    posts: posts.results.map((p) => ({
      id: p.id,
      kind: p.kind,
      body: p.body,
      name: displayName(p.name),
      leader: isAdminEmail(env, p.email),
      date: p.created_at,
      mine: p.member_id === member.id,
      praying: p.praying,
      iAmPraying: !!p.i_am_praying,
      replies: replies.results
        .filter((r) => r.post_id === p.id)
        .map((r) => ({ id: r.id, name: displayName(r.name), leader: isAdminEmail(env, r.email), body: r.body, date: r.created_at, mine: r.member_id === member.id })),
    })),
    partners: people.results.map((p) => ({ name: displayName(p.name), about: p.about })),
  });
});
