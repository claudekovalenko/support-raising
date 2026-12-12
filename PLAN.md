# Support Raising: Strategic Plan (draft)

> Status: **planning, not live.** Nothing here is public yet. This is a working plan and
> a statement of hope that I'll keep refining as the timing becomes clear.
>
> Part of **Ivan Kovalenko Ministries** (ivankovalenko.com, repo `ivan-kovalenko-website`),
> which also stays hidden behind its "Coming soon" page for now.

## 1. The heart behind it

Jesus is the center and the goal. Before anything else, I want to run after Him.

Out of that, I long to see **revival in Los Angeles**: real transformation in people's lives,
people giving their hearts and lives to the Lord, healthy and godly local churches, and
disciples of Christ who are grounded in the Word. I pray it starts in Southern California
and spreads, so that America sees another Great Awakening.

I draw a lot from the **First Great Awakening** and from men like **Jonathan Edwards**: revival
that is biblical, centered on the local church, and led by the Spirit rather than by hype.

The people who partner with me aren't just funding a person. They **carry the vision too**:
praying for it, giving to it, and joining in where God leads them.

### How I'll present myself (for now)

- **Not as an authority figure** yet. I'm still discerning the timing for that.
- First person and humble: "here's what I'm pursuing, and here's how you can join me."
- The focus stays on Jesus, the Word, and the local church, not on me or my platform.

## 2. My calling within the mission

- **Evangelism**: sharing the gospel and calling people to Christ.
- **Teaching**: opening the Word so that new believers become rooted disciples.

## 3. Streams toward revival

Think of everything as **streams flowing toward one river: revival in Los Angeles**, then an
awakening across America. Each ministry area is a stream. Each way of supporting is a stream
that feeds them.

**Jesus is the source and the goal.** Every stream rises from Him, and the river flows back
to Him. Revival is not the end in itself; He is. *"For from him and through him and to him are
all things. To him be glory forever."* (Romans 11:36)

```
 Prayer · Monthly · One-time · Churches · Designated   ← streams of support
                     │
   Word · Podcast · Prayer & local church · Social media   ← streams of ministry
                     │
          Revival in LA → Awakening in America
                     │
                   Jesus   ← the goal (and the source of it all)
```

### Ministry streams (what support goes toward)

| Area | What it is | What support makes possible |
|---|---|---|
| **Podcast** | *Well Done*, on Spotify and Apple Podcasts | Equipment, hosting, editing time |
| **Sharing the Word** | Preaching, teaching, and evangelism in LA | Time freed up for ministry, travel, materials |
| **Prayer and the local church** | Prayer, gatherings, and work alongside local churches | Gatherings, outreach, hospitality |
| **Social media ministry** | Building platforms for the **Jesus People Network** and related projects | Tools, design, content creation |

*To decide:* a monthly support goal, and how it splits across these areas.

## 4. Streams of support (what feeds the ministry streams)

1. **Prayer partners**: the base layer. No money asked. They get updates and prayer requests.
2. **Monthly partners**: recurring gifts (the backbone of sustainable ministry).
3. **One-time gifts**: for specific needs (podcast gear, an outreach event).
4. **Church partners**: churches that adopt the work as part of their missions giving.
5. **Designated gifts**: giving to one stream in particular (the podcast, social media ministry).

## 5. What the platform needs to do

| Need | Plan |
|---|---|
| A place to give | Giving page with monthly or one-time gifts (see the legal steps in section 6 first) |
| Updates feed | Updates live **on the site, behind sign-in**. Partners get a short text or email preview with a personal link that signs them in and opens the full update (built in `support-raising-manager`). They can install the site on their phone as an app (PWA) |
| Signal | The group **already exists**. Each update gets a short preview there that links back to the site, and its invite link goes on the site |
| Email | The same updates go out by email (the `support-updates` repo already does this weekly) |
| Partner accounts | Partners sign in with Google (no password) to a partner home where they note how they partner and how they hear from me. Built in this repo; see README |
| Listening together | **From prayer**: I write down ideas I believe the Lord may be putting on my heart, with the Scripture they rest on. They stay private until I share them. Partners pray over them and tell me what they sense, and I add notes as each one is tested and confirmed (or set aside). *"Test everything; hold fast what is good."* (1 Thessalonians 5:21) |
| Community | **Together**: partners share praise reports, prayer needs and what they sense from the Lord, and pray for and encourage one another. They can choose to be listed so they know who's carrying this with them. I can hide anything that isn't right for the group |
| Connect to the ministry site | Linked from ivankovalenko.com (see "How it all connects" below) |

**Good news:** the `support-raising-manager` repo already has most of this built: a giving page
(Stripe), partner accounts, an updates feed that can be installed on a phone, "share to Signal"
on each update, supporter tracking, and finances. The plan is to **reuse it as the engine**,
with this repo holding the vision, the content, and the decisions.

### How it all connects

Everything sits under **Ivan Kovalenko Ministries**:

| Piece | Repo | Role | Status |
|---|---|---|---|
| Ministry and podcast site | `ivan-kovalenko-website` | Front door: about, podcast, beliefs | Hidden (the `PRIVATE` file shows "Coming soon") |
| Partner page | `support-raising` (this repo) | The vision, plus "carry it with me" | Draft |
| Giving, accounts, updates feed | `support-raising-manager` | Engine: giving, partners, phone app (PWA), Signal sharing | Built, not launched |
| Weekly updates | `support-updates` | Journal turned into weekly email and Signal updates | Running in draft mode |

**To connect them at launch:**
1. Host the partner page and engine at a subdomain such as `partners.ivankovalenko.com`.
2. In `ivan-kovalenko-website/config.js`, set `givingUrl` to that address. This turns on its
   "Support the ministry" box.
3. Point the engine's updates feed and the `support-updates` emails at the same partner list.
4. Delete the `PRIVATE` file on the ministry site when the timing is right.

## 6. Legal and financial steps (do these before taking gifts)

*This is general information, not legal advice. Confirm with a CPA or nonprofit attorney.*

Decide **how gifts are received**. This is the biggest decision.

- **Option A: through a church or ministry as a fiscal sponsor (fastest).** Partners give to an
  existing 501(c)(3) that designates the gifts to my work. Gifts are tax-deductible, and the
  sponsor handles receipts and compliance. Best for starting soon.
- **Option B: form my own ministry nonprofit (longer).** This means a California nonprofit
  religious or public benefit corporation, IRS tax exemption (Form 1023 or 1023-EZ), California
  exemption (FTB 3500), and state filings (Statement of Information, plus Attorney General
  charity registration if it applies). It takes months and needs a board.
- **Option C: personal gifts (simplest, but limited).** Gifts are not tax-deductible, and they
  are taxable income to me. Partners must be told plainly.

Then:
- [ ] Choose an option, plus pastoral covering and accountability (who I report to).
- [ ] Open a separate bank account, and connect Stripe under the right entity.
- [ ] Use correct receipt and donor-acknowledgment language for the option chosen.
- [ ] Write a privacy policy (the site stores names, emails, and phone numbers).
- [ ] Have a CPA review the setup and tax treatment.

## 7. Phases

| Phase | Goal | Done when |
|---|---|---|
| **0. Vision (now)** | Write and pray through this plan. Draft the site copy | Plan and draft page reviewed |
| **1. Foundation** | Decide the legal structure, ministry name, and accountability | The giving route is legal and settled |
| **2. Quiet launch** | Updates and prayer partners only, plus the Signal group. No public giving push yet | First 10 to 20 prayer partners getting weekly updates |
| **3. Giving open** | Turn on giving, start personal asks to people I know | First monthly partners |
| **4. Connect** | Link from the ministry website and social media. Add the podcast | Site is live and linked |

## 8. Open questions

- [x] Ministry name: Ivan Kovalenko Ministries · domain ivankovalenko.com
- [ ] Subdomain for the partner page (for example `partners.ivankovalenko.com`)
- [ ] Monthly support goal
- [ ] Fiscal sponsor (church or ministry) or my own nonprofit?
- [x] Podcast: *Well Done*
- [ ] Signal group invite link (the group already exists, so the link just needs adding to the site)
- [ ] Jesus People Network: what's the relationship, and should it be named on the site?
- [ ] What should the site say about me, and how much (given the "not an authority yet" timing)?
