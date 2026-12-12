// End-to-end test of partner sign-in: runs `wrangler pages dev` against a mock Google
// and walks through login, callback, cookies, /auth/me, /api/updates and logout.
// Run with: npm test
import { spawn } from "node:child_process";
import net from "node:net";
import assert from "node:assert/strict";
import { startMockGoogle, CLIENT_ID, CLIENT_SECRET } from "./mock-google.mjs";

const MEMBER = "partner@example.com";
const MEMBER_UPPER = "Second.Partner@Example.com";
const OUTSIDER = "not-yet@example.com";
const SESSION_SECRET = "test-session-secret-that-is-long-enough-0123456789";

const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const google = await startMockGoogle();
const port = await freePort();
const site = `http://localhost:${port}`;

const bindings = {
  GOOGLE_CLIENT_ID: CLIENT_ID,
  GOOGLE_CLIENT_SECRET: CLIENT_SECRET,
  SESSION_SECRET,
  MEMBER_EMAILS: `${MEMBER}, second.partner@example.com`,
  GOOGLE_AUTH_URL: `${google.base}/authorize`,
  GOOGLE_TOKEN_URL: `${google.base}/token`,
  GOOGLE_JWKS_URL: `${google.base}/jwks`,
};

const args = ["wrangler", "pages", "dev", "--port", String(port), "--ip", "127.0.0.1", "--show-interactive-dev-session=false"];
for (const [k, v] of Object.entries(bindings)) args.push("--binding", `${k}=${v}`);
const wrangler = spawn("npx", args, {
  env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", NO_COLOR: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
wrangler.stdout.on("data", (d) => (log += d));
wrangler.stderr.on("data", (d) => (log += d));

async function shutdown(code) {
  wrangler.kill("SIGTERM");
  await google.close();
  process.exit(code);
}

async function waitForServer() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (wrangler.exitCode !== null) throw new Error(`wrangler exited early:\n${log}`);
    try {
      const r = await fetch(`${site}/`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`wrangler did not start in time:\n${log}`);
}

// ---------- tiny helpers ----------

const get = (path, { cookie, base = site } = {}) =>
  fetch(new URL(path, base), { redirect: "manual", headers: cookie ? { cookie } : {} });

function setCookies(res) {
  const out = {};
  for (const c of res.headers.getSetCookie()) {
    const [pair, ...attrs] = c.split(";").map((s) => s.trim());
    const i = pair.indexOf("=");
    out[pair.slice(0, i)] = { value: pair.slice(i + 1), attrs: attrs.map((a) => a.toLowerCase()), raw: c };
  }
  return out;
}

// Runs the whole Google round trip and returns the callback response.
async function signIn(email, { tamper } = {}) {
  const login = await get("/auth/login");
  assert.equal(login.status, 302, "login redirects");
  const pending = setCookies(login).ikm_oauth;
  assert.ok(pending, "login sets the pending-sign-in cookie");
  const to = new URL(login.headers.get("location"));
  to.searchParams.set("test_email", email);
  if (tamper) to.searchParams.set("test_tamper", tamper);
  const authorize = await fetch(to, { redirect: "manual" });
  const callbackUrl = new URL(authorize.headers.get("location"));
  const callback = await get(callbackUrl.pathname + callbackUrl.search, { cookie: `ikm_oauth=${pending.value}` });
  return { login, to, pending, callback, callbackUrl };
}

// ---------- tests ----------

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push([true, name]);
    console.log(`  ok   ${name}`);
  } catch (e) {
    results.push([false, name]);
    console.log(`  FAIL ${name}\n       ${e.message}`);
  }
}

try {
  await waitForServer();
  console.log(`wrangler pages dev is up at ${site}; mock Google at ${google.base}\n`);
  let session;

  await test("public page is served and has the sign-in button but no partner updates", async () => {
    const html = await (await get("/")).text();
    assert.match(html, /Sign in with Google/);
    assert.match(html, /href="\/auth\/login"/);
    assert.doesNotMatch(html, /Welcome, partner/, "update content must not be in the static page");
  });

  await test("server-only files are not served publicly", async () => {
    for (const p of ["/content/updates.js", "/lib/auth.js", "/PLAN.md", "/wrangler.toml"]) {
      const r = await get(p);
      const body = await r.text();
      assert.ok(!body.includes("Welcome, partner") && !body.includes("SESSION_SECRET"), `${p} leaked`);
    }
  });

  await test("/auth/me and /api/updates return 401 when signed out", async () => {
    const me = await get("/auth/me");
    assert.equal(me.status, 401);
    const up = await get("/api/updates");
    assert.equal(up.status, 401);
    assert.doesNotMatch(await up.text(), /Welcome, partner/);
  });

  await test("/auth/login redirects to Google with state, nonce, PKCE and only openid email profile", async () => {
    const login = await get("/auth/login");
    assert.equal(login.status, 302);
    const to = new URL(login.headers.get("location"));
    assert.equal(`${to.origin}${to.pathname}`, `${google.base}/authorize`);
    const p = to.searchParams;
    assert.equal(p.get("client_id"), CLIENT_ID);
    assert.equal(p.get("redirect_uri"), `${site}/auth/callback`);
    assert.equal(p.get("response_type"), "code");
    assert.equal(p.get("scope"), "openid email profile");
    assert.equal(p.get("code_challenge_method"), "S256");
    assert.ok(p.get("code_challenge")?.length >= 43, "code_challenge present");
    assert.ok(p.get("state")?.length >= 32, "state present");
    assert.ok(p.get("nonce")?.length >= 32, "nonce present");
    assert.ok(!p.get("client_secret"), "secret never sent to the browser");
    const c = setCookies(login).ikm_oauth;
    for (const a of ["httponly", "secure", "samesite=lax", "path=/auth"]) assert.ok(c.attrs.includes(a), `oauth cookie ${a}`);
  });

  await test("callback exchanges the code (with secret + PKCE verifier) and sets a secure session cookie", async () => {
    const before = google.tokenRequests.length;
    const { callback } = await signIn(MEMBER);
    assert.equal(callback.status, 302);
    assert.equal(callback.headers.get("location"), "/?signin=welcome#partners");
    const tr = google.tokenRequests[before];
    assert.equal(tr.client_secret, CLIENT_SECRET);
    assert.ok(tr.code_verifier?.length >= 43);
    const c = setCookies(callback).ikm_session;
    assert.ok(c?.value, "session cookie set");
    for (const a of ["httponly", "secure", "samesite=lax", "path=/"]) assert.ok(c.attrs.includes(a), `session cookie ${a}`);
    assert.ok(c.attrs.some((a) => a.startsWith("max-age=") && Number(a.slice(8)) > 0), "session cookie has max-age");
    session = `ikm_session=${c.value}`;
  });

  await test("/auth/me returns the signed-in member", async () => {
    const me = await get("/auth/me", { cookie: session });
    assert.equal(me.status, 200);
    const { member } = await me.json();
    assert.equal(member.email, MEMBER);
    assert.equal(member.name, "Test");
  });

  await test("/api/updates returns 200 with the gated updates for a member", async () => {
    const up = await get("/api/updates", { cookie: session });
    assert.equal(up.status, 200);
    assert.equal(up.headers.get("cache-control"), "no-store");
    const data = await up.json();
    assert.ok(Array.isArray(data.updates) && data.updates.length > 0);
    assert.ok(data.updates[0].title);
  });

  await test("member emails match case-insensitively", async () => {
    const { callback } = await signIn(MEMBER_UPPER);
    assert.equal(callback.headers.get("location"), "/?signin=welcome#partners");
    const c = setCookies(callback).ikm_session;
    const me = await get("/auth/me", { cookie: `ikm_session=${c.value}` });
    assert.equal((await me.json()).member.email, "second.partner@example.com");
  });

  await test("a tampered session cookie is rejected", async () => {
    const value = session.split("=")[1];
    const [body, sig] = value.split(".");
    const forged = Buffer.from(JSON.stringify({ t: "session", email: MEMBER, name: "x", exp: 9999999999 })).toString("base64url");
    for (const bad of [`${forged}.${sig}`, `${body}.${sig.slice(0, -2)}xx`, "garbage"]) {
      assert.equal((await get("/api/updates", { cookie: `ikm_session=${bad}` })).status, 401);
    }
  });

  await test("non-member is told they are not approved yet and gets no session", async () => {
    const { callback } = await signIn(OUTSIDER);
    assert.equal(callback.status, 302);
    assert.equal(callback.headers.get("location"), "/?signin=not-approved#partners");
    const c = setCookies(callback).ikm_session;
    assert.ok(!c || c.value === "", "no session for non-members");
    assert.equal((await get("/auth/me", { cookie: c ? `ikm_session=${c.value}` : "" })).status, 401);
    const html = await (await get("/")).text();
    assert.match(html, /isn't on the partner list yet/);
  });

  await test("callback rejects a wrong or missing state (CSRF)", async () => {
    const { login } = await (async () => ({ login: await get("/auth/login") }))();
    const pending = setCookies(login).ikm_oauth.value;
    const r1 = await get(`/auth/callback?code=abc&state=not-the-state`, { cookie: `ikm_oauth=${pending}` });
    assert.equal(r1.status, 400);
    const state = new URL(login.headers.get("location")).searchParams.get("state");
    const r2 = await get(`/auth/callback?code=abc&state=${state}`); // no pending cookie
    assert.equal(r2.status, 400);
    assert.ok(!setCookies(r1).ikm_session?.value && !setCookies(r2).ikm_session?.value);
  });

  await test("ID tokens with a bad audience, nonce, signature or unverified email are rejected", async () => {
    for (const tamper of ["aud", "nonce", "signature", "unverified"]) {
      const { callback } = await signIn(MEMBER, { tamper });
      assert.equal(callback.headers.get("location"), "/?signin=error#partners", tamper);
      assert.ok(!setCookies(callback).ikm_session?.value, `no session with tampered ${tamper}`);
    }
  });

  await test("a cancelled Google sign-in returns to the page", async () => {
    const r = await get("/auth/callback?error=access_denied&state=x");
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "/?signin=cancelled#partners");
  });

  await test("logout clears the session cookie", async () => {
    const r = await get("/auth/logout", { cookie: session });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "/?signin=signed-out#partners");
    const c = setCookies(r).ikm_session;
    assert.equal(c.value, "");
    assert.ok(c.attrs.includes("max-age=0"));
    // After logout the browser no longer sends the cookie.
    assert.equal((await get("/auth/me")).status, 401);
    assert.equal((await get("/api/updates")).status, 401);
  });
} catch (e) {
  console.error(e.message);
  await shutdown(1);
}

const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
await shutdown(failed ? 1 : 0);
