// GET /api/updates — published updates, partners only.
import { json } from "../../lib/auth.js";
import { db } from "../../lib/members.js";
import { route, paragraphs, lines } from "../../lib/api.js";

export const onRequestGet = route(async ({ env, member }) => {
  const { results } = await db(env)
    .prepare("SELECT id, date, title, body, prayer FROM updates WHERE published = 1 ORDER BY date DESC, id DESC LIMIT 50")
    .all();
  return json({
    member: { name: member.name, isAdmin: member.isAdmin },
    updates: results.map((u) => ({ id: u.id, date: u.date, title: u.title, body: paragraphs(u.body), prayer: lines(u.prayer) })),
  });
});
