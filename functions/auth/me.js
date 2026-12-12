// GET /auth/me — the signed-in partner, or 401.
import { currentMember, json, ConfigError, configErrorResponse } from "../../lib/auth.js";

export async function onRequestGet({ request, env }) {
  try {
    const member = await currentMember(request, env);
    if (!member) return json({ error: "not_signed_in" }, 401);
    return json({ member });
  } catch (e) {
    if (e instanceof ConfigError) return configErrorResponse(e);
    throw e;
  }
}
