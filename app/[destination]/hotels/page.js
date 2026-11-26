import { notFound } from "next/navigation";
import Link from "next/link";
import { getDestinationBySlug, getCities, getHotels } from "@/lib/destinations";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import HotelCard from "@/components/HotelCard";
import { Container, Reveal } from "@/components/ui";
import { isPublisherOwned } from "@/lib/ownership";

export const revalidate = 60;

export async function generateMetadata({ params }) {
  const { destination: slug } = await params;
  const destination = await getDestinationBySlug(slug);
  if (!destination) return { title: "Not found" };
  return {
    title: `Best Hotels in ${destination.name}, ${destination.country?.name ?? "Costa Rica"}`,
    description: `Where to stay in ${destination.name} — boutique hotels, beachfront rooms and cliffside villas, with prices and amenities.`,
  };
}

export default async function HotelsPage({ params, searchParams }) {
  const { destination: slug } = await params;
  const query = (await searchParams) ?? {};
  const destination = await getDestinationBySlug(slug);
  if (!destination) notFound();

  const cities = await getCities(destination.id);

  const citySlug =
    typeof query.city === "string" && query.city !== "undefined" && query.city !== ""
      ? query.city
      : null;
  const activeCity = citySlug ? cities.find((c) => c.slug === citySlug) : null;

  const options = {};
  if (activeCity?.id) options.cityId = activeCity.id;
  const hotels = await getHotels(destination.id, options);

  return (
    <>
      <SiteHeader destination={destination} />
      <main className="bg-sand pb-section pt-40">
        <Container>
          <nav aria-label="Breadcrumb" className="mb-6 text-[0.82rem] text-ink/45">
            <Link href={`/${destination.slug}`} className="hover:text-green">
              {destination.name}
            </Link>
            <span className="mx-2">/</span>
            <span className="text-ink/70">Hotels</span>
          </nav>

          <h1 className="max-w-[20ch] font-display text-h2 font-normal text-navy">
            Where to stay in {destination.name}
          </h1>
          <p className="mt-5 max-w-[60ch] text-lede text-ink/55">
            {hotels.length} {hotels.length === 1 ? "hotel" : "hotels"}
            {activeCity ? ` in ${activeCity.name}` : ""}, from beachfront rooms to
            cliffside villas. Prices are shown as bands — $ (budget) to $$$$
            (luxury) — an approximate nightly tier based on published rates,
            not a quote — check with the property for current pricing.
          </p>
          {hotels.some(isPublisherOwned) && (
            <p className="mt-4 max-w-[60ch] text-[0.95rem] leading-relaxed text-ink/70">
              <b className="font-semibold text-navy">Disclosure:</b> Layan Hotel &amp; Spa,
              listed first, is owned by the publisher of this guide.
            </p>
          )}

          {cities.length > 1 && (
            <div className="mt-9 flex flex-wrap gap-2">
              <FilterChip href={`/${destination.slug}/hotels`} active={!activeCity}>
                All
              </FilterChip>
              {cities.map((city) => (
                <FilterChip
                  key={city.id}
                  href={`/${destination.slug}/hotels?city=${city.slug}`}
                  active={activeCity?.id === city.id}
                >
                  {city.name}
                </FilterChip>
              ))}
            </div>
          )}

          {hotels.length === 0 ? (
            <p className="mt-16 rounded-card bg-white p-10 text-center text-ink/55 shadow-soft">
              No hotels published yet. Import them from{" "}
              <Link href="/admin/import" className="font-semibold text-green underline underline-offset-4">
                /admin/import
              </Link>{" "}
              and they&apos;ll appear here.
            </p>
          ) : (
            <div className="mt-12 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {hotels.map((hotel, i) => (
                <Reveal key={hotel.id} delay={(i % 3) * 70}>
                  <HotelCard hotel={hotel} destinationSlug={destination.slug} />
                </Reveal>
              ))}
            </div>
          )}
        </Container>
      </main>
      <SiteFooter destination={destination} />
    </>
  );
}

function FilterChip({ href, active, children }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-5 py-2.5 text-[0.85rem] font-semibold transition-colors ${
        active
          ? "bg-green text-white"
          : "bg-white text-navy shadow-[inset_0_0_0_1px_rgba(17,24,39,.1)] hover:text-green"
      }`}
    >
      {children}
    </Link>
  );
}
