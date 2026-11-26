import { notFound } from "next/navigation";
import Link from "next/link";
import {
  Star, MapPin, Globe, Phone, ExternalLink,
  Waves, Wifi, Coffee, Eye, Flower2, UtensilsCrossed, Car, Snowflake,
} from "lucide-react";
import { getDestinationBySlug, getHotelBySlug, getHotels } from "@/lib/destinations";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import HotelCard from "@/components/HotelCard";
import { Container, Media } from "@/components/ui";
import { isPublisherOwned, OWNED_BADGE_TEXT } from "@/lib/ownership";

// Revalidate the cached Supabase reads (matches the hotels listing page).
// Without this the detail page's fetch is cached indefinitely, so schema/data
// changes — like the price_band column — never surface.
export const revalidate = 60;

const AMENITY_ICONS = {
  pool: Waves, wifi: Wifi, breakfast: Coffee, "ocean-view": Eye,
  spa: Flower2, restaurant: UtensilsCrossed, parking: Car, ac: Snowflake,
};

export async function generateMetadata({ params }) {
  const { destination: destSlug, slug } = await params;
  const destination = await getDestinationBySlug(destSlug);
  if (!destination) return { title: "Not found" };
  const hotel = await getHotelBySlug(destination.id, slug);
  if (!hotel) return { title: "Not found" };

  return {
    title: `${hotel.name} — ${destination.name}, ${destination.country?.name ?? "Costa Rica"}`,
    description: hotel.description,
    openGraph: {
      title: hotel.name,
      description: hotel.description,
      images: hotel.heroUrl ? [hotel.heroUrl] : undefined,
    },
  };
}

export default async function HotelDetail({ params }) {
  const { destination: destSlug, slug } = await params;
  const destination = await getDestinationBySlug(destSlug);
  if (!destination) notFound();

  const hotel = await getHotelBySlug(destination.id, slug);
  if (!hotel) notFound();

  const others = (await getHotels(destination.id, { limit: 4 }))
    .filter((h) => h.id !== hotel.id)
    .slice(0, 3);

  const rating = hotel.rating ?? hotel.google_rating;
  const filled = Math.round(rating ?? 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Hotel",
    name: hotel.name,
    description: hotel.description,
    address: {
      "@type": "PostalAddress",
      addressLocality: hotel.city?.name,
      addressRegion: destination.region,
      addressCountry: destination.country?.iso2 ?? "CR",
      streetAddress: hotel.address || undefined,
    },
    ...(hotel.latitude && hotel.longitude
      ? { geo: { "@type": "GeoCoordinates", latitude: hotel.latitude, longitude: hotel.longitude } }
      : {}),
    ...(hotel.website_url ? { url: hotel.website_url } : {}),
    ...(hotel.phone ? { telephone: hotel.phone } : {}),
    ...(rating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: rating,
            reviewCount: hotel.review_count ?? hotel.google_review_count ?? 1,
          },
        }
      : {}),
  };

  return (
    <>
      <SiteHeader destination={destination} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <main>
        {/* ---- hero image ---- */}
        <div className="relative h-[52svh] min-h-[380px] overflow-hidden">
          <Media src={hotel.heroUrl} alt={hotel.name} sky="dusk" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-abyss/75 via-abyss/20 to-abyss/40" />
          <div className="absolute inset-x-0 bottom-0 pb-10">
            <Container>
              <nav aria-label="Breadcrumb" className="mb-4 text-[0.82rem] text-white/70">
                <Link href={`/${destination.slug}`} className="hover:text-white">{destination.name}</Link>
                <span className="mx-2">/</span>
                <Link href={`/${destination.slug}/hotels`} className="hover:text-white">Hotels</Link>
              </nav>
              {hotel.city?.name && (
                <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-navy/40 px-3 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-white backdrop-blur-md">
                  <MapPin size={13} aria-hidden="true" />
                  {hotel.city.name}
                </span>
              )}
              {isPublisherOwned(hotel) && (
                <span className="mb-3 ml-2 inline-flex items-center rounded-full bg-white/90 px-3 py-1.5 text-[11.5px] font-semibold text-navy backdrop-blur-md">
                  {OWNED_BADGE_TEXT}
                </span>
              )}
              <h1 className="max-w-[18ch] font-display text-h2 font-normal text-white [text-shadow:0_2px_12px_rgba(0,0,0,.35)]">
                {hotel.name}
              </h1>
            </Container>
          </div>
        </div>

        {/* ---- body ---- */}
        <div className="bg-sand py-section">
          <Container>
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.6fr_1fr]">
              <article className="rounded-card bg-white p-9 shadow-soft">
                {isPublisherOwned(hotel) && (
                  <p className="mb-6 rounded-tile bg-sand px-4 py-3 text-[0.95rem] leading-relaxed text-ink/75">
                    Layan Hotel &amp; Spa is owned by the publisher of Discover Costa Rica, which is why
                    it&apos;s listed first.
                  </p>
                )}
                {rating ? (
                  <div className="mb-6 flex items-center gap-1.5" aria-label={`${rating} out of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={18} strokeWidth={1.6}
                        className={n <= filled ? "fill-green text-green" : "text-ink/15"} aria-hidden="true" />
                    ))}
                    <em className="ml-2 text-[0.9rem] font-semibold not-italic text-ink/55">
                      {Number(rating).toFixed(1)}
                      {hotel.review_count || hotel.google_review_count
                        ? ` · ${hotel.review_count ?? hotel.google_review_count} reviews`
                        : ""}
                    </em>
                  </div>
                ) : null}

                {hotel.description && (
                  <p className="text-[1.15rem] leading-relaxed text-ink/75">{hotel.description}</p>
                )}
                {hotel.long_description && (
                  <p className="mt-5 leading-relaxed text-ink/55">{hotel.long_description}</p>
                )}

                {hotel.amenities?.length > 0 && (
                  <>
                    <h2 className="mb-4 mt-10 font-display text-[1.5rem] font-normal text-navy">Amenities</h2>
                    <div className="flex flex-wrap gap-2.5">
                      {hotel.amenities.map((a) => {
                        const Icon = AMENITY_ICONS[a.key] ?? Waves;
                        return (
                          <span key={a.key}
                            className="inline-flex items-center gap-2 rounded-tile bg-sand px-4 py-2.5 text-[0.85rem] font-medium text-ink/65">
                            <Icon size={16} strokeWidth={1.7} className="text-green" aria-hidden="true" />
                            {a.label}
                          </span>
                        );
                      })}
                    </div>
                  </>
                )}
              </article>

              {/* ---- booking sidebar ---- */}
              <aside className="h-fit rounded-card bg-white p-9 shadow-soft lg:sticky lg:top-32">
                {hotel.price_band ? (
                  <>
                    <span
                      className="block font-display text-[2.4rem] font-normal leading-none tracking-[0.06em]"
                      aria-label={`Price band ${hotel.price_band} of $$$$`}
                    >
                      <span className="text-navy">{hotel.price_band}</span>
                      <span className="text-ink/25">{"$$$$".slice(hotel.price_band.length)}</span>
                    </span>
                    <span className="mt-2 block text-[0.72rem] uppercase tracking-[0.14em] text-ink/40">
                      Price tier
                    </span>
                  </>
                ) : (
                  <span className="block text-ink/45">Rates on request</span>
                )}

                <div className="mt-7 space-y-3">
                  {hotel.booking_url && (
                    <a href={hotel.booking_url} target="_blank" rel="noopener noreferrer"
                      className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-tile bg-green text-[0.82rem] font-semibold uppercase tracking-[0.09em] text-white transition-all hover:-translate-y-0.5 hover:bg-green-hi">
                      Check availability <ExternalLink size={15} />
                    </a>
                  )}
                  {hotel.website_url && (
                    <a href={hotel.website_url} target="_blank" rel="noopener noreferrer"
                      className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-tile border-[1.5px] border-ink/15 text-[0.82rem] font-semibold uppercase tracking-[0.09em] text-navy transition-colors hover:border-green hover:text-green">
                      <Globe size={15} /> Official website
                    </a>
                  )}
                  {hotel.phone && (
                    <a href={`tel:${hotel.phone}`}
                      className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-tile border-[1.5px] border-ink/15 text-[0.82rem] font-semibold uppercase tracking-[0.09em] text-navy transition-colors hover:border-green hover:text-green">
                      <Phone size={15} /> {hotel.phone}
                    </a>
                  )}
                  {!hotel.booking_url && !hotel.website_url && !hotel.phone && (
                    <p className="text-[0.85rem] leading-relaxed text-ink/45">
                      Contact details haven&apos;t been added yet. Run the Places enrichment
                      script to fill website, phone and coordinates.
                    </p>
                  )}
                </div>

                {(hotel.address || hotel.latitude) && (
                  <div className="mt-8 border-t border-ink/10 pt-6 text-[0.85rem] leading-relaxed text-ink/55">
                    {hotel.address && <p>{hotel.address}</p>}
                    {hotel.latitude && hotel.longitude && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${hotel.latitude},${hotel.longitude}`}
                        target="_blank" rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 font-semibold text-green"
                      >
                        <MapPin size={14} /> Open in Maps
                      </a>
                    )}
                  </div>
                )}
              </aside>
            </div>

            {others.length > 0 && (
              <section className="mt-20">
                <h2 className="mb-8 font-display text-[1.9rem] font-normal text-navy">
                  Other places to stay
                </h2>
                <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
                  {others.map((h) => (
                    <HotelCard key={h.id} hotel={h} destinationSlug={destination.slug} />
                  ))}
                </div>
              </section>
            )}
          </Container>
        </div>
      </main>
      <SiteFooter destination={destination} />
    </>
  );
}
