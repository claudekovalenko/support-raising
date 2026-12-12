// GET or POST /auth/logout — sign out and return to the partner section.
import { clearCookie, redirect, SESSION_COOKIE, OAUTH_COOKIE } from "../../lib/auth.js";

export function onRequest({ request }) {
  if (!["GET", "POST"].includes(request.method)) return new Response(null, { status: 405 });
  return redirect("/?signin=signed-out#partners", [clearCookie(SESSION_COOKIE), clearCookie(OAUTH_COOKIE, "/auth")]);
}
