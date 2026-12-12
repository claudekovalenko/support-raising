// Who is a partner, backed by the D1 database (binding DB).
//
// - ADMIN_EMAILS (secret): always approved, and can open /admin.
// - MEMBER_EMAILS (secret, optional): approved automatically the first time they sign in.
//   After that the database decides, so you can manage everyone from /admin.
// - Anyone else who signs in with Google becomes a "pending" request you can approve.
import { normalizeEmail, emailList, readSession, ConfigError } from "./auth.js";

export function db(env) {
  if (!env.DB) throw new ConfigError("The D1 database binding DB is missing");
  return env.DB;
}

export function isAdminEmail(env, email) {
  return emailList(env.ADMIN_EMAILS).includes(normalizeEmail(email));
}

const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// The admin's invite link code, or null when the invite link is turned off.
export async function inviteCode(env) {
  const row = await db(env).prepare("SELECT value FROM settings WHERE key = 'invite_code'").first();
  return row && row.value ? row.value : null;
}

// Called after Google sign-in. Returns "approved", "pending" or "declined".
// invite: the code from the admin's invite link (auto-approves new and pending people).
// ref: the id of the partner who shared "invite a friend" (recorded; still needs approval).
export async function resolveSignIn(env, { email, name, invite = null, ref = null }) {
  const DB = db(env);
  email = normalizeEmail(email);
  const admin = isAdminEmail(env, email);
  const code = invite ? await inviteCode(env) : null;
  const validInvite = !!(invite && code && invite === code);
  let inviter = null;
  if (ref) {
    const r = await DB.prepare("SELECT id FROM members WHERE id = ? AND status = 'approved'").bind(Number(ref)).first();
    inviter = r ? r.id : null;
  }
  const row = await DB.prepare("SELECT id, status, name, invited_by FROM members WHERE email = ?").bind(email).first();

  if (!row) {
    let status = "pending";
    let via = inviter ? "friend" : "request";
    if (admin) { status = "approved"; via = "admin"; }
    else if (emailList(env.MEMBER_EMAILS).includes(email)) { status = "approved"; via = "list"; }
    else if (validInvite) { status = "approved"; via = "invite-link"; }
    await DB.prepare(
      "INSERT INTO members (email, name, status, approved_at, last_sign_in_at, invited_by, joined_via) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(email, name || "", status, status === "approved" ? now() : null, now(), inviter, via).run();
    return status;
  }

  let status = row.status;
  if (status !== "approved" && (admin || (validInvite && status === "pending"))) {
    // Admins are always let in. A valid invite link lets in someone who was waiting,
    // but never overrides a decline.
    status = "approved";
    await DB.prepare("UPDATE members SET status = 'approved', approved_at = ?, joined_via = CASE WHEN ? THEN 'invite-link' ELSE joined_via END WHERE id = ?")
      .bind(now(), validInvite && !admin ? 1 : 0, row.id).run();
  }
  await DB.prepare(
    `UPDATE members SET last_sign_in_at = ?, name = CASE WHEN name = '' THEN ? ELSE name END,
       invited_by = COALESCE(invited_by, ?) WHERE id = ?`,
  ).bind(now(), name || "", row.status === "approved" ? null : inviter, row.id).run();
  return status;
}

// The signed-in, approved partner for this request, or null. Checked against the
// database every time, so approving, declining or removing someone takes effect at once.
export async function currentMember(request, env) {
  const session = await readSession(request, env);
  if (!session) return null;
  const row = await db(env)
    .prepare("SELECT id, email, name, status FROM members WHERE email = ?")
    .bind(normalizeEmail(session.email))
    .first();
  if (!row || row.status !== "approved") return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name || session.name || row.email.split("@")[0],
    isAdmin: isAdminEmail(env, row.email),
  };
}
