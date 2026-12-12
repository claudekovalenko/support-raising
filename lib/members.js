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

// Called after Google sign-in. Returns "approved", "pending" or "declined".
export async function resolveSignIn(env, { email, name }) {
  const DB = db(env);
  email = normalizeEmail(email);
  const admin = isAdminEmail(env, email);
  const row = await DB.prepare("SELECT id, status, name FROM members WHERE email = ?").bind(email).first();

  if (!row) {
    const status = admin || emailList(env.MEMBER_EMAILS).includes(email) ? "approved" : "pending";
    await DB.prepare(
      "INSERT INTO members (email, name, status, approved_at, last_sign_in_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(email, name || "", status, status === "approved" ? now() : null, now()).run();
    return status;
  }

  let status = row.status;
  if (admin && status !== "approved") {
    status = "approved";
    await DB.prepare("UPDATE members SET status = 'approved', approved_at = ? WHERE id = ?").bind(now(), row.id).run();
  }
  await DB.prepare("UPDATE members SET last_sign_in_at = ?, name = CASE WHEN name = '' THEN ? ELSE name END WHERE id = ?")
    .bind(now(), name || "", row.id)
    .run();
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
