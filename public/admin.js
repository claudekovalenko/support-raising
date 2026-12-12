(function () {
  const { api, el, date, STATUS, fill, submit } = App;
  const $ = (s) => document.querySelector(s);
  const show = (sel, on) => document.querySelectorAll(sel).forEach((e) => (e.hidden = !on));
  const yes = (v) => (v ? "Yes" : "");

  async function start() {
    try {
      await api("GET", "/api/admin/overview");
    } catch (e) {
      if (e.status === 403) $("[data-gate-msg]").textContent = "You're signed in, but this account isn't an admin.";
      show("[data-gate]", true);
      return;
    }
    show("[data-ok]", true);

    const lf = $("[data-leading-form]");
    lf.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(lf, "POST", "/api/admin/leadings", { done: "Saved.", reset: true })) { $("[data-new-leading]").open = false; refresh(); }
    });
    const af = $("[data-add-form]");
    af.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(af, "POST", "/api/admin/members", { done: "Added. They can sign in now.", reset: true })) refresh();
    });
    wireInvite();
    $("[data-new-update]").replaceChildren(updateForm({ date: new Date().toISOString().slice(0, 10), published: false }));
    refresh();
  }

  function refresh() {
    loadOverview(); loadLeadings(); loadCommunity(); loadInvite(); loadMembers(); loadUpdates(); loadPrayer();
  }

  async function loadOverview() {
    const { overview: o } = await api("GET", "/api/admin/overview");
    const stat = (n, label, small) => el("div", { class: "stat" }, el("b", { class: small ? "small" : "", text: n }), el("span", { text: label }));
    $("[data-stats]").replaceChildren(
      stat(o.partners, "partners"),
      stat(o.joined_month, "joined in the last 30 days"),
      stat(o.pending, "waiting to join"),
      stat(o.praying, "praying regularly"),
      stat(`$${Number(o.monthly_total).toLocaleString()}`, `monthly intentions (${o.monthly})`),
      stat(o.open_leadings, "ideas being prayed over"),
      stat(o.responses_week, "responses to ideas this week"),
      stat(o.posts_week, "community posts this week"),
      stat(o.listed, "listed in the community"),
      stat(o.new_prayer, "new prayer requests"),
      stat(o.last_update ? date(o.last_update) : "None yet", "last update", true),
    );
  }

  // ---------- from prayer ----------
  async function loadLeadings() {
    const { leadings } = await api("GET", "/api/admin/leadings");
    $("[data-leadings]").replaceChildren(
      ...(leadings.length ? leadings.map(leadingCard) : [el("p", { class: "muted", text: "Nothing written down yet." })]),
    );
  }

  function leadingCard(l) {
    const form = el("form", {},
      el("label", {}, "Title", el("input", { type: "text", name: "title", required: true, maxlength: "160" })),
      el("label", {}, "What I sensed", el("textarea", { name: "sensed", maxlength: "20000" })),
      el("label", {}, "Scripture", el("textarea", { name: "scripture", maxlength: "2000", style: "min-height:70px" })),
      el("div", { class: "grid2" },
        el("label", {}, "Where it is", el("select", { name: "status" }, ...Object.entries(STATUS).map(([v, t]) => el("option", { value: v, text: t })))),
        el("label", { class: "check", style: "align-self:end" }, el("input", { type: "checkbox", name: "shared" }), "Shared with partners")),
      el("div", { class: "row" },
        el("button", { class: "btn small", type: "submit", text: "Save" }),
        el("button", { class: "linkish", type: "button", text: "Delete", onclick: async () => {
          if (!confirm("Delete this, with any partner responses?")) return;
          await api("DELETE", `/api/admin/leadings/${l.id}`); refresh();
        } }),
        el("p", { class: "status", role: "status" })),
    );
    fill(form, l);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(form, "PUT", `/api/admin/leadings/${l.id}`)) refresh();
    });

    return el("article", { class: "card" },
      el("div", { class: "meta" }, date(l.created_at), el("span", { class: `badge ${l.status}`, text: STATUS[l.status] }),
        l.shared ? el("span", { class: "badge shared", text: `Shared · ${l.praying} praying` }) : el("span", { class: "badge", text: "Private" })),
      el("h3", { text: l.title }),
      el("p", { style: "margin:8px 0;white-space:pre-wrap", text: l.sensed }),
      l.scripture ? el("p", { class: "scripture", text: l.scripture }) : null,
      l.notes.length ? el("ul", { class: "notes" }, ...l.notes.map((n) =>
        el("li", {}, el("b", {}, `Update · ${date(n.created_at)} `,
          el("button", { class: "linkish", type: "button", text: "Delete", onclick: async () => {
            if (!confirm("Delete this note?")) return;
            await api("DELETE", `/api/admin/notes/${n.id}`); loadLeadings();
          } })), el("p", { text: n.body })))) : null,
      noteForm(l),
      l.responses.length ? el("ul", { class: "responses" }, ...l.responses.map((r) =>
        el("li", { class: r.hidden ? "hidden" : "" },
          el("b", { text: `${r.name || r.email} · ${date(r.created_at)}${r.hidden ? " · hidden" : ""}` }),
          el("button", { class: "linkish", style: "margin-left:10px", type: "button", text: r.hidden ? "Show" : "Hide",
            onclick: async () => { await api("PUT", `/api/admin/responses/${r.id}`, { hidden: !r.hidden }); loadLeadings(); } }),
          el("p", { text: r.body })))) : null,
      el("details", { class: "edit" }, el("summary", { text: "Edit" }), form),
    );
  }

  function noteForm(l) {
    const f = el("form", {},
      el("label", {}, "How is it unfolding?", el("small", { text: l.shared ? "Partners will see this note under the idea." : "Private until you share the idea." }),
        el("textarea", { name: "body", required: true, maxlength: "4000", style: "min-height:70px" })),
      el("div", { class: "row" }, el("button", { class: "btn small", type: "submit", text: "Add note" }), el("p", { class: "status", role: "status" })));
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(f, "POST", `/api/admin/leadings/${l.id}/notes`, { done: "Added.", reset: true })) loadLeadings();
    });
    return el("details", { class: "edit" }, el("summary", { text: "Add a progress note" }), f);
  }

  // ---------- community ----------
  const KIND = { prayer: "Prayer need", praise: "Praise", word: "From the Lord" };
  async function loadCommunity() {
    const { posts } = await api("GET", "/api/admin/community");
    $("[data-community]").replaceChildren(
      ...(posts.length ? posts.map((p) =>
        el("article", { class: "card", style: p.hidden ? "opacity:.6" : "" },
          el("div", { class: "meta" }, el("span", { class: `kind ${p.kind}`, text: KIND[p.kind] }),
            `${p.name || p.email} · ${date(p.created_at)} · ${p.praying} praying`, p.hidden ? el("span", { class: "badge", text: "Hidden" }) : null),
          el("p", { style: "margin:0 0 10px;white-space:pre-wrap", text: p.body }),
          el("div", { class: "row" },
            el("button", { class: "btn small ghost", type: "button", text: p.hidden ? "Show to partners" : "Hide from partners",
              onclick: async () => { await api("PUT", `/api/admin/community/posts/${p.id}`, { hidden: !p.hidden }); loadCommunity(); } }),
            el("button", { class: "linkish", type: "button", text: "Delete", onclick: async () => {
              if (!confirm("Delete this post and its replies?")) return;
              await api("DELETE", `/api/community/posts/${p.id}`); loadCommunity();
            } })),
          p.replies.length ? el("ul", { class: "responses" }, ...p.replies.map((r) =>
            el("li", { class: r.hidden ? "hidden" : "" },
              el("b", { text: `${r.name || r.email} · ${date(r.created_at)}${r.hidden ? " · hidden" : ""}` }),
              el("button", { class: "linkish", style: "margin-left:10px", type: "button", text: r.hidden ? "Show" : "Hide",
                onclick: async () => { await api("PUT", `/api/admin/community/replies/${r.id}`, { hidden: !r.hidden }); loadCommunity(); } }),
              el("p", { text: r.body })))) : null)) :
        [el("p", { class: "muted", text: "Nothing shared yet." })]),
    );
  }

  // ---------- invite link ----------
  function showInvite({ enabled, link }) {
    show("[data-invite-on]", enabled);
    show("[data-invite-off-box]", !enabled);
    $("[data-invite-link]").value = link || "";
  }
  async function loadInvite() {
    showInvite(await api("GET", "/api/admin/invite"));
  }
  async function inviteAction(action, message) {
    try {
      showInvite(await api("POST", "/api/admin/invite", { action }));
      $("[data-invite-status]").textContent = message;
    } catch (e) { $("[data-invite-status]").textContent = e.message; }
  }
  function wireInvite() {
    $("[data-invite-create]").addEventListener("click", () => inviteAction("new", "Invite link created."));
    $("[data-invite-new]").addEventListener("click", () => {
      if (confirm("Make a new link? The current link will stop working.")) inviteAction("new", "New link made. The old one no longer works.");
    });
    $("[data-invite-off]").addEventListener("click", () => {
      if (confirm("Turn the invite link off?")) inviteAction("off", "Invite link turned off.");
    });
    $("[data-invite-copy]").addEventListener("click", async () => {
      const box = $("[data-invite-link]");
      try { await navigator.clipboard.writeText(box.value); $("[data-invite-status]").textContent = "Copied."; }
      catch { box.select(); $("[data-invite-status]").textContent = "Press Ctrl+C (or ⌘C) to copy."; }
    });
  }

  const VIA = { "invite-link": "Invite link", friend: "Invited by a friend", request: "Asked to join", list: "Member list", admin: "Added by you" };
  function joined(m) {
    if (m.invited_by_name || m.invited_by_email) return `Invited by ${m.invited_by_name || m.invited_by_email}`;
    return VIA[m.joined_via] || "";
  }

  // ---------- partners ----------
  async function loadMembers() {
    const { members } = await api("GET", "/api/admin/members");
    const pending = members.filter((m) => m.status === "pending");
    $("[data-pending]").replaceChildren(
      ...(pending.length ? pending.map((m) =>
        el("div", { class: "card row", style: "justify-content:space-between" },
          el("div", {}, el("b", { text: m.name || m.email }), el("div", { class: "muted", style: "font-size:14px", text: `${m.email} · asked ${date(m.created_at)}${m.invited_by_name || m.invited_by_email ? ` · invited by ${m.invited_by_name || m.invited_by_email}` : ""}` })),
          el("div", { class: "row" },
            el("button", { class: "btn small coral", type: "button", text: "Approve", onclick: () => setStatus(m, "approved") }),
            el("button", { class: "btn small ghost", type: "button", text: "Decline", onclick: () => setStatus(m, "declined") })))) :
        [el("p", { class: "muted", text: "No one is waiting." })]),
    );
    $("[data-members]").replaceChildren(...members.filter((m) => m.status !== "pending").map(memberRow));
  }

  async function setStatus(m, status) {
    await api("PUT", `/api/admin/members/${m.id}`, { status });
    refresh();
  }

  function memberRow(m) {
    const ways = [m.pray && "Prays", m.give_monthly && `Monthly${m.monthly_amount ? ` ~$${m.monthly_amount}` : ""}`, m.give_one_time && "One-time", m.church && `Church: ${m.church}`].filter(Boolean);
    const reach = [m.hear_email && "Email", m.hear_text && `Text${m.phone ? ` ${m.phone}` : ""}`, m.hear_signal && "Signal"].filter(Boolean);
    const form = el("form", { style: "margin-top:10px" },
      el("div", { class: "grid2" },
        el("label", {}, "Name", el("input", { type: "text", name: "name", maxlength: "80" })),
        el("label", {}, "Status", el("select", { name: "status" }, el("option", { value: "approved", text: "Approved" }), el("option", { value: "declined", text: "Declined (no access)" })))),
      el("label", {}, "Private notes", el("small", { text: "Only you see these." }), el("textarea", { name: "notes", maxlength: "4000", style: "min-height:70px" })),
      el("div", { class: "row" },
        el("button", { class: "btn small", type: "submit", text: "Save" }),
        el("button", { class: "linkish", type: "button", text: "Remove partner and their data", onclick: async () => {
          if (!confirm(`Remove ${m.email}? Their prayer requests and responses are deleted too.`)) return;
          try { await api("DELETE", `/api/admin/members/${m.id}`); refresh(); } catch (e) { alert(e.message); }
        } }),
        el("p", { class: "status", role: "status" })),
    );
    fill(form, m);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(form, "PUT", `/api/admin/members/${m.id}`)) loadMembers();
    });
    return el("tr", {},
      el("td", {}, el("b", { text: m.name || "(no name yet)" }), el("div", { class: "muted", style: "font-size:14px", text: m.email }),
        m.status !== "approved" ? el("span", { class: `badge ${m.status}`, text: m.status }) : null,
        el("details", { class: "edit" }, el("summary", { text: "Edit" }), form)),
      el("td", { text: ways.join(", ") || "—" }),
      el("td", { text: reach.join(", ") || "—" }),
      el("td", {}, el("div", { text: m.approved_at ? date(m.approved_at) : "" }),
        el("div", { class: "muted", style: "font-size:14px", text: joined(m) + (m.invited_count ? ` · invited ${m.invited_count}` : "") })),
      el("td", { text: m.last_sign_in_at ? date(m.last_sign_in_at) : "Never" }),
      el("td", { text: m.prayer_requests ? `${m.prayer_requests} prayer req.` : "" }),
    );
  }

  // ---------- updates ----------
  function updateForm(u) {
    const form = el("form", {},
      el("div", { class: "grid2" },
        el("label", {}, "Title", el("input", { type: "text", name: "title", required: true, maxlength: "160" })),
        el("label", {}, "Date", el("input", { type: "date", name: "date", required: true }))),
      el("label", {}, "The update", el("small", { text: "Leave a blank line between paragraphs." }), el("textarea", { name: "body", maxlength: "20000", style: "min-height:180px" })),
      el("label", {}, "Prayer requests", el("small", { text: "One per line." }), el("textarea", { name: "prayer", maxlength: "4000", style: "min-height:80px" })),
      el("label", { class: "check" }, el("input", { type: "checkbox", name: "published" }), "Published (partners can read it)"),
      el("div", { class: "row" },
        el("button", { class: "btn small", type: "submit", text: "Save" }),
        u.id ? el("button", { class: "linkish", type: "button", text: "Delete", onclick: async () => {
          if (!confirm("Delete this update?")) return;
          await api("DELETE", `/api/admin/updates/${u.id}`); refresh();
        } }) : null,
        el("p", { class: "status", role: "status" })),
    );
    fill(form, u);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const ok = u.id ? await submit(form, "PUT", `/api/admin/updates/${u.id}`) : await submit(form, "POST", "/api/admin/updates", { reset: true });
      if (ok) refresh();
    });
    return form;
  }

  async function loadUpdates() {
    const { updates } = await api("GET", "/api/admin/updates");
    $("[data-updates]").replaceChildren(...updates.map((u) =>
      el("article", { class: "card" },
        el("div", { class: "meta" }, date(u.date), el("span", { class: `badge ${u.published ? "approved" : "pending"}`, text: u.published ? "Published" : "Draft" })),
        el("h3", { text: u.title }),
        el("details", { class: "edit" }, el("summary", { text: "Edit" }), updateForm(u)))));
  }

  // ---------- prayer requests ----------
  async function loadPrayer() {
    const { requests } = await api("GET", "/api/admin/prayer");
    $("[data-prayer]").replaceChildren(
      ...(requests.length ? requests.map((r) =>
        el("div", { class: "card" },
          el("div", { class: "meta" }, `${r.name || r.email} · ${date(r.created_at)}`,
            el("span", { class: `badge ${r.status === "new" ? "pending" : "approved"}`, text: r.status === "new" ? "New" : "Prayed" })),
          el("p", { style: "margin:0 0 10px;white-space:pre-wrap", text: r.body }),
          el("button", { class: "btn small ghost", type: "button", text: r.status === "new" ? "Mark as prayed" : "Mark as new",
            onclick: async () => { await api("PUT", `/api/admin/prayer/${r.id}`, { status: r.status === "new" ? "prayed" : "new" }); loadPrayer(); loadOverview(); } }))) :
        [el("p", { class: "muted", text: "No prayer requests yet." })]),
    );
  }

  start();
})();
