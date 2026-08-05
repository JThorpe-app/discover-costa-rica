# Discover Costa Rica

Destination travel guide. Brand: **Discover Costa Rica**. First destination: **Manuel Antonio**.
Next.js 14 (App Router) + Supabase + Tailwind.

---

## Run it locally

```bash
npm install
cp .env.example .env.local     # then fill in the three values
npm run dev                    # http://localhost:3000
```

`.env.local` needs:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

Both public values are on the Supabase dashboard under **Settings → API**. The service role
key is on the same page, marked secret. **Never** give it a `NEXT_PUBLIC_` prefix — that key
bypasses row level security on every table, so exposing it to the browser is a full database
compromise, not a leaked secret.

---

## Database setup

Run these in the Supabase SQL Editor, in order:

| File | What it does |
|---|---|
| `supabase/migrations/001_schema.sql` | Countries → destinations → cities → content, plus RLS and seed data |
| `supabase/migrations/002_places_enrichment.sql` | Columns the Places script needs to stay idempotent |
| `supabase/migrations/003_admin_users.sql` | Admin grants table |

Then create a storage bucket called **`media`** with public read access. Image paths in the
database resolve against it.

---

## First run, in order

1. **Sign up** at `/signup` — or create the user in the Supabase dashboard under
   Authentication → Users, ticking *Auto Confirm User*.
2. **Grant yourself admin:**
   ```sql
   insert into admin_users (user_id, email, role, note)
   select id, email, 'admin', 'Site owner'
   from auth.users where email = 'you@example.com'
   on conflict (user_id) do update set revoked_at = null, role = 'admin';
   ```
3. **Sign in** at `/login`.
4. **Import hotels** at `/admin/import` — upload `data/hotels-manuel-antonio.csv`,
   target **Hotels**, destination **Manuel Antonio**.
5. The hotels appear on `/manuel-antonio` and `/manuel-antonio/hotels`.

---

## Routes

| Route | What it is |
|---|---|
| `/` | Redirects to the published destination |
| `/[destination]` | Homepage — hero, discover grid, featured hotels |
| `/[destination]/hotels` | Listing, filterable by city |
| `/[destination]/hotels/[slug]` | Detail page, with Hotel structured data |
| `/signup`, `/login` | Supabase Auth |
| `/admin/import` | CSV importer (admin only) |
| `/api/import/hotels` | Import endpoint (admin only, 403 otherwise) |

Adding a destination is data, not code: set `published = true` on its row in `destinations`
and its routes start working.

---

## Optional: enrich hotels from Google Places

Fills website, phone, coordinates and Google rating for hotels missing them.

```bash
GOOGLE_MAPS_API_KEY=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
  npm run enrich:places            # dry run
  npm run enrich:places -- --apply # writes
```

Never overwrites existing values, skips low-confidence matches, and writes a CSV report of
anything it couldn't match to `reports/`.

---

## Deploying to Vercel

1. Push this folder to a GitHub repository.
2. In Vercel: **New Project** → import the repo → framework auto-detects as Next.js.
3. Add the three environment variables from `.env.local`. Keep the service role key
   **without** the `NEXT_PUBLIC_` prefix.
4. Deploy.
5. In Supabase → Authentication → URL Configuration, add your Vercel domain to
   **Redirect URLs**, or email confirmation links will fail.
6. Turn off public signups (Authentication → Providers → Email) once your account exists.

---

---

## Deployment checklist

Run through this once before the first deploy.

- [ ] `supabase/migrations/001_schema.sql` run in the Supabase SQL Editor
- [ ] `002_places_enrichment.sql` run
- [ ] `003_admin_users.sql` run, and your account granted admin
- [ ] Storage bucket **`media`** created, public read enabled
- [ ] Repo pushed to GitHub
- [ ] Vercel project created from the repo
- [ ] Three environment variables added in Vercel (service role key **without** `NEXT_PUBLIC_`)
- [ ] Vercel domain added to Supabase → Authentication → **URL Configuration → Redirect URLs**
- [ ] Deployed, `/login` reachable, sign-in works
- [ ] `data/hotels-manuel-antonio.csv` imported at `/admin/import`
- [ ] Public signups disabled in Supabase once your account exists

**The one that catches people:** if the Vercel domain isn't in Supabase's Redirect URLs,
email confirmation links point at localhost and sign-up appears broken in production.

## Known gaps

These are deliberate — see `CHECKLIST.md` for the full picture.

- Only hotels are wired end-to-end. Restaurants, tours, beaches, wildlife and itineraries
  have database tables but no pages or importers.
- No image upload interface. Photos have to be uploaded to the storage bucket by hand.
- Section images on the homepage point at Unsplash URLs as placeholders. Where an image is
  missing, a drawn `Scene` renders instead of a broken image.
- `booking_url` is never auto-populated — Google Places has no booking-link field.
- Spanish is structurally supported but disabled; no translations exist.
