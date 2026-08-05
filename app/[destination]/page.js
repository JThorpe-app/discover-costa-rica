import { notFound } from "next/navigation";
import { getDestinationBySlug, getHotels } from "@/lib/destinations";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Hero from "@/components/Hero";
import DiscoverSection from "@/components/DiscoverSection";
import FeaturedHotels from "@/components/FeaturedHotels";

export default async function DestinationHome({ params }) {
  const { destination: slug } = await params;
  const destination = await getDestinationBySlug(slug);
  if (!destination) notFound();

  const hotels = await getHotels(destination.id, { featuredOnly: true, limit: 6 });

  return (
    <>
      <SiteHeader destination={destination} transparent />
      <main>
        <Hero destination={destination} />
        <DiscoverSection destination={destination} />
        <FeaturedHotels destination={destination} hotels={hotels} />
      </main>
      <SiteFooter destination={destination} />
    </>
  );
}
