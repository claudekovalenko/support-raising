# Support raising: partner page and community

The partner site for Ivan Kovalenko Ministries. The vision and plan are in [PLAN.md](PLAN.md).

The heart of it: before anything becomes a plan, I want it to be something **received from the
Lord**, weighed against Scripture, and prayed through **together** with the people carrying this
vision. So the site is more than a giving page. It is a small community of partners.

## What's here

| Page | Who | What it does |
|---|---|---|
| `/` | Everyone | The public vision page, with "Join the partner community" buttons. Signed-in partners also see the latest updates there. |
| `/community` (signed out) | Everyone | The front door: what the community is, and **Sign in with Google**. New people's sign-in becomes a request to join. |
| `/community` (signed in) | Approved partners | **Updates** with prayer requests. **Invite someone**: a personal link to share (share sheet, email or copy). The rest is below. Installable on a phone's home screen. (`/account` redirects here.) |
| `/community` (also) | Approved partners | **From prayer**: ideas I believe the Lord may be putting on my heart, with Scripture and dated progress notes. Partners tap "I'll pray about this" and share what they sense. **Together**: partners share praise reports, prayer needs and things they sense from the Lord; they pray for one another ("I'll pray" / "Praise God!") and reply. **Carrying this together**: partners who opt in are listed with a short line about themselves. Also: a private prayer request to me, and their own details (how they partner, how to reach them). |
| `/admin` | Admins (`ADMIN_EMAILS`) | Overview numbers, the **From prayer** notebook (private until shared), community moderation, requests to join, the partner list, updates, and prayer requests. |

### Keeping things up to date (in `/admin`)

- **From prayer**: write down what you sense, with the Scripture it rests on. It stays private
  until you tick *Share with partners*. As it unfolds, use **Add a progress note** ("Met with two
  pastors about this…"), and change *Where it is*: Praying over it → Confirmed → Acting on it,
  or Set aside. Partners see the notes and the stage under the idea.
- **Updates**: *Write an update*, save as a draft, tick *Published* when it's ready. Edit or
  unpublish any time.
- **Community**: post as yourself from your partner home (your posts show an "Ivan" badge).
  *Hide from partners* removes a post or reply from everyone's view but keeps it for you;
  *Delete* removes it for good.
- **Grow the community**: create your **invite link** and share it in the Signal group, a text
  or an email. Anyone who signs in through it comes straight in. *Make a new link* turns the old
  one off; you can also turn it off entirely. Partners' own "invite a friend" links bring people
  in as requests, marked "invited by …", so you still approve them. The partner list shows how
  each person joined and how many people they've invited.
- **Partners**: approve or decline requests, add someone by email before they sign in, edit
  names and private notes, or remove a partner and their data.
- **Prayer requests**: private requests sent to you; mark each as prayed.

### Privacy between partners

Partners see one another only as first name and last initial ("Anna P."), never an email or
phone number. The "Carrying this together" list is opt-in. Private prayer requests and your
admin notes are only visible to admins. Partner details are only ever shown to the partner
themselves and to admins.

## The app (PWA)

The community is an installable web app, so partners can put it on their home screen and open
it full screen like any other app. There's nothing to download from an app store.

- **iPhone / iPad:** open the community in **Safari** → Share → **Add to Home Screen**.
- **Android:** Chrome shows **Install app** (or menu → *Install app* / *Add to Home screen*).
- **Computer:** Chrome or Edge show an install icon in the address bar.

Signed-in partners see a "Put the community on your phone" card with the right steps for their
device (they can dismiss it). The app opens on `/community`. Long-press the icon for shortcuts
to Updates, Together and Admin.

What makes it work: `public/manifest.webmanifest` (name, colours, icons, screenshots),
`public/sw.js` (the service worker), `public/offline.html` and the icons in `public/`.
The service worker keeps only the public page shells, styles and icons on the device, so the app
opens quickly and shows a friendly page when offline. **Partner data (`/api/*`) and sign-in
(`/auth/*`) are never cached.** When you change the pages, bump `CACHE` in `sw.js`
(e.g. `ikm-shell-v3`) so phones pick up the new files straight away.

To link to it from another site (e.g. ivankovalenko.com), use `https://<site>/community`, or
your invite link (`https://<site>/community?invite=…`) to let people straight in.
The app can later be wrapped for the Google Play Store with [PWABuilder](https://www.pwabuilder.com)
using the same address.

## How it's built

The pages are static files in `public/`. Everything partner-only comes from small server
functions (Cloudflare Pages Functions, in `functions/`) that check the sign-in on every
request, with data in **Cloudflare D1** (a SQLite database; tables are in `migrations/`).

| Path | What it is |
|---|---|
| `public/` | `index.html` (the page), `community.html` + `community.js` (the community), `admin.html` + `admin.js`, `app.css` / `app.js` (shared). |
| `functions/auth/` | Google sign-in: `login`, `callback`, `me`, `logout`. |
| `functions/api/` | Partner API: `updates`, `account`, `prayer`, `leadings` (from prayer), `community`. Admin: `admin/invite` and the rest. |
| `functions/api/admin/` | Admin API. Guarded twice: by `_middleware.js` and in each route. |
| `lib/` | Shared server code: sign-in and cookies (`auth.js`), who is a partner (`members.js`), API helpers (`api.js`). |
| `migrations/` | Database tables. New files are applied automatically on deploy. |
| `tests/` | End-to-end tests against a mock Google. |

Sign-in asks Google only for `openid email profile`. The session is an HttpOnly, Secure,
SameSite=Lax cookie signed with `SESSION_SECRET`, valid for 14 days. Partner status is checked
in the database on every request, so approving, declining or removing someone takes effect at
once. Changes (POST/PUT/DELETE) must come from the site's own pages.

### Who gets in

- `ADMIN_EMAILS`: always approved, and can open `/admin`.
- `MEMBER_EMAILS` (optional): approved automatically the first time they sign in.
- Anyone who signs in through your **invite link** (`/community?invite=…`) is approved straight away.
- Anyone else who signs in with Google becomes a **request to join** (marked "invited by …" if a partner's link brought them). They see "I've got your
  request…", and you approve or decline them in `/admin`.

## Setup (one time)

You need a Google account and your Cloudflare account. Pick the site's address first, e.g.
`partners.ivankovalenko.com` (below, `<site>`).

### 1. Create the Google sign-in client

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project
   (e.g. "Ivan Kovalenko Ministries").
2. **APIs & Services → OAuth consent screen** (now **Google Auth Platform**):
   - App name *Ivan Kovalenko Ministries*; support and developer contact: your email.
   - Audience: **External**.
   - Data access / scopes: only `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`
     (non-sensitive, so no Google review is needed).
   - **Publish the app** (Audience → *Publish app*). While it says "Testing", only listed test
     users can sign in.
3. **Clients** (or **Credentials → Create credentials → OAuth client ID**):
   - Type **Web application**, name *Partner page*.
   - **Authorized redirect URIs**:
     - `https://<site>/auth/callback`
     - `https://support-raising.pages.dev/auth/callback` (if you'll use the Cloudflare address)
     - `http://localhost:8788/auth/callback` (local testing)
4. Copy the **Client ID** and **Client secret**. Never put the secret in the repo.

### 2. Create the database

In Cloudflare, **Storage & Databases → D1 → Create database**, name it `support-raising`
(or run `npx wrangler d1 create support-raising`). Copy its **Database ID** and paste it into
`wrangler.toml` in place of `00000000-0000-0000-0000-000000000000`, then commit. (The ID isn't
secret.) The tables are created automatically on the first deploy.

### 3. Create the Cloudflare Pages project and deploy

1. The first deploy creates the Pages project `support-raising` for you. (Or create it yourself: **Workers & Pages → Create → Pages → Direct upload**, project name `support-raising`,
   production branch `claude/wizardly-ritchie-a7gu3x`.)
2. **My Profile → API Tokens → Create Token → Custom token** with **Account → Cloudflare Pages → Edit**
   and **Account → D1 → Edit**.
3. In GitHub, **this repo → Settings → Secrets and variables → Actions**, add:
   - `CLOUDFLARE_API_TOKEN`: the token from step 2.
   - `CLOUDFLARE_ACCOUNT_ID`: shown on your Cloudflare dashboard home page.
4. Push to `claude/wizardly-ritchie-a7gu3x` (or run *Test and deploy* by hand). It runs the tests, updates the
   database tables, then deploys.

**Custom domain:** Pages project → **Custom domains → Set up a domain** → `<site>`.

### 4. Add the secrets to Cloudflare

Pages project → **Settings → Variables and Secrets → Add** (type **Secret**, Production; Preview
too if you use preview links):

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | The Client ID from step 1 |
| `GOOGLE_CLIENT_SECRET` | The Client secret from step 1 |
| `SESSION_SECRET` | A long random string, 32+ characters (e.g. `openssl rand -base64 48`). Changing it signs everyone out. |
| `ADMIN_EMAILS` | Your Google email (comma-separate to add more admins) |
| `MEMBER_EMAILS` | Optional: partners to approve automatically, comma separated |

Or: `npx wrangler pages secret put GOOGLE_CLIENT_SECRET --project-name support-raising`.
Redeploy after changing secrets (Deployments → *Retry deployment*, or push a commit).

### 5. Sign in and invite partners

Open `https://<site>/admin` and sign in. Create your invite link under **Grow the community**
and share it, add partners by their Google email, or send people to `https://<site>/community`
and approve their requests as they come in. Start **From prayer** with what's on your heart.

### 6. Turn off the old GitHub Pages site

This repo no longer publishes to GitHub Pages. Once Cloudflare works, go to **Settings → Pages**
in this repo and unpublish the old copy.

## Changing the database later

Add a new numbered file in `migrations/` (e.g. `0003_something.sql`). Deploys apply new files
automatically. Never edit a migration that has already been deployed.

## Local development and tests

```bash
npm install
cp .dev.vars.example .dev.vars   # then fill in real values (git-ignored)
npm run dev                      # sets up a local database, then http://localhost:8788
```

```bash
npm test
```

`npm test` starts `wrangler pages dev` with a fresh local database and a mock Google (no real
accounts or secrets needed), and checks:

- **Sign-in:** login (state, nonce, PKCE, scopes), the callback and cookie flags, tampered cookies and tokens, and logout.
- **Access:** 401/403 on every protected API, requests to join with approve, decline and remove, and Origin checks on changes.
- **Partner home:** account editing, private prayer requests, draft and published updates.
- **From prayer:** ideas with progress notes, praying and responses.
- **Community:** posts, praying and replies, editing your own posts only, hiding by the admin, the opt-in list, and no emails reaching other partners.

GitHub Actions runs it on every push.
