# Discover Manuel Antonio — MVP Checklist

**Brand:** Discover Costa Rica · **First destination:** Manuel Antonio
**Status as of this checklist:** foundations and admin tooling built; public site not yet assembled or deployed.

Legend
`[x]` done · `[~]` built but not yet wired into a running project · `[ ]` not started

---

## Where the project actually stands

The database is live and the admin tooling exists as files. What does **not** exist yet is a
running website — nothing has been assembled into a Next.js project or deployed. That single
gap is what blocks everything downstream, including using the import page you already have.

**Critical path to a usable site:**
Assemble the project → deploy → import hotels → add photography → build the remaining sections.

---

## Milestone 1 — Database foundations

- [x] Multi-destination schema designed (countries → destinations → cities → content)
- [x] Cities table, with content linked by composite foreign key
- [x] Scoped slugs — unique per destination, so a second destination can't collide
- [x] Storage-path image policy enforced at the database level
- [x] Localization structure (`translations` jsonb + `locales` table), Spanish disabled
- [x] Row level security on all public tables
- [x] Seed data: Costa Rica, 4 destinations, 10 cities, 8 amenities
- [x] `admin_users` table created
- [x] Admin access granted to jimmy@wandervest.world
- [ ] **Verify `schema.sql` was actually run** — this was never confirmed. If `hotels`,
      `destinations` and `cities` don't exist, nothing else works. Check first.
- [ ] Storage bucket `media` created, with public read policy
- [ ] Database backups confirmed on (Supabase Pro includes daily)

## Milestone 2 — Design system

- [x] Brand palette, typography (Fraunces + Inter), spacing scale
- [x] Tailwind config with brand tokens
- [x] Shared primitives: Section, SectionHead, Card, Tile, Grid, Reveal, Button, Media
- [x] Hero design approved against the mockup
- [ ] Design decisions applied consistently once the real project exists
- [ ] Mobile QA on real devices (the HTML preview is desktop-tested only)
- [ ] Accessibility pass: contrast, focus order, screen reader labels

## Milestone 3 — Homepage sections

- [~] Hero with glass nav, script/Fraunces headline, CTAs
- [~] Feature ribbon (5 categories, floating glass bar)
- [~] Discover Manuel Antonio (6 category cards)
- [~] Featured Hotels (6-card grid, reusable HotelCard)
- [ ] Beaches section
- [ ] Wildlife section with best viewing times
- [ ] Restaurants section
- [ ] Things To Do / Tours section
- [ ] Interactive map
- [ ] Sample itineraries (3/5/7 days × luxury/adventure/family/honeymoon)
- [ ] AI vacation planner
- [ ] Travel guide accordion + weather
- [ ] Photo gallery
- [ ] Newsletter signup (needs an email provider)
- [ ] Footer

## Milestone 4 — Site structure beyond the homepage

- [ ] `/[destination]` route with data loaded from Supabase
- [ ] `/hotels` listing page with city and price filters
- [ ] `/hotels/[slug]` detail pages — **the pages that will actually rank**
- [ ] `/restaurants`, `/beaches`, `/tours` listings and detail pages
- [ ] `/wildlife`, `/itineraries` pages
- [ ] `/[city]` pages (Manuel Antonio, Quepos, Uvita, Dominical)
- [ ] `/journal` blog index and post pages
- [ ] Site-wide search
- [ ] 404 and error pages

## Milestone 5 — Admin tooling

- [x] CSV import page with preview and validation
- [x] Import API route with upsert-by-slug
- [x] Blank cells never overwrite existing data
- [x] Supabase Auth: signup, login, email confirmation route
- [x] Admin-only access enforced server-side (403)
- [x] Middleware protecting `/admin` pages
- [x] Google Places enrichment script (idempotent, confidence-scored)
- [ ] Sign-out button
- [ ] Importers for restaurants, tours, beaches (only hotels is wired)
- [ ] Image upload interface — currently no way to get photos into the bucket
- [ ] Edit an individual hotel without re-importing a CSV

## Milestone 6 — Content

- [x] 50 hotels written and CSV-ready (Layan first, 12 featured)
- [ ] **Hotels imported into the database**
- [ ] Places enrichment run (websites, phones, coordinates)
- [ ] Booking URLs added manually — Places cannot supply these
- [ ] Hero photograph sourced and licensed
- [ ] Hotel photography — 50 hotels × at least 1 image each
- [ ] Category and section photography
- [ ] Restaurants: 25–40 entries
- [ ] Tours: 15–25 entries
- [ ] Beaches: 4–8 entries
- [ ] Wildlife: 10–15 species
- [ ] Itineraries: at least 4
- [ ] Articles: 8–12 targeting the SEO keyword list

## Milestone 7 — SEO and technical

- [ ] Per-page metadata pulled from the database
- [ ] `sitemap.xml`, generated from published content
- [ ] `robots.txt`
- [ ] Structured data (TouristDestination, Hotel, FAQPage, Article)
- [ ] Open Graph images
- [ ] Canonical URLs
- [ ] Image optimisation via next/image
- [ ] Core Web Vitals check — hero image is the LCP element
- [ ] Analytics (Plausible, Fathom or GA4)
- [ ] Google Search Console verified

## Milestone 8 — Legal and trust

- [ ] Privacy policy (required — you collect emails)
- [ ] Terms of use
- [ ] Cookie notice if analytics set cookies
- [ ] **Ownership disclosure for Layan Hotel & Spa** — your number-one ranked hotel is
      yours. Disclose it visibly. Readers who discover it themselves distrust the other
      49 rankings; readers told upfront generally don't mind.
- [ ] Affiliate disclosure if booking links earn commission
- [ ] Photography credits page
- [ ] Contact page

## Milestone 9 — Launch

- [ ] **Next.js project assembled from the delivered files** ← the current blocker
- [ ] Environment variables set (service role key server-side only)
- [ ] Local build runs clean
- [ ] Deployed to Vercel
- [ ] Domain connected, SSL live
- [ ] Public signups disabled in Supabase after your account exists
- [ ] Verify no secrets in the client bundle
- [ ] Test the full admin flow on production: log in → import → see hotels on the site
- [ ] Uptime monitoring
- [ ] Test on real phones

---

## Honest scope note

Milestones 1, 2, 5 and half of 6 are done — real work, and the hardest architectural decisions
are behind you. Milestones 3, 4, 7 and 9 are largely untouched, and Milestone 9 gates all of them.

The nearest useful goal is not "finish everything." It's a **thin vertical slice**: get the site
running, deploy it, import the hotels, and put a working `/hotels` listing and detail page live.
That alone is a real site that ranks, and everything else can land afterwards without a rebuild.

Two things only you can do, and both are worth starting now regardless of who builds the site:
photography, and the restaurant and tour content.
