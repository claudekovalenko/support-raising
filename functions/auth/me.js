// GET /auth/me — the signed-in partner, or 401.
import { json } from "../../lib/auth.js";
import { route } from "../../lib/api.js";

export const onRequestGet = route(async ({ member }) =>
  json({ member: { email: member.email, name: member.name, isAdmin: member.isAdmin } }),
);
