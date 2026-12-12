// Every /api request that changes something must come from this site's own pages
// (on top of the SameSite=Lax session cookie), so other sites can't post on a partner's behalf.
export async function onRequest({ request, next }) {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) {
      return new Response(JSON.stringify({ error: "bad_origin" }), {
        status: 403,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
      });
    }
  }
  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-store");
  out.headers.set("x-content-type-options", "nosniff");
  return out;
}
