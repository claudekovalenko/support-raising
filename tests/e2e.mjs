// End-to-end test of partner sign-in: runs `wrangler pages dev` against a mock Google
// and walks through login, callback, cookies, /auth/me, /api/updates and logout.
// Run with: npm test
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import assert from "node:assert/strict";
import { startMockGoogle, CLIENT_ID, CLIENT_SECRET } from "./mock-google.mjs";

const MEMBER = "partner@example.com";
const MEMBER_UPPER = "Second.Partner@Example.com";
const OUTSIDER = "not-yet@example.com";
const ADMIN = "owner@example.com";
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
  ADMIN_EMAILS: ADMIN,
  GOOGLE_AUTH_URL: `${google.base}/authorize`,
  GOOGLE_TOKEN_URL: `${google.base}/token`,
  GOOGLE_JWKS_URL: `${google.base}/jwks`,
};

// A fresh local database for every run.
const persist = fs.mkdtempSync(path.join(os.tmpdir(), "support-raising-test-"));
execFileSync("npx", ["wrangler", "d1", "migrations", "apply", "DB", "--local", "--persist-to", persist], {
  env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" },
  stdio: "pipe",
});

const args = ["wrangler", "pages", "dev", "--persist-to", persist, "--port", String(port), "--ip", "127.0.0.1", "--show-interactive-dev-session=false"];
for (const [k, v] of Object.entries(bindings)) args.push("--binding", `${k}=${v}`);
const wrangler = spawn("npx", args, {
  env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1", NO_COLOR: "1" },
  stdio: ["ignore", "pipe", "pipe"],
  detached: true, // own process group, so shutdown stops wrangler and workerd too
});
let log = "";
wrangler.stdout.on("data", (d) => (log += d));
wrangler.stderr.on("data", (d) => (log += d));

async function shutdown(code) {
  try {
    process.kill(-wrangler.pid, "SIGTERM");
  } catch {}
  await google.close();
  fs.rmSync(persist, { recursive: true, force: true });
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

// JSON API call. Changes carry this site's Origin, as a browser would send.
async function call(method, p, { cookie, body, origin = site } = {}) {
  const headers = { accept: "application/json" };
  if (cookie) headers.cookie = cookie;
  if (method !== "GET" && origin) headers.origin = origin;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(new URL(p, site), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

// Signs in and returns a cookie header value (or null if no session was given).
async function sessionFor(email, name, loginQuery = "") {
  const login = await get("/auth/login" + loginQuery);
  const pending = setCookies(login).ikm_oauth;
  const to = new URL(login.headers.get("location"));
  to.searchParams.set("test_email", email);
  if (name) to.searchParams.set("test_name", name);
  const authorize = await fetch(to, { redirect: "manual" });
  const cb = new URL(authorize.headers.get("location"));
  const callback = await get(cb.pathname + cb.search, { cookie: `ikm_oauth=${pending.value}` });
  const c = setCookies(callback).ikm_session;
  return { location: callback.headers.get("location"), cookie: c?.value ? `ikm_session=${c.value}` : null };
}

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
    assert.equal(callback.headers.get("location"), "/community?signin=welcome");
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
    assert.equal(member.name, "Test Partner");
    assert.equal(member.isAdmin, false);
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
    assert.equal(callback.headers.get("location"), "/community?signin=welcome");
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

  await test("a new person's sign-in becomes a pending request with no session", async () => {
    const { callback } = await signIn(OUTSIDER);
    assert.equal(callback.status, 302);
    assert.equal(callback.headers.get("location"), "/community?signin=pending");
    const c = setCookies(callback).ikm_session;
    assert.ok(!c || c.value === "", "no session for non-members");
    assert.equal((await get("/auth/me", { cookie: c ? `ikm_session=${c.value}` : "" })).status, 401);
    const html = await (await get("/community")).text();
    assert.match(html, /I've got your request to join/);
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
      assert.equal(callback.headers.get("location"), "/community?signin=error", tamper);
      assert.ok(!setCookies(callback).ikm_session?.value, `no session with tampered ${tamper}`);
    }
  });

  await test("a cancelled Google sign-in returns to the page", async () => {
    const r = await get("/auth/callback?error=access_denied&state=x");
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "/community?signin=cancelled");
  });

  // ---------- backend: admin, partner home, from prayer ----------
  const admin = await sessionFor(ADMIN, "Ivan Owner");
  const partner = { cookie: session };

  await test("ADMIN_EMAILS can open the admin API; partners and signed-out visitors cannot", async () => {
    assert.equal(admin.location, "/community?signin=welcome");
    const me = await call("GET", "/auth/me", { cookie: admin.cookie });
    assert.equal(me.data.member.isAdmin, true);
    for (const p of ["/api/admin/overview", "/api/admin/members", "/api/admin/updates", "/api/admin/leadings", "/api/admin/prayer"]) {
      assert.equal((await call("GET", p, { cookie: admin.cookie })).status, 200, p);
      assert.equal((await call("GET", p, partner)).status, 403, p);
      assert.equal((await call("GET", p)).status, 401, p);
    }
    assert.equal((await call("POST", "/api/admin/members", { ...partner, body: { email: "x@example.com" } })).status, 403);
  });

  await test("changes from another site (wrong or missing Origin) are refused", async () => {
    const body = { name: "Hacked" };
    assert.equal((await call("PUT", "/api/account", { ...partner, body, origin: "https://evil.example" })).status, 403);
    assert.equal((await call("PUT", "/api/account", { ...partner, body, origin: null })).status, 403);
  });

  await test("admin sees the pending request and approves it; the person can then sign in", async () => {
    const { data } = await call("GET", "/api/admin/members", { cookie: admin.cookie });
    const req = data.members.find((m) => m.email === OUTSIDER);
    assert.equal(req.status, "pending");
    const again = await sessionFor(OUTSIDER);
    assert.equal(again.location, "/community?signin=pending", "still pending until approved");
    assert.equal((await call("PUT", `/api/admin/members/${req.id}`, { cookie: admin.cookie, body: { status: "approved" } })).status, 200);
    const now = await sessionFor(OUTSIDER);
    assert.equal(now.location, "/community?signin=welcome");
    assert.equal((await call("GET", "/api/updates", { cookie: now.cookie })).status, 200);
  });

  await test("declining or removing a partner cuts off an existing session immediately", async () => {
    const s = await sessionFor("third@example.com");
    assert.equal(s.cookie, null);
    const { data } = await call("GET", "/api/admin/members", { cookie: admin.cookie });
    const m = data.members.find((x) => x.email === "third@example.com");
    await call("PUT", `/api/admin/members/${m.id}`, { cookie: admin.cookie, body: { status: "approved" } });
    const live = await sessionFor("third@example.com");
    assert.equal((await call("GET", "/api/updates", { cookie: live.cookie })).status, 200);
    await call("PUT", `/api/admin/members/${m.id}`, { cookie: admin.cookie, body: { status: "declined" } });
    assert.equal((await call("GET", "/api/updates", { cookie: live.cookie })).status, 401);
    assert.equal((await sessionFor("third@example.com")).location, "/community?signin=not-approved");
    assert.equal((await call("DELETE", `/api/admin/members/${m.id}`, { cookie: admin.cookie })).status, 200);
    assert.equal((await call("GET", "/auth/me", { cookie: live.cookie })).status, 401);
  });

  await test("admin can add a partner by email before they ever sign in", async () => {
    const r = await call("POST", "/api/admin/members", { cookie: admin.cookie, body: { email: "Added@Example.com", name: "Added Person" } });
    assert.equal(r.status, 201);
    assert.equal((await sessionFor("added@example.com")).location, "/community?signin=welcome");
    const bad = await call("POST", "/api/admin/members", { cookie: admin.cookie, body: { email: "not an email" } });
    assert.equal(bad.status, 400);
  });

  await test("admins can't be declined or removed from the admin page", async () => {
    const { data } = await call("GET", "/api/admin/members", { cookie: admin.cookie });
    const me = data.members.find((m) => m.email === ADMIN);
    assert.equal((await call("PUT", `/api/admin/members/${me.id}`, { cookie: admin.cookie, body: { status: "declined" } })).status, 400);
    assert.equal((await call("DELETE", `/api/admin/members/${me.id}`, { cookie: admin.cookie })).status, 400);
  });

  await test("a partner can read and update their own details, but not their status or private notes", async () => {
    const before = await call("GET", "/api/account", partner);
    assert.equal(before.status, 200);
    assert.equal(before.data.account.email, MEMBER);
    assert.ok(!("notes" in before.data.account) && !("status" in before.data.account));
    const body = { name: "Test Partner", phone: "555-0100", pray: true, give_monthly: true, monthly_amount: "50", give_one_time: false, church: "Grace Church", hear_email: true, hear_text: true, hear_signal: false, status: "declined", notes: "x" };
    const r = await call("PUT", "/api/account", { ...partner, body });
    assert.equal(r.status, 200);
    assert.equal(r.data.account.monthly_amount, 50);
    assert.equal(r.data.account.pray, 1);
    assert.equal((await call("GET", "/api/updates", partner)).status, 200, "still approved");
    assert.equal((await call("PUT", "/api/account", { ...partner, body: { ...body, name: "" } })).status, 400);
    assert.equal((await call("PUT", "/api/account", { ...partner, body: { ...body, monthly_amount: "lots" } })).status, 400);
    const o = await call("GET", "/api/admin/overview", { cookie: admin.cookie });
    assert.equal(o.data.overview.monthly_total, 50);
  });

  await test("prayer requests go to the admin only", async () => {
    assert.equal((await call("POST", "/api/prayer", { ...partner, body: { body: "Pray for my family." } })).status, 201);
    assert.equal((await call("POST", "/api/prayer", { ...partner, body: { body: " " } })).status, 400);
    const mine = await call("GET", "/api/prayer", partner);
    assert.equal(mine.data.requests.length, 1);
    const all = await call("GET", "/api/admin/prayer", { cookie: admin.cookie });
    const r = all.data.requests.find((x) => x.body === "Pray for my family.");
    assert.equal(r.email, MEMBER);
    assert.equal((await call("PUT", `/api/admin/prayer/${r.id}`, { cookie: admin.cookie, body: { status: "prayed" } })).status, 200);
  });

  await test("updates: drafts stay hidden from partners until published", async () => {
    const c = await call("POST", "/api/admin/updates", { cookie: admin.cookie, body: { date: "2026-12-20", title: "Draft news", body: "One.\n\nTwo.", prayer: "A\nB", published: false } });
    assert.equal(c.status, 201);
    let list = (await call("GET", "/api/updates", partner)).data.updates;
    assert.ok(!list.some((u) => u.title === "Draft news"));
    assert.ok(list.some((u) => u.title === "Welcome, partner"), "seeded update is there");
    await call("PUT", `/api/admin/updates/${c.data.id}`, { cookie: admin.cookie, body: { date: "2026-12-20", title: "Draft news", body: "One.\n\nTwo.", prayer: "A\nB", published: true } });
    list = (await call("GET", "/api/updates", partner)).data.updates;
    assert.deepEqual(list[0], { id: c.data.id, date: "2026-12-20", title: "Draft news", body: ["One.", "Two."], prayer: ["A", "B"] });
    assert.equal((await call("DELETE", `/api/admin/updates/${c.data.id}`, { cookie: admin.cookie })).status, 200);
    assert.equal((await call("POST", "/api/admin/updates", { cookie: admin.cookie, body: { date: "soon", title: "x" } })).status, 400);
  });

  await test("from prayer: private until shared, then partners pray and respond together", async () => {
    const c = await call("POST", "/api/admin/leadings", { cookie: admin.cookie, body: { title: "Night of prayer", sensed: "A night of prayer with churches.", scripture: "Acts 2:42", status: "praying", shared: false } });
    assert.equal(c.status, 201);
    const id = c.data.id;
    assert.equal((await call("GET", "/api/leadings", partner)).data.leadings.length, 0, "private by default");
    assert.equal((await call("POST", `/api/leadings/${id}/pray`, partner)).status, 404);
    await call("PUT", `/api/admin/leadings/${id}`, { cookie: admin.cookie, body: { title: "Night of prayer", sensed: "A night of prayer with churches.", scripture: "Acts 2:42", status: "confirmed", shared: true } });

    assert.equal((await call("POST", `/api/leadings/${id}/pray`, partner)).status, 200);
    assert.equal((await call("POST", `/api/leadings/${id}/pray`, partner)).status, 200, "praying twice counts once");
    const r = await call("POST", `/api/leadings/${id}/responses`, { ...partner, body: { body: "Isaiah 56:7 came to mind." } });
    assert.equal(r.status, 201);

    const other = await sessionFor(MEMBER_UPPER, "Second Partner");
    let l = (await call("GET", "/api/leadings", { cookie: other.cookie })).data.leadings[0];
    assert.equal(l.title, "Night of prayer");
    assert.equal(l.status, "confirmed");
    assert.equal(l.praying, 1);
    assert.equal(l.iAmPraying, false);
    assert.equal(l.responses[0].name, "Test P.", "first name and last initial only");
    assert.equal(l.responses[0].mine, false);
    assert.ok(!("email" in l.responses[0]), "partners don't see each other's emails");
    assert.equal((await call("DELETE", `/api/responses/${r.data.id}`, { cookie: other.cookie })).status, 404, "can't remove someone else's");

    await call("PUT", `/api/admin/responses/${r.data.id}`, { cookie: admin.cookie, body: { hidden: true } });
    l = (await call("GET", "/api/leadings", { cookie: other.cookie })).data.leadings[0];
    assert.equal(l.responses.length, 0, "hidden responses disappear for partners");
    const adminView = (await call("GET", "/api/admin/leadings", { cookie: admin.cookie })).data.leadings.find((x) => x.id === id);
    assert.equal(adminView.responses[0].hidden, 1);
    assert.equal(adminView.praying, 1);

    assert.equal((await call("DELETE", `/api/leadings/${id}/pray`, partner)).status, 200);
    assert.equal((await call("DELETE", `/api/responses/${r.data.id}`, partner)).status, 200);
    assert.equal((await call("POST", "/api/admin/leadings", { cookie: admin.cookie, body: { title: "x", status: "maybe" } })).status, 400);
  });

  await test("from prayer: progress notes show partners how an idea is unfolding", async () => {
    const c = await call("POST", "/api/admin/leadings", { cookie: admin.cookie, body: { title: "Bible study downtown", sensed: "A weekly study.", status: "praying", shared: true } });
    const id = c.data.id;
    assert.equal((await call("POST", `/api/admin/leadings/${id}/notes`, partner)).status, 403, "partners can't add notes");
    const n = await call("POST", `/api/admin/leadings/${id}/notes`, { cookie: admin.cookie, body: { body: "Talked with two pastors; both encouraged it." } });
    assert.equal(n.status, 201);
    let l = (await call("GET", "/api/leadings", partner)).data.leadings.find((x) => x.id === id);
    assert.equal(l.notes.length, 1);
    assert.equal(l.notes[0].body, "Talked with two pastors; both encouraged it.");
    assert.equal((await call("DELETE", `/api/admin/notes/${n.data.id}`, { cookie: admin.cookie })).status, 200);
    l = (await call("GET", "/api/leadings", partner)).data.leadings.find((x) => x.id === id);
    assert.equal(l.notes.length, 0);
  });

  await test("community: partners share, pray for one another and reply", async () => {
    const other = await sessionFor(MEMBER_UPPER, "Second Partner");
    const acct = (await call("GET", "/api/account", { cookie: other.cookie })).data.account;
    await call("PUT", "/api/account", { cookie: other.cookie, body: { ...acct, name: "Second Partner" } });
    const p = await call("POST", "/api/community/posts", { ...partner, body: { kind: "prayer", body: "Job interview Tuesday." } });
    assert.equal(p.status, 201);
    assert.equal((await call("POST", "/api/community/posts", { ...partner, body: { kind: "gossip", body: "x" } })).status, 400);
    assert.equal((await call("POST", "/api/community/posts", { ...partner, body: { kind: "praise", body: "" } })).status, 400);

    assert.equal((await call("POST", `/api/community/posts/${p.data.id}/pray`, { cookie: other.cookie })).status, 200);
    const r = await call("POST", `/api/community/posts/${p.data.id}/replies`, { cookie: other.cookie, body: { body: "Praying for favor!" } });
    assert.equal(r.status, 201);

    const feed = (await call("GET", "/api/community", partner)).data;
    const post = feed.posts.find((x) => x.id === p.data.id);
    assert.equal(post.name, "Test P.", "first name and last initial");
    assert.equal(post.mine, true);
    assert.equal(post.praying, 1);
    assert.equal(post.replies[0].name, "Second P.");
    assert.ok(!JSON.stringify(feed).includes("@example.com"), "no emails in the community feed");

    // Admin posts are marked as Ivan's.
    const a = await call("POST", "/api/community/posts", { cookie: admin.cookie, body: { kind: "praise", body: "We found a venue!" } });
    const feed2 = (await call("GET", "/api/community", { cookie: other.cookie })).data;
    assert.equal(feed2.posts.find((x) => x.id === a.data.id).leader, true);
    assert.equal(feed2.posts.find((x) => x.id === p.data.id).leader, false);
  });

  await test("community: you can edit or delete only your own posts and replies", async () => {
    const other = await sessionFor(MEMBER_UPPER, "Second Partner");
    const p = await call("POST", "/api/community/posts", { ...partner, body: { kind: "praise", body: "Typo hree." } });
    assert.equal((await call("PUT", `/api/community/posts/${p.data.id}`, { cookie: other.cookie, body: { kind: "praise", body: "Hijack" } })).status, 404);
    assert.equal((await call("PUT", `/api/community/posts/${p.data.id}`, { ...partner, body: { kind: "praise", body: "Typo here." } })).status, 200);
    const r = await call("POST", `/api/community/posts/${p.data.id}/replies`, { cookie: other.cookie, body: { body: "Amen" } });
    assert.equal((await call("DELETE", `/api/community/replies/${r.data.id}`, partner)).status, 404);
    assert.equal((await call("DELETE", `/api/community/posts/${p.data.id}`, { cookie: other.cookie })).status, 404);
    const feed = (await call("GET", "/api/community", partner)).data;
    assert.equal(feed.posts.find((x) => x.id === p.data.id).body, "Typo here.");
    assert.equal((await call("DELETE", `/api/community/replies/${r.data.id}`, { cookie: other.cookie })).status, 200);
    assert.equal((await call("DELETE", `/api/community/posts/${p.data.id}`, partner)).status, 200);
  });

  await test("community: the admin can hide posts and replies from partners, or delete them", async () => {
    const p = await call("POST", "/api/community/posts", { ...partner, body: { kind: "word", body: "Something to hide." } });
    const r = await call("POST", `/api/community/posts/${p.data.id}/replies`, { ...partner, body: { body: "A reply to hide." } });
    assert.equal((await call("PUT", `/api/admin/community/posts/${p.data.id}`, partner)).status, 403);
    assert.equal((await call("PUT", `/api/admin/community/replies/${r.data.id}`, { cookie: admin.cookie, body: { hidden: true } })).status, 200);
    let feed = (await call("GET", "/api/community", partner)).data;
    assert.equal(feed.posts.find((x) => x.id === p.data.id).replies.length, 0);
    assert.equal((await call("PUT", `/api/admin/community/posts/${p.data.id}`, { cookie: admin.cookie, body: { hidden: true } })).status, 200);
    feed = (await call("GET", "/api/community", partner)).data;
    assert.ok(!feed.posts.some((x) => x.id === p.data.id), "hidden post is gone for partners");
    assert.equal((await call("POST", `/api/community/posts/${p.data.id}/pray`, partner)).status, 404);
    const adminView = (await call("GET", "/api/admin/community", { cookie: admin.cookie })).data.posts.find((x) => x.id === p.data.id);
    assert.equal(adminView.hidden, 1);
    assert.equal(adminView.email, MEMBER);
    assert.equal((await call("DELETE", `/api/community/posts/${p.data.id}`, { cookie: admin.cookie })).status, 200);
  });

  await test("community: only partners who opt in are listed, with their short line", async () => {
    let people = (await call("GET", "/api/community", partner)).data.partners;
    assert.equal(people.length, 0, "nobody is listed by default");
    const acct = (await call("GET", "/api/account", partner)).data.account;
    const r = await call("PUT", "/api/account", { ...partner, body: { ...acct, show_in_community: true, about: "Pasadena · praying for students" } });
    assert.equal(r.status, 200);
    people = (await call("GET", "/api/community", partner)).data.partners;
    assert.deepEqual(people, [{ name: "Test P.", about: "Pasadena · praying for students" }]);
    const o = await call("GET", "/api/admin/overview", { cookie: admin.cookie });
    assert.equal(o.data.overview.listed, 1);
  });

  await test("partner home and admin pages are served without any partner data in them", async () => {
    for (const p of ["/community", "/admin"]) {
      const r = await get(p);
      assert.equal(r.status, 200, p);
      const html = await r.text();
      assert.doesNotMatch(html, /Welcome, partner|Night of prayer|@example\.com/);
    }
  });

  await test("growing: the admin's invite link lets people straight in; turning it off stops it", async () => {
    assert.equal((await call("GET", "/api/admin/invite", partner)).status, 403);
    let inv = await call("GET", "/api/admin/invite", { cookie: admin.cookie });
    assert.equal(inv.data.enabled, false);
    inv = await call("POST", "/api/admin/invite", { cookie: admin.cookie, body: { action: "new" } });
    assert.equal(inv.data.enabled, true);
    const code = new URL(inv.data.link).searchParams.get("invite");
    assert.equal(new URL(inv.data.link).pathname, "/community");

    const a = await sessionFor("invited.one@example.com", "Invited One", `?invite=${code}`);
    assert.equal(a.location, "/community?signin=welcome", "invite link approves new people");
    assert.equal((await call("GET", "/api/updates", { cookie: a.cookie })).status, 200);

    const bad = await sessionFor("guesser@example.com", "Guesser", "?invite=not-the-real-code-123456");
    assert.equal(bad.location, "/community?signin=pending", "a wrong code is just a normal request");

    // A pending person who later uses the link is let in; a declined one is not.
    assert.equal((await sessionFor("guesser@example.com", "Guesser", `?invite=${code}`)).location, "/community?signin=welcome");
    const members = (await call("GET", "/api/admin/members", { cookie: admin.cookie })).data.members;
    const declined = await sessionFor("declined.one@example.com", "Declined One");
    const d = (await call("GET", "/api/admin/members", { cookie: admin.cookie })).data.members.find((m) => m.email === "declined.one@example.com");
    await call("PUT", `/api/admin/members/${d.id}`, { cookie: admin.cookie, body: { status: "declined" } });
    assert.equal((await sessionFor("declined.one@example.com", "Declined One", `?invite=${code}`)).location, "/community?signin=not-approved");
    assert.equal(members.find((m) => m.email === "invited.one@example.com").joined_via, "invite-link");

    // New link: the old one stops working. Off: no link at all.
    const inv2 = await call("POST", "/api/admin/invite", { cookie: admin.cookie, body: { action: "new" } });
    assert.notEqual(new URL(inv2.data.link).searchParams.get("invite"), code);
    assert.equal((await sessionFor("late@example.com", "Late", `?invite=${code}`)).location, "/community?signin=pending");
    const off = await call("POST", "/api/admin/invite", { cookie: admin.cookie, body: { action: "off" } });
    assert.equal(off.data.enabled, false);
    const code2 = new URL(inv2.data.link).searchParams.get("invite");
    assert.equal((await sessionFor("later@example.com", "Later", `?invite=${code2}`)).location, "/community?signin=pending");
    const o = await call("GET", "/api/admin/overview", { cookie: admin.cookie });
    assert.ok(o.data.overview.joined_month >= 3);
  });

  await test("growing: a partner's invite-a-friend link records who invited them; you still approve", async () => {
    const me = (await call("GET", "/api/account", partner)).data.account;
    const f = await sessionFor("friend.of.test@example.com", "Friend Person", `?ref=${me.id}`);
    assert.equal(f.location, "/community?signin=pending", "friends still need approval");
    let list = (await call("GET", "/api/admin/members", { cookie: admin.cookie })).data.members;
    const friend = list.find((m) => m.email === "friend.of.test@example.com");
    assert.equal(friend.invited_by, me.id);
    assert.equal(friend.joined_via, "friend");
    assert.equal(friend.invited_by_name, "Test Partner");
    assert.equal(list.find((m) => m.id === me.id).invited_count, 1);
    // A ref that isn't an approved partner is ignored.
    await sessionFor("random.ref@example.com", "Random", "?ref=999999");
    list = (await call("GET", "/api/admin/members", { cookie: admin.cookie })).data.members;
    assert.equal(list.find((m) => m.email === "random.ref@example.com").invited_by, null);
    // Junk in the login query is dropped, not passed to Google.
    const login = await get("/auth/login?ref=abc&invite=%3Cscript%3E");
    assert.equal(login.status, 302);
    assert.ok(!login.headers.get("location").includes("script"));
  });

  await test("every script and stylesheet the pages load exists", async () => {
    for (const page of ["/", "/community", "/admin"]) {
      const html = await (await get(page)).text();
      const refs = [...html.matchAll(/<(?:script[^>]+src|link[^>]+rel="(?:stylesheet|manifest|icon)"[^>]+href)="(\/[^"]+)"/g)].map((m) => m[1]);
      for (const ref of refs) {
        const r = await get(ref);
        assert.equal(r.status, 200, `${page} loads ${ref}`);
        const type = r.headers.get("content-type") || "";
        if (ref.endsWith(".js")) assert.match(type, /javascript/, `${ref} is served as JavaScript`);
        if (ref.endsWith(".css")) assert.match(type, /css/, `${ref} is served as CSS`);
        await r.arrayBuffer();
      }
    }
  });

  await test("the old /account address redirects to /community", async () => {
    const r = await get("/account");
    assert.ok([301, 302, 308].includes(r.status));
    assert.match(r.headers.get("location"), /\/community$/);
  });

  await test("installable app: manifest, icons, screenshots and service worker are all served", async () => {
    const mr = await get("/manifest.webmanifest");
    assert.equal(mr.status, 200);
    const m = await mr.json();
    assert.match(m.start_url, /^\/community/);
    assert.equal(m.display, "standalone");
    assert.ok(m.name && m.short_name && m.theme_color && m.background_color);
    const sizes = m.icons.filter((i) => i.type === "image/png").map((i) => i.sizes);
    assert.ok(sizes.includes("192x192") && sizes.includes("512x512"), "192 and 512 PNG icons");
    assert.ok(m.icons.some((i) => i.purpose === "maskable"), "a maskable icon for Android");
    for (const f of [...m.icons, ...m.screenshots]) {
      const r = await get(f.src);
      assert.equal(r.status, 200, f.src);
      const buf = Buffer.from(await r.arrayBuffer());
      if (f.type === "image/png") {
        assert.equal(buf.subarray(1, 4).toString(), "PNG", `${f.src} is a PNG`);
        const [w, h] = f.sizes.split("x").map(Number);
        assert.equal(buf.readUInt32BE(16), w, `${f.src} width`);
        assert.equal(buf.readUInt32BE(20), h, `${f.src} height`);
      }
    }
    const touch = await get("/apple-touch-icon.png");
    assert.equal(touch.status, 200);
    await touch.arrayBuffer();
    for (const page of ["/", "/community", "/admin"]) {
      const html = await (await get(page)).text();
      assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/, `${page} links the manifest`);
      assert.match(html, /apple-touch-icon/, `${page} has an iPhone icon`);
    }
    const sw = await get("/sw.js");
    assert.equal(sw.status, 200);
    assert.match(sw.headers.get("content-type") || "", /javascript/);
    const code = await sw.text();
    assert.match(code, /startsWith\("\/api\/"\)[^\n]*\/auth\/[^\n]*return/, "service worker skips /api and /auth");
    const off = await get("/offline");
    assert.equal(off.status, 200, "the offline page is served at /offline without a redirect");
    assert.match(await off.text(), /You're <em>offline<\/em>/);
  });

  await test("logout clears the session cookie", async () => {
    const r = await get("/auth/logout", { cookie: session });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "/community?signin=signed-out");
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
