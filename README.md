# Support raising: partner page

The partner page for Ivan Kovalenko Ministries. The vision and plan are in [PLAN.md](PLAN.md).

The page is static (`public/index.html`), plus a few small server functions that let
partners **sign in with Google** and read partner-only updates. It is hosted on
**Cloudflare Pages**, because the sign-in needs a server to keep the Google client secret
(GitHub Pages can only serve static files).

## How it fits together

| Path | What it is |
|---|---|
| `public/index.html` | The page. Only this folder is served as files. |
| `functions/auth/login.js` | `/auth/login`: sends the visitor to Google (with state, nonce and PKCE). |
| `functions/auth/callback.js` | `/auth/callback`: Google sends them back here; checks the ID token and the member list, then sets the session cookie. |
| `functions/auth/me.js` | `/auth/me`: the signed-in partner, or 401. |
| `functions/auth/logout.js` | `/auth/logout`: signs out. |
| `functions/api/updates.js` | `/api/updates`: the partner-only updates, or 401. |
| `content/updates.js` | **The updates themselves.** Edit this file to post an update. It is bundled into the server function, never served as a file. |
| `lib/auth.js` | Shared sign-in code (cookies, token checks, member list). |
| `tests/` | Automated end-to-end test with a mock Google. |

Only the scopes `openid email profile` are requested. The session is an HttpOnly, Secure,
SameSite=Lax cookie signed with `SESSION_SECRET`, valid for 14 days. The member list is
checked on every request, so removing someone takes effect immediately.

## Partner sign-in setup (one time)

You will need: a Google account, and your Cloudflare account. Pick the address for the
site first, for example `partners.ivankovalenko.com` (below, `<site>` means that address).

### 1. Create the Google sign-in client

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project
   (for example "Ivan Kovalenko Ministries").
2. Go to **APIs & Services → OAuth consent screen** (now called **Google Auth Platform**).
   - App name: *Ivan Kovalenko Ministries*. User support email and developer contact: your email.
   - Audience / user type: **External**.
   - Data access / scopes: add only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`.
     These are non-sensitive, so Google does not need to review the app.
   - **Publish the app** (Audience → *Publish app*, status "In production"). While it is in
     "Testing", only the test users you list there can sign in.
3. Go to **Clients** (or **Credentials → Create credentials → OAuth client ID**):
   - Application type: **Web application**. Name: *Partner page*.
   - **Authorized redirect URIs**, add each one you will use:
     - `https://<site>/auth/callback`
     - `https://support-raising.pages.dev/auth/callback` (the Cloudflare address, if you'll use it)
     - `http://localhost:8788/auth/callback` (local testing)
4. Copy the **Client ID** and **Client secret**. Keep the secret private; never paste it into the repo.

### 2. Create the Cloudflare Pages project

Either option works. **Option A** keeps deploys in this repo's GitHub Actions.

**Option A: deploy from GitHub Actions (set up already in `.github/workflows/deploy.yml`)**

1. In Cloudflare, **Workers & Pages → Create → Pages → Direct upload**, name the project
   `support-raising`. (Or run `npx wrangler pages project create support-raising --production-branch claude/wizardly-ritchie-a7gu3x`.)
   Make sure its **production branch** is `claude/wizardly-ritchie-a7gu3x` (Settings → Builds & deployments).
2. Create an API token: **My Profile → API Tokens → Create Token → Custom token** with the
   permission **Account → Cloudflare Pages → Edit**.
3. In GitHub, **this repo → Settings → Secrets and variables → Actions → New repository secret**:
   - `CLOUDFLARE_API_TOKEN`: the token from step 2.
   - `CLOUDFLARE_ACCOUNT_ID`: shown on the right of your Cloudflare dashboard home page.
4. Push to `claude/wizardly-ritchie-a7gu3x` (or run the *Test and deploy* workflow by hand). It runs the tests, then deploys.

**Option B: let Cloudflare build from GitHub.** Workers & Pages → Create → Pages →
*Connect to Git* → this repo. Production branch `claude/wizardly-ritchie-a7gu3x`, build command
empty, build output directory `public`. Then delete the `deploy` job from
`.github/workflows/deploy.yml` so the site isn't deployed twice.

**Custom domain:** in the Pages project, **Custom domains → Set up a domain** → `<site>`.

### 3. Add the secrets to Cloudflare

In the Pages project, **Settings → Variables and Secrets → Add** (type **Secret**, for
**Production**, and Preview too if you use preview links):

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | The Client ID from step 1 |
| `GOOGLE_CLIENT_SECRET` | The Client secret from step 1 |
| `SESSION_SECRET` | A long random string (at least 32 characters). Make one at [1Password's generator](https://1password.com/password-generator) or with `openssl rand -base64 48`. Changing it signs everyone out. |
| `MEMBER_EMAILS` | The approved partners' Google emails, separated by commas, e.g. `anna@example.com, mark@example.com` |

Or from a terminal: `npx wrangler pages secret put GOOGLE_CLIENT_SECRET --project-name support-raising` (one per name).
Redeploy after changing secrets (Deployments → latest → *Retry deployment*, or push a commit).

### 4. Add or remove members

- **Simplest:** edit the `MEMBER_EMAILS` secret in Cloudflare and redeploy. Use the email of
  the Google account the partner signs in with (Gmail or a Google Workspace address).
  Upper/lower case doesn't matter.
- **For a longer list:** use Workers KV. Create a namespace (Workers & Pages → KV), bind it to
  the Pages project as `MEMBERS` (Settings → Bindings → KV namespace), then add one key per
  member email (any value, e.g. `1`). Changes to KV take effect within about a minute, with no
  redeploy. Both lists are checked, so you can use either or both.

Anyone who signs in with an account that isn't on the list sees: *"That Google account isn't
on the partner list yet..."* and gets no access.

### 5. Turn off the old GitHub Pages site

This branch replaces the GitHub Pages workflow. Once the Cloudflare site works, go to
**this repo → Settings → Pages** and unpublish it, so the old copy of the page goes away.

## Posting an update

Add an entry at the top of `content/updates.js` (date, title, paragraphs, prayer requests),
commit, and push. It appears for signed-in partners after the deploy.

## Local development and tests

```bash
npm install
cp .dev.vars.example .dev.vars   # then fill in real values (this file is git-ignored)
npm run dev                      # http://localhost:8788
```

```bash
npm test
```

`npm test` starts `wrangler pages dev` against a mock Google (no real Google account or
secrets needed) and checks: the login redirect (state, nonce, PKCE, scopes), the callback and
code exchange, the cookie flags, `/auth/me`, `/api/updates` (401 signed out, 200 for a member),
tampered cookies and tokens, a non-member being turned away, and logout. GitHub Actions runs it
on every push.
