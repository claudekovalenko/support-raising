// GET /api/leadings — ideas from prayer that I've shared with partners, with how many
// are praying and what partners have sensed in response. Partners only.
import { json } from "../../../lib/auth.js";
import { db } from "../../../lib/members.js";
import { route, paragraphs, displayName } from "../../../lib/api.js";

export const onRequestGet = route(async ({ env, member }) => {
  const DB = db(env);
  const { results: leadings } = await DB.prepare(
    `SELECT l.id, l.title, l.sensed, l.scripture, l.status, l.created_at, l.updated_at,
       (SELECT COUNT(*) FROM leading_prayers p WHERE p.leading_id = l.id) AS praying,
       EXISTS (SELECT 1 FROM leading_prayers p WHERE p.leading_id = l.id AND p.member_id = ?) AS i_am_praying
     FROM leadings l WHERE l.shared = 1 ORDER BY CASE l.status WHEN 'set-aside' THEN 1 ELSE 0 END, l.updated_at DESC, l.id DESC LIMIT 50`,
  ).bind(member.id).all();
  const { results: responses } = await DB.prepare(
    `SELECT r.id, r.leading_id, r.body, r.created_at, r.member_id, m.name
     FROM leading_responses r JOIN members m ON m.id = r.member_id JOIN leadings l ON l.id = r.leading_id
     WHERE r.hidden = 0 AND l.shared = 1 AND m.status = 'approved' ORDER BY r.id`,
  ).all();
  const { results: notes } = await DB.prepare(
    "SELECT n.id, n.leading_id, n.body, n.created_at FROM leading_notes n JOIN leadings l ON l.id = n.leading_id WHERE l.shared = 1 ORDER BY n.id",
  ).all();
  return json({
    leadings: leadings.map((l) => ({
      notes: notes.filter((n) => n.leading_id === l.id).map((n) => ({ id: n.id, body: n.body, date: n.created_at.slice(0, 10) })),
      id: l.id,
      title: l.title,
      sensed: paragraphs(l.sensed),
      scripture: l.scripture,
      status: l.status,
      date: l.created_at.slice(0, 10),
      updated: l.updated_at.slice(0, 10),
      praying: l.praying,
      iAmPraying: !!l.i_am_praying,
      responses: responses
        .filter((r) => r.leading_id === l.id)
        .map((r) => ({ id: r.id, name: displayName(r.name), body: r.body, date: r.created_at.slice(0, 10), mine: r.member_id === member.id })),
    })),
  });
});
