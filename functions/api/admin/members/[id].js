// PUT /api/admin/members/:id — approve/decline and edit a partner. DELETE removes them and their data.
import { json } from "../../../../lib/auth.js";
import { db, isAdminEmail } from "../../../../lib/members.js";
import { route, readJson, text, flag, amount, oneOf, idParam, HttpError, stamp } from "../../../../lib/api.js";

async function load(env, params) {
  const row = await db(env).prepare("SELECT * FROM members WHERE id = ?").bind(idParam(params)).first();
  if (!row) throw new HttpError(404, "Not found");
  return row;
}

export const onRequestPut = route(async ({ request, env, params }) => {
  const row = await load(env, params);
  const b = await readJson(request);
  const m = { ...row, ...b };
  const status = oneOf(m.status, ["approved", "pending", "declined"], "Status");
  if (status !== "approved" && isAdminEmail(env, row.email)) throw new HttpError(400, "Admins are always approved (see ADMIN_EMAILS)");
  await db(env).prepare(
    `UPDATE members SET status = ?, name = ?, phone = ?, pray = ?, give_monthly = ?, monthly_amount = ?, give_one_time = ?,
       church = ?, hear_email = ?, hear_text = ?, hear_signal = ?, notes = ?, updated_at = ?,
       approved_at = CASE WHEN ? = 'approved' THEN COALESCE(approved_at, ?) ELSE approved_at END
     WHERE id = ?`,
  ).bind(
    status, text(m.name, 80, { name: "Name" }), text(m.phone, 30, { name: "Phone" }), flag(m.pray), flag(m.give_monthly),
    flag(m.give_monthly) ? amount(m.monthly_amount) : null, flag(m.give_one_time), text(m.church, 120, { name: "Church" }),
    flag(m.hear_email), flag(m.hear_text), flag(m.hear_signal), text(m.notes, 4000, { name: "Notes" }), stamp(),
    status, stamp(), row.id,
  ).run();
  return json({ member: await load(env, params) });
}, { admin: true });

export const onRequestDelete = route(async ({ env, params }) => {
  const row = await load(env, params);
  if (isAdminEmail(env, row.email)) throw new HttpError(400, "Remove this email from ADMIN_EMAILS first");
  await db(env).batch([
    db(env).prepare("DELETE FROM leading_prayers WHERE member_id = ?").bind(row.id),
    db(env).prepare("DELETE FROM leading_responses WHERE member_id = ?").bind(row.id),
    db(env).prepare("DELETE FROM prayer_requests WHERE member_id = ?").bind(row.id),
    db(env).prepare("DELETE FROM post_prayers WHERE member_id = ? OR post_id IN (SELECT id FROM posts WHERE member_id = ?)").bind(row.id, row.id),
    db(env).prepare("DELETE FROM post_replies WHERE member_id = ? OR post_id IN (SELECT id FROM posts WHERE member_id = ?)").bind(row.id, row.id),
    db(env).prepare("DELETE FROM posts WHERE member_id = ?").bind(row.id),
    db(env).prepare("UPDATE members SET invited_by = NULL WHERE invited_by = ?").bind(row.id),
    db(env).prepare("DELETE FROM members WHERE id = ?").bind(row.id),
  ]);
  return json({ ok: true });
}, { admin: true });
