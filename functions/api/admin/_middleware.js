// Everything under /api/admin is for admins only. Each route also checks this itself;
// this middleware is a second lock so a new route can't forget.
import { json, ConfigError, configErrorResponse } from "../../../lib/auth.js";
import { currentMember } from "../../../lib/members.js";

export async function onRequest({ request, env, next }) {
  try {
    const member = await currentMember(request, env);
    if (!member) return json({ error: "not_signed_in" }, 401);
    if (!member.isAdmin) return json({ error: "forbidden" }, 403);
  } catch (e) {
    if (e instanceof ConfigError) return configErrorResponse(e);
    throw e;
  }
  return next();
}
