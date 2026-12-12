// A tiny stand-in for Google's OAuth/OpenID endpoints, used only by the automated tests.
// It implements /authorize, /token (checking client secret, redirect URI and PKCE) and
// /jwks, and signs ID tokens with a throwaway RSA key generated at start-up.
import http from "node:http";
import crypto from "node:crypto";

export const CLIENT_ID = "test-client-id.apps.googleusercontent.com";
export const CLIENT_SECRET = "test-client-secret";

const b64url = (buf) => Buffer.from(buf).toString("base64url");

export function startMockGoogle(port = 0) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const kid = "test-key-1";
  const jwk = { ...publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" };
  const codes = new Map();
  const tokenRequests = [];
  let nextUser = {};

  function idToken(claims) {
    const header = b64url(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
    const payload = b64url(JSON.stringify(claims));
    const sig = crypto.sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey);
    return `${header}.${payload}.${b64url(sig)}`;
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://mock");
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { "content-type": "application/json", ...headers });
      res.end(typeof body === "string" ? body : JSON.stringify(body));
    };

    // Test-only control: choose who "signs in" next when a real browser can't add query params.
    if (url.pathname === "/_test/login-as") {
      nextUser = { email: url.searchParams.get("email"), name: url.searchParams.get("name") || "Test Partner" };
      return send(200, { ok: true });
    }

    if (url.pathname === "/authorize") {
      // The test adds test_email / test_name / test_tamper to choose who "signs in".
      const p = url.searchParams;
      const code = crypto.randomBytes(16).toString("hex");
      codes.set(code, {
        clientId: p.get("client_id"),
        redirectUri: p.get("redirect_uri"),
        challenge: p.get("code_challenge"),
        nonce: p.get("nonce"),
        email: p.get("test_email") || nextUser.email || "partner@example.com",
        name: p.get("test_name") || nextUser.name || "Test Partner",
        tamper: p.get("test_tamper") || "",
      });
      const back = new URL(p.get("redirect_uri"));
      back.searchParams.set("code", code);
      back.searchParams.set("state", p.get("state"));
      return send(302, "", { location: back.toString() });
    }

    if (url.pathname === "/token" && req.method === "POST") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const form = new URLSearchParams(raw);
      tokenRequests.push(Object.fromEntries(form));
      const entry = codes.get(form.get("code"));
      codes.delete(form.get("code")); // codes are single use
      if (!entry) return send(400, { error: "invalid_grant" });
      if (form.get("grant_type") !== "authorization_code") return send(400, { error: "unsupported_grant_type" });
      if (form.get("client_id") !== CLIENT_ID || form.get("client_secret") !== CLIENT_SECRET) {
        return send(401, { error: "invalid_client" });
      }
      if (form.get("redirect_uri") !== entry.redirectUri) return send(400, { error: "redirect_uri_mismatch" });
      const challenge = b64url(crypto.createHash("sha256").update(form.get("code_verifier") || "").digest());
      if (challenge !== entry.challenge) return send(400, { error: "invalid_grant", error_description: "PKCE" });

      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: "https://accounts.google.com",
        aud: entry.tamper === "aud" ? "someone-else" : CLIENT_ID,
        sub: crypto.createHash("sha256").update(entry.email).digest("hex").slice(0, 21),
        email: entry.email,
        email_verified: entry.tamper !== "unverified",
        name: entry.name,
        given_name: entry.name.split(" ")[0],
        iat: now,
        exp: now + 3600,
        nonce: entry.tamper === "nonce" ? "wrong-nonce" : entry.nonce,
      };
      let token = idToken(claims);
      if (entry.tamper === "signature") token = token.slice(0, -4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA");
      return send(200, { access_token: "mock-access", token_type: "Bearer", expires_in: 3600, id_token: token });
    }

    if (url.pathname === "/jwks") return send(200, { keys: [jwk] });
    send(404, { error: "not_found" });
  });

  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      resolve({ base, server, tokenRequests, close: () => new Promise((r) => server.close(r)) });
    });
  });
}
