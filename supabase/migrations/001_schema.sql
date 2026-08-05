-- =====================================================================
-- Discover Costa Rica — final schema
-- Postgres 14+ / Supabase
--
-- Hierarchy:  countries → destinations → cities → content
--
-- Three rules this file enforces:
--   1. Images store Supabase Storage PATHS only. Never full URLs.
--   2. Every translatable row carries a `translations` jsonb column.
--      Adding Spanish (or French) needs no migration.
--   3. A hotel's city must belong to the same destination as the hotel.
--      Enforced by composite foreign key, not by hoping.
-- =====================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- Storage paths, not URLs. 'destinations/manuel-antonio/hero.jpg' — good.
-- 'https://xyz.supabase.co/storage/v1/...' — rejected.
create domain storage_path as text
  check (value is null or value not like 'http%');

-- =====================================================================
-- 0. LOCALES
-- =====================================================================
create table locales (
  code       text primary key,          -- 'en', 'es'
  name       text not null,
  is_default boolean not null default false,
  enabled    boolean not null default false,
  sort_order integer not null default 0
);
create unique index one_default_locale on locales (is_default) where is_default;

insert into locales (code, name, is_default, enabled, sort_order) values
  ('en', 'English', true,  true,  1),
  ('es', 'Español', false, false, 2)   -- flip enabled when Spanish launches
on conflict (code) do nothing;

-- =====================================================================
-- 1. COUNTRIES
-- =====================================================================
create table countries (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,          -- 'costa-rica'
  name         text not null,
  iso2         char(2) not null unique,       -- 'CR'
  currency     text not null default 'CRC',
  timezone     text not null default 'America/Costa_Rica',
  hero_image   storage_path,
  description  text,
  translations jsonb not null default '{}'::jsonb,
  published    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger t_countries_updated before update on countries
  for each row execute function set_updated_at();

-- =====================================================================
-- 2. DESTINATIONS  (regional hubs — the /[destination] route segment)
-- =====================================================================
create table destinations (
  id           uuid primary key default gen_random_uuid(),
  country_id   uuid not null references countries(id) on delete restrict,
  slug         text not null unique,          -- 'manuel-antonio'
  name         text not null,
  hero_image   storage_path,
  description  text,
  featured     boolean not null default false,

  region           text,
  tagline          text,
  latitude         numeric(9,6),
  longitude        numeric(9,6),
  brand_accent     text,
  meta_title       text,
  meta_description text,
  translations     jsonb not null default '{}'::jsonb,
  sort_order       integer not null default 0,
  published        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  -- Target for the composite FK from cities. Guarantees a city can never
  -- be attached to a destination it doesn't belong to.
  unique (id, country_id)
);
create index on destinations (country_id);
create index on destinations (featured) where published;
create trigger t_destinations_updated before update on destinations
  for each row execute function set_updated_at();

-- =====================================================================
-- 3. CITIES  (towns inside a destination)
-- =====================================================================
create table cities (
  id             uuid primary key default gen_random_uuid(),
  destination_id uuid not null references destinations(id) on delete restrict,
  slug           text not null,                -- 'quepos'
  name           text not null,
  hero_image     storage_path,
  description    text,
  latitude       numeric(9,6),
  longitude      numeric(9,6),
  translations   jsonb not null default '{}'::jsonb,
  featured       boolean not null default false,
  sort_order     integer not null default 0,
  published      boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (destination_id, slug),
  -- Composite target: content rows reference (city_id, destination_id)
  -- together, so a Quepos hotel can never be filed under Arenal.
  unique (id, destination_id)
);
create index on cities (destination_id) where published;
create trigger t_cities_updated before update on cities
  for each row execute function set_updated_at();

-- =====================================================================
-- 4. CONTENT
--
-- Place-based content (hotels, restaurants, tours, beaches) requires a
-- city. Non-place content (wildlife, itineraries, articles) attaches to
-- the destination only — a squirrel monkey doesn't live in one town.
--
-- Slugs are unique per destination, so /manuel-antonio/hotels/villa-verde
-- and /arenal/hotels/villa-verde can both exist.
-- =====================================================================

-- ---------------------------------------------------------------- HOTELS
create table hotels (
  id               uuid primary key default gen_random_uuid(),
  destination_id   uuid not null,
  city_id          uuid not null,
  slug             text not null,
  name             text not null,
  rating           numeric(2,1) check (rating between 0 and 5),
  review_count     integer default 0,
  price_from       integer,
  price_currency   text not null default 'USD',
  hero_image       storage_path,
  gallery          jsonb not null default '[]'::jsonb, -- [{path, alt, credit}]
  description      text,
  long_description text,
  address          text,
  latitude         numeric(9,6),
  longitude        numeric(9,6),
  website_url      text,
  booking_url      text,
  phone            text,
  translations     jsonb not null default '{}'::jsonb,
  featured         boolean not null default false,
  sort_order       integer not null default 0,
  published        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (destination_id, slug),
  foreign key (destination_id) references destinations(id) on delete restrict,
  foreign key (city_id, destination_id) references cities(id, destination_id) on delete restrict
);
create index on hotels (destination_id) where published;
create index on hotels (city_id) where published;
create index on hotels (destination_id, featured) where published;
create index on hotels using gin (name gin_trgm_ops);
create index on hotels using gin (translations jsonb_path_ops);
create trigger t_hotels_updated before update on hotels
  for each row execute function set_updated_at();

create table amenities (
  id           uuid primary key default gen_random_uuid(),
  key          text not null unique,
  label        text not null,
  icon         text,
  translations jsonb not null default '{}'::jsonb
);

create table hotel_amenities (
  hotel_id   uuid not null references hotels(id) on delete cascade,
  amenity_id uuid not null references amenities(id) on delete restrict,
  primary key (hotel_id, amenity_id)
);
create index on hotel_amenities (amenity_id);

-- ----------------------------------------------------------- RESTAURANTS
create table restaurants (
  id              uuid primary key default gen_random_uuid(),
  destination_id  uuid not null,
  city_id         uuid not null,
  slug            text not null,
  name            text not null,
  category        text,
  cuisine         text,
  price_level     smallint check (price_level between 1 and 4),
  rating          numeric(2,1) check (rating between 0 and 5),
  hero_image      storage_path,
  gallery         jsonb not null default '[]'::jsonb,
  description     text,
  address         text,
  latitude        numeric(9,6),
  longitude       numeric(9,6),
  website_url     text,
  reservation_url text,
  opening_hours   jsonb,
  translations    jsonb not null default '{}'::jsonb,
  featured        boolean not null default false,
  sort_order      integer not null default 0,
  published       boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (destination_id, slug),
  foreign key (destination_id) references destinations(id) on delete restrict,
  foreign key (city_id, destination_id) references cities(id, destination_id) on delete restrict
);
create index on restaurants (destination_id) where published;
create index on restaurants (city_id) where published;
create index on restaurants (destination_id, category);
create trigger t_restaurants_updated before update on restaurants
  for each row execute function set_updated_at();

-- --------------------------------------------------------------- BEACHES
create table beaches (
  id             uuid primary key default gen_random_uuid(),
  destination_id uuid not null,
  city_id        uuid not null,
  slug           text not null,
  name           text not null,
  hero_image     storage_path,
  gallery        jsonb not null default '[]'::jsonb,
  description    text,
  swimming_notes text,
  surf_notes     text,
  access_notes   text,
  facilities     jsonb not null default '[]'::jsonb,
  latitude       numeric(9,6),
  longitude      numeric(9,6),
  inside_park    boolean not null default false,
  best_tide      text,
  translations   jsonb not null default '{}'::jsonb,
  featured       boolean not null default false,
  sort_order     integer not null default 0,
  published      boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (destination_id, slug),
  foreign key (destination_id) references destinations(id) on delete restrict,
  foreign key (city_id, destination_id) references cities(id, destination_id) on delete restrict
);
create index on beaches (destination_id) where published;
create index on beaches (city_id) where published;
create trigger t_beaches_updated before update on beaches
  for each row execute function set_updated_at();

-- ----------------------------------------------------------------- TOURS
create table tours (
  id               uuid primary key default gen_random_uuid(),
  destination_id   uuid not null,
  city_id          uuid not null,           -- where it departs from
  slug             text not null,
  name             text not null,
  category         text,
  duration_minutes integer,
  price_from       integer,
  price_currency   text not null default 'USD',
  price_unit       text default 'person',
  min_age          integer,
  difficulty       text,
  hero_image       storage_path,
  gallery          jsonb not null default '[]'::jsonb,
  description      text,
  includes         jsonb not null default '[]'::jsonb,
  departs_from     text,
  operator_name    text,
  booking_url      text,
  translations     jsonb not null default '{}'::jsonb,
  featured         boolean not null default false,
  sort_order       integer not null default 0,
  published        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (destination_id, slug),
  foreign key (destination_id) references destinations(id) on delete restrict,
  foreign key (city_id, destination_id) references cities(id, destination_id) on delete restrict
);
create index on tours (destination_id) where published;
create index on tours (city_id) where published;
create index on tours (destination_id, category);
create trigger t_tours_updated before update on tours
  for each row execute function set_updated_at();

-- -------------------------------------------------------------- WILDLIFE
-- Destination-level: species range across towns.
create table wildlife (
  id                  uuid primary key default gen_random_uuid(),
  destination_id      uuid not null references destinations(id) on delete restrict,
  slug                text not null,
  common_name         text not null,
  scientific_name     text,
  hero_image          storage_path,
  gallery             jsonb not null default '[]'::jsonb,
  description         text,
  best_time           text,
  where_to_see        text,
  conservation_status text,
  translations        jsonb not null default '{}'::jsonb,
  featured            boolean not null default false,
  sort_order          integer not null default 0,
  published           boolean not null default false,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (destination_id, slug)
);
create index on wildlife (destination_id) where published;
create trigger t_wildlife_updated before update on wildlife
  for each row execute function set_updated_at();

-- ------------------------------------------------------------ ITINERARIES
create table itineraries (
  id             uuid primary key default gen_random_uuid(),
  destination_id uuid not null references destinations(id) on delete restrict,
  slug           text not null,
  title          text not null,
  style          text,
  duration_days  smallint not null check (duration_days between 1 and 30),
  budget_level   smallint check (budget_level between 1 and 4),
  hero_image     storage_path,
  summary        text,
  translations   jsonb not null default '{}'::jsonb,
  featured       boolean not null default false,
  sort_order     integer not null default 0,
  published      boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (destination_id, slug)
);
create index on itineraries (destination_id) where published;
create index on itineraries (destination_id, duration_days, style);
create trigger t_itineraries_updated before update on itineraries
  for each row execute function set_updated_at();

create table itinerary_days (
  id           uuid primary key default gen_random_uuid(),
  itinerary_id uuid not null references itineraries(id) on delete cascade,
  day_number   smallint not null,
  city_id      uuid references cities(id) on delete set null,  -- where you sleep
  theme        text,
  morning      text,
  afternoon    text,
  evening      text,
  local_tip    text,
  translations jsonb not null default '{}'::jsonb,
  unique (itinerary_id, day_number)
);
create index on itinerary_days (itinerary_id);

create table itinerary_day_items (
  id          uuid primary key default gen_random_uuid(),
  day_id      uuid not null references itinerary_days(id) on delete cascade,
  slot        text not null check (slot in ('morning','afternoon','evening')),
  entity_type text not null check (entity_type in ('hotel','restaurant','beach','tour')),
  entity_id   uuid not null,
  position    smallint not null default 0
);
create index on itinerary_day_items (day_id);
-- entity_id spans four tables, so it can't be a real FK. Integrity lives in
-- the application layer. Split into four nullable columns if you want it in SQL.

-- -------------------------------------------------------------- ARTICLES
-- destination_id nullable: brand-level posts belong to no single destination.
create table articles (
  id               uuid primary key default gen_random_uuid(),
  destination_id   uuid references destinations(id) on delete restrict,
  city_id          uuid references cities(id) on delete set null,
  slug             text not null,
  title            text not null,
  category         text,
  excerpt          text,
  body             text,
  hero_image       storage_path,
  author_name      text,
  read_minutes     smallint,
  meta_title       text,
  meta_description text,
  translations     jsonb not null default '{}'::jsonb,
  featured         boolean not null default false,
  published_at     timestamptz,
  published        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (destination_id, slug)
);
create index on articles (destination_id, published_at desc) where published;
create trigger t_articles_updated before update on articles
  for each row execute function set_updated_at();

-- =====================================================================
-- 5. TRANSLATION HELPER
--
-- translations shape:
--   {"es": {"name": "Hotel Layan", "description": "Un hotel …"}}
--
-- t(row.translations, 'description', 'es', row.description)
--   → Spanish if present, English fallback if not.
-- Adding French is a new key in the jsonb. No migration.
-- =====================================================================
create or replace function t(translations jsonb, field text, locale text, fallback text)
returns text language sql immutable as $$
  select coalesce(nullif(translations -> locale ->> field, ''), fallback);
$$;

-- =====================================================================
-- 6. VIEW
-- =====================================================================
create or replace view destination_summary as
select d.id, d.slug, d.name, d.featured, d.published,
       c.name as country_name,
       (select count(*) from cities      x where x.destination_id = d.id and x.published) as city_count,
       (select count(*) from hotels      x where x.destination_id = d.id and x.published) as hotel_count,
       (select count(*) from restaurants x where x.destination_id = d.id and x.published) as restaurant_count,
       (select count(*) from beaches     x where x.destination_id = d.id and x.published) as beach_count,
       (select count(*) from tours       x where x.destination_id = d.id and x.published) as tour_count,
       (select count(*) from wildlife    x where x.destination_id = d.id and x.published) as wildlife_count,
       (select count(*) from itineraries x where x.destination_id = d.id and x.published) as itinerary_count,
       (select count(*) from articles    x where x.destination_id = d.id and x.published) as article_count
from destinations d
join countries c on c.id = d.country_id;

-- =====================================================================
-- 7. SEED
-- =====================================================================
insert into countries (slug, name, iso2, published)
values ('costa-rica', 'Costa Rica', 'CR', true)
on conflict (slug) do nothing;

insert into amenities (key, label, icon) values
  ('pool','Pool','waves'),
  ('wifi','Wi-Fi','wifi'),
  ('breakfast','Breakfast','coffee'),
  ('ocean-view','Ocean view','eye'),
  ('spa','Spa','flower'),
  ('restaurant','Restaurant','utensils'),
  ('parking','Free parking','car'),
  ('ac','Air conditioning','snowflake')
on conflict (key) do nothing;

-- Live destination.
insert into destinations
  (country_id, slug, name, region, hero_image, description, tagline,
   latitude, longitude, featured, published, sort_order, meta_title, meta_description)
select id, 'manuel-antonio', 'Manuel Antonio', 'Puntarenas Province',
       'destinations/manuel-antonio/hero.jpg',
       'Costa Rica''s smallest national park and its most visited — rainforest running straight down to white-sand beaches, with boutique hotels along a single ridge road.',
       'Everything you need to plan the perfect Costa Rica vacation.',
       9.392000, -84.137000, true, true, 1,
       'Discover Manuel Antonio, Costa Rica | Hotels, Beaches, Tours & Travel Guide',
       'The complete guide to Manuel Antonio: where to stay, the best beaches, the national park, wildlife, restaurants and ready-made itineraries.'
from countries where slug = 'costa-rica'
on conflict (slug) do nothing;

-- Future destinations, unpublished. Flip `published` to launch each.
insert into destinations (country_id, slug, name, region, published, sort_order)
select c.id, v.slug, v.name, v.region, false, v.ord
from countries c,
     (values ('arenal','Arenal','Alajuela Province',2),
             ('monteverde','Monteverde','Puntarenas Province',3),
             ('tamarindo','Tamarindo','Guanacaste Province',4)
     ) as v(slug, name, region, ord)
where c.slug = 'costa-rica'
on conflict (slug) do nothing;

-- Cities for Manuel Antonio (Central Pacific).
insert into cities (destination_id, slug, name, latitude, longitude, published, sort_order)
select d.id, v.slug, v.name, v.lat, v.lng, true, v.ord
from destinations d,
     (values ('manuel-antonio','Manuel Antonio', 9.3920, -84.1370, 1),
             ('quepos',        'Quepos',         9.4316, -84.1616, 2),
             ('uvita',         'Uvita',          9.1610, -83.7370, 3),
             ('dominical',     'Dominical',      9.2530, -83.8620, 4)
     ) as v(slug, name, lat, lng, ord)
where d.slug = 'manuel-antonio'
on conflict (destination_id, slug) do nothing;

-- Cities for the unpublished destinations, ready to go.
insert into cities (destination_id, slug, name, published, sort_order)
select d.id, v.slug, v.name, false, v.ord
from destinations d
join (values ('arenal','la-fortuna','La Fortuna',1),
             ('arenal','el-castillo','El Castillo',2),
             ('monteverde','santa-elena','Santa Elena',1),
             ('monteverde','monteverde','Monteverde',2),
             ('tamarindo','tamarindo','Tamarindo',1),
             ('tamarindo','playa-grande','Playa Grande',2)
     ) as v(dest, slug, name, ord) on v.dest = d.slug
on conflict (destination_id, slug) do nothing;

-- =====================================================================
-- 8. RLS — public reads published rows; writes use the service role.
-- =====================================================================
alter table countries    enable row level security;
alter table destinations enable row level security;
alter table cities       enable row level security;
alter table hotels       enable row level security;
alter table restaurants  enable row level security;
alter table beaches      enable row level security;
alter table tours        enable row level security;
alter table wildlife     enable row level security;
alter table itineraries  enable row level security;
alter table articles     enable row level security;

create policy "public read" on countries    for select using (published);
create policy "public read" on destinations for select using (published);
create policy "public read" on cities       for select using (published);
create policy "public read" on hotels       for select using (published);
create policy "public read" on restaurants  for select using (published);
create policy "public read" on beaches      for select using (published);
create policy "public read" on tours        for select using (published);
create policy "public read" on wildlife     for select using (published);
create policy "public read" on itineraries  for select using (published);
create policy "public read" on articles     for select using (published);
