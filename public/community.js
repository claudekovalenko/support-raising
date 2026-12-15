(function () {
  const { api, el, date, STATUS, fill, submit } = App;
  const show = (sel, on) => document.querySelectorAll(sel).forEach((e) => (e.hidden = !on));

  // ?signin=… after Google, ?invite=… (the admin's link), ?ref=… (a friend's link)
  const params = new URLSearchParams(location.search);
  const signin = params.get("signin");
  const invite = params.get("invite");
  const ref = params.get("ref");
  if (invite) sessionStorage.setItem("invite", invite);
  if (ref) sessionStorage.setItem("ref", ref);
  if (signin || invite || ref) {
    ["signin", "invite", "ref"].forEach((k) => params.delete(k));
    const q = params.toString();
    history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
  }

  function showLanding() {
    show("[data-signed-out]", true);
    const keptInvite = sessionStorage.getItem("invite");
    const keptRef = sessionStorage.getItem("ref");
    const msg = signin || (keptInvite ? "invited" : keptRef ? "friend" : null);
    const note = msg && document.querySelector(`[data-msg="${msg}"]`);
    if (note) note.hidden = false;
    if (keptInvite) document.querySelector("[data-newhere]").hidden = true;
    const q = new URLSearchParams();
    if (keptInvite) q.set("invite", keptInvite);
    if (keptRef) q.set("ref", keptRef);
    const qs = q.toString();
    document.querySelectorAll("[data-login]").forEach((a) => (a.href = "/auth/login" + (qs ? "?" + qs : "")));
  }

  async function start() {
    let account;
    try {
      account = (await api("GET", "/api/account")).account;
    } catch (e) {
      showLanding();
      return;
    }
    sessionStorage.removeItem("invite");
    sessionStorage.removeItem("ref");
    show("[data-signed-in]", true);
    const isNew = signin === "welcome" && Date.now() - Date.parse(account.created_at) < 30 * 60 * 1000;
    show("[data-first-time]", isNew);
    show("[data-admin]", account.isAdmin);
    document.querySelector("[data-name]").textContent = account.name.split(" ")[0] || "partner";
    document.querySelector("[data-email]").textContent = account.email;

    const form = document.querySelector("[data-account-form]");
    fill(form, account);
    const amountBox = form.querySelector("[data-amount]");
    const monthly = form.elements.give_monthly;
    const syncAmount = () => (amountBox.hidden = !monthly.checked);
    monthly.addEventListener("change", syncAmount);
    syncAmount();
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const r = await submit(form, "PUT", "/api/account", { done: "Saved. Thank you!" });
      if (r) document.querySelector("[data-name]").textContent = r.account.name.split(" ")[0];
    });

    const prayerForm = document.querySelector("[data-prayer-form]");
    prayerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(prayerForm, "POST", "/api/prayer", { done: "Sent. I'll be praying.", reset: true })) loadMyPrayer();
    });

    const postForm = document.querySelector("[data-post-form]");
    postForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const kind = postForm.elements.kind.value;
      if (await submit(postForm, "POST", "/api/community/posts", { done: "Shared.", reset: true })) {
        postForm.elements.kind.value = kind;
        loadCommunity();
      }
    });

    // "Invite someone": a personal link; friends who sign in through it are marked as invited by you.
    const link = `${location.origin}/community?ref=${account.id}`;
    const linkBox = document.querySelector("[data-ref-link]");
    const shareStatus = document.querySelector("[data-share-status]");
    linkBox.value = link;
    linkBox.addEventListener("focus", () => linkBox.select());
    const text = "I'm part of a community praying for revival in Los Angeles with Ivan Kovalenko Ministries. Would you like to join us?";
    document.querySelector("[data-share]").addEventListener("click", async () => {
      if (navigator.share) {
        try { await navigator.share({ title: "Join the partner community", text, url: link }); } catch {}
      } else {
        location.href = `mailto:?subject=${encodeURIComponent("Join the partner community")}&body=${encodeURIComponent(text + "\n\n" + link)}`;
      }
    });
    document.querySelector("[data-copy]").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(link); shareStatus.textContent = "Copied."; }
      catch { linkBox.select(); shareStatus.textContent = "Press Ctrl+C (or ⌘C) to copy."; }
    });

    setUpInstall();
    loadUpdates();
    loadLeadings();
    loadCommunity();
    loadMyPrayer();
  }

  // "Put the community on your phone": Chrome/Edge/Android give an install prompt; on an
  // iPhone or iPad, Safari has no prompt, so we explain Share → Add to Home Screen.
  let installEvent = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installEvent = e;
    setUpInstall();
  });
  function setUpInstall() {
    const box = document.querySelector("[data-install]");
    if (!box || document.querySelector("[data-signed-in]").hidden) return;
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone || localStorage.getItem("install-dismissed")) { box.hidden = true; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const btn = box.querySelector("[data-install-btn]");
    if (installEvent) {
      btn.hidden = false;
      box.hidden = false;
      btn.onclick = async () => {
        installEvent.prompt();
        const { outcome } = await installEvent.userChoice;
        installEvent = null;
        if (outcome === "accepted") box.hidden = true;
      };
    } else if (ios) {
      box.querySelector("[data-install-text]").textContent =
        "On iPhone or iPad: tap the Share button in Safari, then \u201cAdd to Home Screen\u201d. It will open like an app.";
      btn.hidden = true;
      box.hidden = false;
    }
    box.querySelector("[data-install-dismiss]").onclick = () => {
      localStorage.setItem("install-dismissed", "1");
      box.hidden = true;
    };
  }
  window.addEventListener("appinstalled", () => {
    const box = document.querySelector("[data-install]");
    if (box) box.hidden = true;
  });

  async function loadUpdates() {
    const box = document.querySelector("[data-updates]");
    const { updates } = await api("GET", "/api/updates");
    if (!updates.length) {
      box.replaceChildren(el("p", { class: "muted", text: "No updates yet." }));
      return;
    }
    box.replaceChildren(...updates.slice(0, 10).map((u, i) =>
      el(i < 2 ? "article" : "details", { class: "card update" },
        i < 2
          ? [el("div", { class: "meta", text: date(u.date) }), el("h3", { text: u.title })]
          : el("summary", { style: "cursor:pointer" }, el("span", { class: "meta", style: "display:inline", text: date(u.date) + " · " }), el("b", { text: u.title })),
        ...u.body.map((p) => el("p", { text: p })),
        u.prayer.length ? [el("p", { style: "margin-bottom:0", text: "Please pray for:" }), el("ul", { class: "pray-list" }, ...u.prayer.map((p) => el("li", { text: p })))] : null,
      )));
  }

  const KIND = { prayer: "Prayer need", praise: "Praise", word: "From the Lord" };

  async function loadCommunity() {
    const { posts, partners } = await api("GET", "/api/community");
    document.querySelector("[data-posts]").replaceChildren(
      ...(posts.length ? posts.map(postCard) : [el("p", { class: "muted", text: "No one has shared yet. Be the first: what is God doing, or how can we pray for you?" })]),
    );
    document.querySelector("[data-people-box]").hidden = !partners.length;
    document.querySelector("[data-people]").replaceChildren(
      ...partners.map((p) => el("li", {}, el("b", { text: p.name }), p.about ? el("span", { text: p.about }) : null)),
    );
  }

  function who(x) {
    return [el("b", { text: `${x.name} · ${date(x.date)}` }), x.leader ? el("span", { class: "badge leader", style: "margin-left:8px", text: "Ivan" }) : null];
  }

  function postCard(p) {
    const prayBtn = el("button", {
      class: "btn small " + (p.iAmPraying ? "on" : "ghost"), type: "button", "aria-pressed": String(p.iAmPraying),
      text: p.kind === "praise" ? (p.iAmPraying ? "Praising God with you" : "Praise God!") : (p.iAmPraying ? "I'm praying" : "I'll pray"),
      onclick: async () => {
        prayBtn.disabled = true;
        try { await api(p.iAmPraying ? "DELETE" : "POST", `/api/community/posts/${p.id}/pray`); loadCommunity(); } catch { prayBtn.disabled = false; }
      },
    });
    const n = p.praying;
    const count = p.kind === "praise" ? `${n} rejoicing` : n === 1 ? "1 praying" : `${n} praying`;

    const reply = el("form", {},
      el("textarea", { name: "body", required: true, maxlength: "1500", style: "min-height:70px", "aria-label": "Reply" }),
      el("div", { class: "row" }, el("button", { class: "btn small", type: "submit", text: "Reply" }), el("p", { class: "status", role: "status" })));
    reply.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(reply, "POST", `/api/community/posts/${p.id}/replies`, { done: "Sent.", reset: true })) loadCommunity();
    });

    let edit = null;
    if (p.mine) {
      edit = el("form", {},
        el("select", { name: "kind", "aria-label": "Kind" }, ...Object.entries(KIND).map(([v, t]) => el("option", { value: v, text: t }))),
        el("textarea", { name: "body", required: true, maxlength: "2000", "aria-label": "Your post" }),
        el("div", { class: "row" },
          el("button", { class: "btn small", type: "submit", text: "Save" }),
          el("button", { class: "linkish", type: "button", text: "Delete post", onclick: async () => {
            if (!confirm("Delete your post?")) return;
            await api("DELETE", `/api/community/posts/${p.id}`); loadCommunity();
          } }),
          el("p", { class: "status", role: "status" })));
      fill(edit, p);
      edit.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (await submit(edit, "PUT", `/api/community/posts/${p.id}`)) loadCommunity();
      });
    }

    return el("article", { class: "card" },
      el("div", { class: "meta" }, el("span", { class: `kind ${p.kind}`, text: KIND[p.kind] })),
      el("div", {}, ...who(p)),
      el("p", { style: "margin:6px 0 10px;white-space:pre-wrap", text: p.body }),
      el("div", { class: "row" }, prayBtn, el("span", { class: "muted", style: "font-size:14px", text: count })),
      p.replies.length ? el("ul", { class: "responses" }, ...p.replies.map((r) =>
        el("li", {}, ...who(r),
          r.mine ? el("button", { class: "linkish", style: "margin-left:10px", type: "button", text: "Remove",
            onclick: async () => { await api("DELETE", `/api/community/replies/${r.id}`); loadCommunity(); } }) : null,
          el("p", { text: r.body })))) : null,
      el("details", { class: "edit" }, el("summary", { text: "Reply" }), reply),
      edit ? el("details", { class: "edit" }, el("summary", { text: "Edit my post" }), edit) : null,
    );
  }

  async function loadMyPrayer() {
    const box = document.querySelector("[data-my-prayer]");
    const { requests } = await api("GET", "/api/prayer");
    box.replaceChildren(
      ...(requests.length ? [el("h3", { class: "serif", text: "You've asked me to pray for", style: "font-size:26px;margin-top:28px" })] : []),
      ...requests.map((r) =>
        el("div", { class: "card" },
          el("div", { class: "meta" }, date(r.created_at), r.status === "prayed" ? el("span", { class: "badge approved", text: "Prayed" }) : null),
          el("p", { style: "margin:0;white-space:pre-wrap", text: r.body }),
        ),
      ),
    );
  }

  async function loadLeadings() {
    const box = document.querySelector("[data-leadings]");
    const { leadings } = await api("GET", "/api/leadings");
    if (!leadings.length) {
      box.replaceChildren(el("p", { class: "muted", text: "Nothing shared yet. When I sense the Lord stirring something, I'll put it here for us to pray over together." }));
      return;
    }
    box.replaceChildren(...leadings.map(leadingCard));
  }

  function leadingCard(l) {
    const prayBtn = el("button", {
      class: "btn small " + (l.iAmPraying ? "on" : "ghost"),
      type: "button",
      "aria-pressed": String(l.iAmPraying),
      text: l.iAmPraying ? "I'm praying" : "I'll pray about this",
      onclick: async () => {
        prayBtn.disabled = true;
        try {
          await api(l.iAmPraying ? "DELETE" : "POST", `/api/leadings/${l.id}/pray`);
          loadLeadings();
        } catch { prayBtn.disabled = false; }
      },
    });
    const count = l.praying === 1 ? "1 partner praying" : `${l.praying} partners praying`;

    const form = el("form", {},
      el("label", {}, "What do you sense? A Scripture, a confirmation, a caution?",
        el("small", { text: "Other partners will see this with your first name." }),
        el("textarea", { name: "body", required: true, maxlength: "1500", style: "min-height:80px" })),
      el("div", { class: "row" }, el("button", { class: "btn small", type: "submit", text: "Share with partners" }), el("p", { class: "status", role: "status" })),
    );
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (await submit(form, "POST", `/api/leadings/${l.id}/responses`, { done: "Shared. Thank you.", reset: true })) loadLeadings();
    });

    return el("article", { class: "card" },
      el("div", { class: "meta" }, date(l.date), el("span", { class: `badge ${l.status}`, text: STATUS[l.status] })),
      el("h3", { text: l.title }),
      ...l.sensed.map((p) => el("p", { style: "margin:8px 0", text: p })),
      l.scripture ? el("p", { class: "scripture", text: l.scripture }) : null,
      l.notes.length ? el("ul", { class: "notes", "aria-label": "How it's unfolding" },
        ...l.notes.map((n) => el("li", {}, el("b", { text: `Update · ${date(n.date)}` }), el("p", { text: n.body })))) : null,
      el("div", { class: "row", style: "margin-top:10px" }, prayBtn, el("span", { class: "muted", style: "font-size:14px", text: count })),
      el("ul", { class: "responses" },
        ...l.responses.map((r) =>
          el("li", {},
            el("b", { text: `${r.name} · ${date(r.date)}` }),
            r.mine ? el("button", { class: "linkish", style: "margin-left:10px", type: "button", text: "Remove",
              onclick: async () => { await api("DELETE", `/api/responses/${r.id}`); loadLeadings(); } }) : null,
            el("p", { text: r.body }),
          ),
        ),
      ),
      el("details", { class: "edit" }, el("summary", { text: "Respond" }), form),
    );
  }

  start();
})();
