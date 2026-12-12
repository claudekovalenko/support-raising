// Shared helpers for the partner sign-in (Cloudflare Pages Functions).
// Everything here runs on the server; nothing in this file is sent to the browser.

export const SESSION_COOKIE = "ikm_session";
export const OAUTH_COOKIE = "ikm_oauth";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // two weeks
export const OAUTH_TTL_SECONDS = 60 * 10; // ten minutes to finish signing in
export const SCOPES = "openid email profile";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------- config ----------

// The Google endpoints can be pointed at a mock server for automated tests.
// In production leave GOOGLE_AUTH_URL / GOOGLE_TOKEN_URL / GOOGLE_JWKS_URL unset.
export function config(env) {
  const missing = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SESSION_SECRET"].filter((k) => !env[k]);
  if (missing.length) throw new ConfigError(`Missing setting(s): ${missing.join(", ")}`);
  if (String(env.SESSION_SECRET).length < 32) throw new ConfigError("SESSION_SECRET must be at least 32 characters");
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    sessionSecret: env.SESSION_SECRET,
    authUrl: env.GOOGLE_AUTH_URL || GOOGLE_AUTH_URL,
    tokenUrl: env.GOOGLE_TOKEN_URL || GOOGLE_TOKEN_URL,
    jwksUrl: env.GOOGLE_JWKS_URL || GOOGLE_JWKS_URL,
  };
}

export class ConfigError extends Error {}

export function configErrorResponse(err) {
  console.error("Partner sign-in is not configured:", err.message);
  return new Response("Partner sign-in is not set up yet.", {
    status: 500,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

// ---------- encoding ----------

export function b64url(bytes) {
  let s = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function pkceChallenge(verifier) {
  return b64url(await crypto.subtle.digest("SHA-256", enc.encode(verifier)));
}

// ---------- signed values (HMAC-SHA256) ----------

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function sign(payload, secret) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}

// Returns the payload, or null if the value is missing, tampered with or expired.
export async function unsign(value, secret) {
  if (!value || typeof value !== "string") return null;
  const [body, sig, extra] = value.split(".");
  if (!body || !sig || extra !== undefined) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), b64urlDecode(sig), enc.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(dec.decode(b64urlDecode(body)));
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// ---------- cookies ----------

export function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export function cookie(name, value, { maxAge, path = "/" } = {}) {
  const parts = [`${name}=${value}`, `Path=${path}`, "HttpOnly", "Secure", "SameSite=Lax"];
  if (maxAge !== undefined) parts.push(`Max-Age=${maxAge}`);
  return parts.join("; ");
}

export function clearCookie(name, path = "/") {
  return cookie(name, "", { maxAge: 0, path });
}

// ---------- members ----------

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

// A member is anyone whose email is in MEMBER_EMAILS (comma, space or newline separated)
// or, if a KV namespace is bound as MEMBERS, has a key equal to their email.
export async function isMember(env, email) {
  const e = normalizeEmail(email);
  if (!e) return false;
  const list = String(env.MEMBER_EMAILS || "")
    .split(/[\s,;]+/)
    .map(normalizeEmail)
    .filter(Boolean);
  if (list.includes(e)) return true;
  if (env.MEMBERS && typeof env.MEMBERS.get === "function") {
    return (await env.MEMBERS.get(e)) !== null;
  }
  return false;
}

// The signed-in member for this request, or null. The allow-list is checked on every
// request, so removing someone from MEMBER_EMAILS / KV takes effect immediately.
export async function currentMember(request, env) {
  const cfg = config(env);
  const session = await unsign(getCookie(request, SESSION_COOKIE), cfg.sessionSecret);
  if (!session || session.t !== "session") return null;
  if (!(await isMember(env, session.email))) return null;
  return { email: session.email, name: session.name, picture: session.picture || null };
}

// ---------- Google ID token verification ----------

let jwksCache = { url: null, keys: null, at: 0 };

async function getJwks(url, { refresh = false } = {}) {
  const fresh = jwksCache.url === url && Date.now() - jwksCache.at < 60 * 60 * 1000;
  if (fresh && !refresh) return jwksCache.keys;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load Google signing keys (${res.status})`);
  const { keys } = await res.json();
  jwksCache = { url, keys, at: Date.now() };
  return keys;
}

export async function verifyIdToken(idToken, { clientId, jwksUrl, nonce }) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) throw new Error("ID token is malformed");
  const [h, p, s] = parts;
  const header = JSON.parse(dec.decode(b64urlDecode(h)));
  if (header.alg !== "RS256") throw new Error("ID token uses an unexpected algorithm");

  let keys = await getJwks(jwksUrl);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getJwks(jwksUrl, { refresh: true }); // Google rotates keys
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error("ID token was signed with an unknown key");

  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlDecode(s), enc.encode(`${h}.${p}`));
  if (!valid) throw new Error("ID token signature is invalid");

  const claims = JSON.parse(dec.decode(b64urlDecode(p)));
  const now = Math.floor(Date.now() / 1000);
  if (!GOOGLE_ISSUERS.includes(claims.iss)) throw new Error("ID token issuer is wrong");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw new Error("ID token audience is wrong");
  if (typeof claims.exp !== "number" || claims.exp < now - 60) throw new Error("ID token has expired");
  if (typeof claims.iat === "number" && claims.iat > now + 300) throw new Error("ID token is from the future");
  if (!nonce || claims.nonce !== nonce) throw new Error("ID token nonce does not match");
  if (!claims.email || !(claims.email_verified === true || claims.email_verified === "true")) {
    throw new Error("Google account email is not verified");
  }
  return claims;
}

// ---------- responses ----------

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders },
  });
}

export function redirect(location, cookies = []) {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
}
