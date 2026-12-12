// GET/PUT /api/account — a partner's own details: how they partner and how to reach them.
import { json } from "../../lib/auth.js";
import { db } from "../../lib/members.js";
import { route, readJson, text, flag, amount, stamp } from "../../lib/api.js";

const FIELDS = "id, email, name, phone, pray, give_monthly, monthly_amount, give_one_time, church, hear_email, hear_text, hear_signal, show_in_community, about, created_at";

export const onRequestGet = route(async ({ env, member }) => {
  const account = await db(env).prepare(`SELECT ${FIELDS} FROM members WHERE id = ?`).bind(member.id).first();
  return json({ account: { ...account, isAdmin: member.isAdmin } });
});

export const onRequestPut = route(async ({ request, env, member }) => {
  const b = await readJson(request);
  const v = {
    name: text(b.name, 80, { required: true, name: "Name" }),
    phone: text(b.phone, 30, { name: "Phone" }),
    pray: flag(b.pray),
    give_monthly: flag(b.give_monthly),
    monthly_amount: flag(b.give_monthly) ? amount(b.monthly_amount) : null,
    give_one_time: flag(b.give_one_time),
    church: text(b.church, 120, { name: "Church" }),
    hear_email: flag(b.hear_email),
    hear_text: flag(b.hear_text),
    hear_signal: flag(b.hear_signal),
    show_in_community: flag(b.show_in_community),
    about: text(b.about, 120, { name: "About you" }),
  };
  await db(env)
    .prepare(
      `UPDATE members SET name = ?, phone = ?, pray = ?, give_monthly = ?, monthly_amount = ?, give_one_time = ?,
       church = ?, hear_email = ?, hear_text = ?, hear_signal = ?, show_in_community = ?, about = ?, updated_at = ? WHERE id = ?`,
    )
    .bind(v.name, v.phone, v.pray, v.give_monthly, v.monthly_amount, v.give_one_time, v.church,
      v.hear_email, v.hear_text, v.hear_signal, v.show_in_community, v.about, stamp(), member.id)
    .run();
  const account = await db(env).prepare(`SELECT ${FIELDS} FROM members WHERE id = ?`).bind(member.id).first();
  return json({ account: { ...account, isAdmin: member.isAdmin } });
});
