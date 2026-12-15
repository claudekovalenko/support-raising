// Small helpers shared by /account and /admin. All text is inserted with textContent.
window.App = (function () {
  async function api(method, path, body) {
    const opts = { method, credentials: "same-origin", headers: { accept: "application/json" } };
    if (body !== undefined) {
      opts.headers["content-type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      const err = new Error((data && data.error) || "Something went wrong");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function el(tag, attrs, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, "");
      else e.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  }

  function date(d) {
    if (!d) return "";
    const t = new Date(String(d).length === 10 ? d + "T12:00:00" : d);
    return isNaN(t) ? d : t.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }

  const STATUS = { praying: "Praying over it", confirmed: "Confirmed", acting: "Acting on it", "set-aside": "Set aside" };

  // Reads a form into a plain object (checkboxes become true/false).
  function formData(form) {
    const out = {};
    for (const f of form.elements) {
      if (!f.name) continue;
      out[f.name] = f.type === "checkbox" ? f.checked : f.value;
    }
    return out;
  }

  function fill(form, data) {
    for (const f of form.elements) {
      if (!f.name || !(f.name in data)) continue;
      if (f.type === "checkbox") f.checked = !!data[f.name];
      else f.value = data[f.name] ?? "";
    }
  }

  // Sends a form; shows a short status line; returns the response or null.
  async function submit(form, method, path, { done = "Saved.", reset = false } = {}) {
    const status = form.querySelector(".status");
    const button = form.querySelector("button[type=submit]");
    if (button) button.disabled = true;
    if (status) status.textContent = "Saving…";
    try {
      const r = await api(method, path, formData(form));
      if (status) status.textContent = done;
      if (reset) form.reset();
      return r;
    } catch (e) {
      if (status) status.textContent = e.message;
      return null;
    } finally {
      if (button) button.disabled = false;
    }
  }

  return { api, el, date, STATUS, formData, fill, submit };
})();

// Installable app: register the service worker (it never caches partner data).
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
