// GET /auth/callback — Google sends the partner back here after they choose an account.
import {
  config, ConfigError, configErrorResponse, unsign, sign, getCookie, cookie, clearCookie,
  redirect, verifyIdToken, normalizeEmail,
  OAUTH_COOKIE, SESSION_COOKIE, SESSION_TTL_SECONDS,
} from "../../lib/auth.js";
import { resolveSignIn } from "../../lib/members.js";

const back = (status) => `/community?signin=${status}`;

export async function onRequestGet({ request, env }) {
  let cfg;
  try { cfg = config(env); } catch (e) { if (e instanceof ConfigError) return configErrorResponse(e); throw e; }

  const url = new URL(request.url);
  const clearPending = clearCookie(OAUTH_COOKIE, "/auth");

  // The person pressed "Cancel" on Google's screen, or Google reported an error.
  if (url.searchParams.get("error")) return redirect(back("cancelled"), [clearPending]);

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const pending = await unsign(getCookie(request, OAUTH_COOKIE), cfg.sessionSecret);
  if (!code || !state || !pending || pending.t !== "oauth" || pending.state !== state) {
    return new Response("This sign-in link has expired or was already used. Please go back and sign in again.", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearPending },
    });
  }

  let claims;
  try {
    const tokenRes = await fetch(cfg.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: `${url.origin}/auth/callback`,
        code_verifier: pending.verifier,
      }),
    });
    if (!tokenRes.ok) throw new Error(`token endpoint answered ${tokenRes.status}`);
    const tokens = await tokenRes.json();
    claims = await verifyIdToken(tokens.id_token, { clientId: cfg.clientId, jwksUrl: cfg.jwksUrl, nonce: pending.nonce });
  } catch (e) {
    console.error("Google sign-in failed:", e.message);
    return redirect(back("error"), [clearPending]);
  }

  const email = normalizeEmail(claims.email);
  const fullName = String(claims.name || claims.given_name || "").slice(0, 80);
  let status;
  try {
    status = await resolveSignIn(env, { email, name: fullName, invite: pending.invite || null, ref: pending.ref || null });
  } catch (e) {
    if (e instanceof ConfigError) return configErrorResponse(e);
    throw e;
  }
  if (status !== "approved") {
    // Signed in with Google, but not an approved partner (yet). No session is created.
    // New people are saved as a "pending" request that the admin can approve.
    const msg = status === "pending" ? "pending" : "not-approved";
    return redirect(back(msg), [clearPending, clearCookie(SESSION_COOKIE)]);
  }

  const now = Math.floor(Date.now() / 1000);
  const session = await sign(
    {
      t: "session",
      sub: claims.sub,
      email,
      name: String(claims.given_name || claims.name || email.split("@")[0]).slice(0, 80),
      picture: claims.picture || null,
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    },
    cfg.sessionSecret,
  );
  return redirect(back("welcome"), [clearPending, cookie(SESSION_COOKIE, session, { maxAge: SESSION_TTL_SECONDS })]);
}
