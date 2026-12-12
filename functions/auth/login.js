// GET /auth/login — start "Sign in with Google" (authorization code flow with PKCE).
import {
  config, ConfigError, configErrorResponse, randomToken, pkceChallenge, sign,
  cookie, redirect, OAUTH_COOKIE, OAUTH_TTL_SECONDS, SCOPES,
} from "../../lib/auth.js";

export async function onRequestGet({ request, env }) {
  let cfg;
  try { cfg = config(env); } catch (e) { if (e instanceof ConfigError) return configErrorResponse(e); throw e; }

  const reqUrl = new URL(request.url);
  const origin = reqUrl.origin;
  // Optional: ?invite=<code> (the admin's invite link) and ?ref=<partner id> ("invite a friend").
  const invite = /^[A-Za-z0-9_-]{16,64}$/.test(reqUrl.searchParams.get("invite") || "") ? reqUrl.searchParams.get("invite") : null;
  const ref = /^[1-9][0-9]{0,9}$/.test(reqUrl.searchParams.get("ref") || "") ? Number(reqUrl.searchParams.get("ref")) : null;
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken(48);

  // state, nonce and the PKCE verifier live in a short-lived signed, HttpOnly cookie.
  const pending = await sign(
    { t: "oauth", state, nonce, verifier, invite, ref, exp: Math.floor(Date.now() / 1000) + OAUTH_TTL_SECONDS },
    cfg.sessionSecret,
  );

  const url = new URL(cfg.authUrl);
  url.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: `${origin}/auth/callback`,
    response_type: "code",
    scope: SCOPES,
    state,
    nonce,
    code_challenge: await pkceChallenge(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();

  return redirect(url.toString(), [cookie(OAUTH_COOKIE, pending, { maxAge: OAUTH_TTL_SECONDS, path: "/auth" })]);
}
