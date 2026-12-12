// GET /api/admin/invite — the invite link, if on.
// POST /api/admin/invite {action: "new" | "off"} — make a new link (the old one stops working) or turn it off.
// Anyone who signs in through the link is approved straight away.
import { json, randomToken } from "../../../lib/auth.js";
import { db, inviteCode } from "../../../lib/members.js";
import { route, readJson, oneOf } from "../../../lib/api.js";

const shape = (request, code) => ({
  enabled: !!code,
  link: code ? `${new URL(request.url).origin}/community?invite=${code}` : null,
});

export const onRequestGet = route(async ({ request, env }) => json(shape(request, await inviteCode(env))), { admin: true });

export const onRequestPost = route(async ({ request, env }) => {
  const action = oneOf((await readJson(request)).action, ["new", "off"], "Action");
  const DB = db(env);
  if (action === "off") {
    await DB.prepare("DELETE FROM settings WHERE key = 'invite_code'").run();
    return json(shape(request, null));
  }
  const code = randomToken(18);
  await DB.prepare("INSERT INTO settings (key, value) VALUES ('invite_code', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
    .bind(code).run();
  return json(shape(request, code));
}, { admin: true });
