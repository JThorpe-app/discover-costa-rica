# Discover Costa Rica — architecture

**Schema is final.** What follows is how the app uses it. Everything below is
settled; the next work is loading content, not changing tables.

```
Country          Costa Rica
   ↓
Destination      Manuel Antonio · Arenal · Monteverde · Tamarindo
   ↓
City             Manuel Antonio · Quepos · Uvita · Dominical
   ↓
Content          Hotels · Restaurants · Tours · Beaches
```

Wildlife, itineraries and articles attach to the **destination**, not a city —
a squirrel monkey doesn't live in one town, and a 5-day itinerary crosses several.

---

## The one rule

**No component knows which destination it renders.** Components receive a
`destination` object and content as props. The moment a component contains the
string `"Manuel Antonio"`, this architecture is broken — that string belongs in
the `destinations` table, along with the hero tagline, meta title and description.

---

## Routes

```
app/
├── layout.js                                  brand shell
├── [locale]/                                  'en' (default, unprefixed) · 'es'
│   ├── page.js                                destination index
│   └── [destination]/
│       ├── layout.js                          resolves destination once
│       ├── page.js                            homepage
│       ├── hotels/
│       │   ├── page.js                        all hotels, filterable by city
│       │   └── [slug]/page.js
│       ├── restaurants/[slug]/page.js
│       ├── beaches/[slug]/page.js
│       ├── tours/[slug]/page.js
│       ├── wildlife/[slug]/page.js
│       ├── itineraries/[slug]/page.js
│       ├── journal/[slug]/page.js
│       └── [city]/page.js                     /manuel-antonio/quepos
```

English lives at the root (`/manuel-antonio`), Spanish at `/es/manuel-antonio`.
Use `next-intl` with `localePrefix: "as-needed"` so turning Spanish on adds URLs
rather than changing existing ones — no redirects, no lost rankings.

`/arenal` starts working the moment `published` flips to `true`. The route
already exists; `generateStaticParams` reads from the table.

**Optional during the single-destination phase:** rewrite `/` → `/manuel-antonio`
in `next.config.js`. Delete the rewrite when destination two ships.

---

## Cities are a filter, not a route change

City lives on the content row, so every listing takes an optional filter:

```js
getContent("restaurants", destination.id, { cityId: quepos.id })
```

A city page is the same query with the filter applied. Adding Uvita coverage is
inserting a city row and tagging content to it.

**Integrity is enforced in SQL, not by convention.** Content references
`(city_id, destination_id)` together against a composite key on `cities`, so a
Quepos hotel physically cannot be filed under Arenal. Worth knowing why the FKs
look unusual.

---

## Images: paths only

The database stores `destinations/manuel-antonio/hero.jpg`. Never a URL — a
`storage_path` domain rejects anything starting with `http`.

URLs are built at runtime by `imageUrl()` in `lib/destinations.js`, which also
applies Supabase's transform params for width and quality. Switching CDN,
bucket, or image pipeline later is a change to that one function.

Bucket layout:

```
media/
├── destinations/manuel-antonio/hero.jpg
├── cities/quepos/hero.jpg
├── hotels/manuel-antonio/layan-hotel/{hero,01,02}.jpg
└── articles/park-guide/hero.jpg
```

---

## Localization: built now, launched later

Two layers:

**1. UI strings** — `messages/en.json`, `messages/es.json`. Buttons, labels, nav.
Translate whenever; nothing depends on it.

**2. Content** — a `translations` jsonb column on every content table:

```json
{ "es": { "name": "Hotel Layan", "description": "Un hotel en la colina…" } }
```

`t(row, "description", locale)` returns Spanish when present, English otherwise.
Partial translation is fine — a half-translated Spanish site still works, falling
back per field rather than per page.

Adding French is a new key in the jsonb. No migration, no new tables, no route
changes. `locales.enabled` controls what the language switcher offers; Spanish
sits there disabled until you're ready.

Why jsonb over sidecar translation tables: at this scale (hundreds of rows, not
millions) the join cost and table count aren't worth it, and a GIN index covers
search. If you ever pass ~50k content rows or need per-language editorial
workflow, migrate to `hotel_translations` etc. — but not before.

---

## Next: content, not schema

The schema is done. The value of this site is the depth of its hotel listings,
restaurant guides and park information — not the backend.

Suggested order:
1. Cities are seeded. Load **hotels** first (highest commercial intent).
2. **Restaurants** and **tours** next.
3. **Beaches** and **wildlife** — these are the SEO surface.
4. **Articles** last, targeting the queries in the SEO list.

Leave `translations` empty. Leave Spanish disabled. Ship English, get content in,
turn Spanish on when there's something worth translating.
