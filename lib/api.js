// Small helpers shared by the JSON API functions.
import { json, ConfigError, configErrorResponse } from "./auth.js";
import { currentMember } from "./members.js";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wraps a handler: requires an approved partner (and an admin when admin: true),
// and turns errors into JSON responses.
export function route(fn, { admin = false } = {}) {
  return async (ctx) => {
    try {
      const member = await currentMember(ctx.request, ctx.env);
      if (!member) return json({ error: "not_signed_in" }, 401);
      if (admin && !member.isAdmin) return json({ error: "forbidden" }, 403);
      return await fn({ ...ctx, member });
    } catch (e) {
      if (e instanceof ConfigError) return configErrorResponse(e);
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "server_error" }, 500);
    }
  };
}

export async function readJson(request) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) {
    throw new HttpError(415, "Send JSON");
  }
  const text = await request.text();
  if (text.length > 50_000) throw new HttpError(413, "Too long");
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
}

// ---- field validation ----

export function text(value, max, { required = false, name = "field" } = {}) {
  const s = String(value ?? "").replace(/\r\n/g, "\n").trim();
  if (required && !s) throw new HttpError(400, `${name} is required`);
  if (s.length > max) throw new HttpError(400, `${name} is too long (max ${max})`);
  return s;
}

export const flag = (value) => (value === true || value === 1 || value === "1" || value === "on" ? 1 : 0);

export function amount(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) throw new HttpError(400, "Amount must be a whole number of dollars");
  return n;
}

export function oneOf(value, options, name) {
  if (!options.includes(value)) throw new HttpError(400, `${name} must be one of: ${options.join(", ")}`);
  return value;
}

export function dateString(value) {
  const s = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw new HttpError(400, "Date must be YYYY-MM-DD");
  return s;
}

export function idParam(params) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, "Not found");
  return id;
}

export const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// Shapes for the browser.
export const paragraphs = (s) => String(s || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const lines = (s) => String(s || "").split("\n").map((l) => l.trim()).filter(Boolean);

// How partners appear to one another: first name and last initial ("Anna P."), never email.
export function displayName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "A partner";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}
