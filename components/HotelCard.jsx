import Link from "next/link";
import { Star, MapPin, Waves, Wifi, Coffee, Eye, Flower2, UtensilsCrossed, Car, Snowflake } from "lucide-react";
import { Media } from "./ui";
import { isPublisherOwned, OWNED_BADGE_TEXT } from "@/lib/ownership";

/**
 * One hotel. Knows nothing about the grid around it — adding a hotel is a
 * database row, not a code change.
 */

const AMENITY_ICONS = {
  pool: Waves,
  wifi: Wifi,
  breakfast: Coffee,
  "ocean-view": Eye,
  spa: Flower2,
  restaurant: UtensilsCrossed,
  parking: Car,
  ac: Snowflake,
};

export default function HotelCard({ hotel, destinationSlug, showAmenities = 4 }) {
  const filled = Math.round(hotel.rating ?? hotel.google_rating ?? 0);
  const rating = hotel.rating ?? hotel.google_rating;
  const amenities = (hotel.amenities ?? []).slice(0, showAmenities);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-card bg-white shadow-soft transition-all duration-500 ease-ease hover:-translate-y-2.5 hover:shadow-lift">
      <div className="relative aspect-[4/3] overflow-hidden">
        <div className="absolute inset-0 transition-transform duration-[1000ms] ease-ease group-hover:scale-105">
          <Media src={hotel.heroUrl} alt={hotel.name} sky="dusk" />
        </div>
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-abyss/50 to-transparent to-55%" />

        {hotel.city?.name && (
          <span className="absolute left-4 top-4 z-[2] inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-navy/40 px-3 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-white backdrop-blur-md">
            <MapPin size={13} aria-hidden="true" />
            {hotel.city.name}
          </span>
        )}

        {isPublisherOwned(hotel) && (
          <span className="absolute right-4 top-4 z-[2] max-w-[55%] rounded-full bg-white/90 px-3 py-1.5 text-[11.5px] font-semibold leading-tight text-navy backdrop-blur-md">
            {OWNED_BADGE_TEXT}
          </span>
        )}

        {hotel.price_band && (
          <span className="absolute bottom-4 right-4 z-[2] rounded-tile bg-white/90 px-4 py-2.5 text-right leading-tight backdrop-blur-md">
            <b
              className="block font-display text-[1.35rem] font-normal tracking-[0.06em]"
              aria-label={`Price band ${hotel.price_band} of $$$$`}
            >
              <span className="text-navy">{hotel.price_band}</span>
              <span className="text-ink/25">{"$$$$".slice(hotel.price_band.length)}</span>
            </b>
            <span className="text-[11px] uppercase tracking-[0.06em] text-ink/45">Price tier</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-7">
        <h3 className="mb-2 font-display text-[1.5rem] font-normal leading-tight text-navy">
          {hotel.name}
        </h3>

        {rating ? (
          <div className="mb-4 flex items-center gap-1.5" aria-label={`${rating} out of 5`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={16}
                strokeWidth={1.6}
                className={n <= filled ? "fill-green text-green" : "text-ink/15"}
                aria-hidden="true"
              />
            ))}
            <em className="ml-1 text-[13px] font-semibold not-italic text-ink/50">
              {Number(rating).toFixed(1)}
            </em>
          </div>
        ) : null}

        {amenities.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {amenities.map((a) => {
              const Icon = AMENITY_ICONS[a.key] ?? Waves;
              return (
                <span
                  key={a.key}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-sand px-2.5 py-1.5 text-[12px] font-medium text-ink/60"
                >
                  <Icon size={15} strokeWidth={1.7} className="text-green" aria-hidden="true" />
                  {a.label}
                </span>
              );
            })}
          </div>
        )}

        {hotel.description && (
          <p className="mb-6 line-clamp-3 text-[15px] leading-relaxed text-ink/55">
            {hotel.description}
          </p>
        )}

        <Link
          href={`/${destinationSlug}/hotels/${hotel.slug}`}
          className="mt-auto inline-flex h-[52px] items-center justify-center rounded-tile border-[1.5px] border-ink/15 text-[13px] font-semibold uppercase tracking-[0.09em] text-navy transition-all group-hover:border-green group-hover:bg-green group-hover:text-white group-hover:shadow-[0_14px_30px_rgba(132,181,63,.34)]"
        >
          View Hotel
        </Link>
      </div>
    </article>
  );
}
