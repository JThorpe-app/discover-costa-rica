import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Section, SectionHead, Grid, Reveal } from "./ui";
import HotelCard from "./HotelCard";

export default function FeaturedHotels({ destination, hotels = [] }) {
  if (!hotels.length) {
    return (
      <Section id="stay">
        <SectionHead
          eyebrow="Where to Stay"
          title="Featured Hotels"
          lede="No hotels published yet. Import them from /admin/import and they'll appear here."
        />
      </Section>
    );
  }

  return (
    <Section id="stay">
      <Reveal>
        <SectionHead
          eyebrow="Where to Stay"
          title="Featured Hotels"
          lede="Cliffside villas, canopy suites and beachfront rooms — hand-picked places to stay, most of them under forty rooms."
        />
      </Reveal>

      <Grid cols={3}>
        {hotels.map((hotel, i) => (
          <Reveal key={hotel.id} delay={i * 70}>
            <HotelCard hotel={hotel} destinationSlug={destination.slug} />
          </Reveal>
        ))}
      </Grid>

      <div className="mt-12 text-center">
        <Link
          href={`/${destination.slug}/hotels`}
          className="inline-flex h-14 items-center gap-2 rounded-tile border-[1.5px] border-ink/15 px-8 text-[0.82rem] font-semibold uppercase tracking-[0.09em] text-navy transition-all hover:border-green hover:text-green"
        >
          See all hotels <ArrowRight size={16} />
        </Link>
      </div>
    </Section>
  );
}
