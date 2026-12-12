// GET /api/updates — partner-only updates. The content never reaches the browser
// unless the request carries a valid session for an approved member.
import { currentMember, json, ConfigError, configErrorResponse } from "../../lib/auth.js";
import updates from "../../content/updates.js";

export async function onRequestGet({ request, env }) {
  try {
    const member = await currentMember(request, env);
    if (!member) return json({ error: "not_signed_in" }, 401);
    const sorted = [...updates].sort((a, b) => (a.date < b.date ? 1 : -1));
    return json({ member: { name: member.name }, updates: sorted });
  } catch (e) {
    if (e instanceof ConfigError) return configErrorResponse(e);
    throw e;
  }
}
