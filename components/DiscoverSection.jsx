import Link from "next/link";
import { Trees, Waves, Mountain, Bird, Hotel, UtensilsCrossed, ArrowRight } from "lucide-react";
import { Section, SectionHead, Grid, Reveal, Media } from "./ui";

/**
 * The six category cards. Copy is destination-agnostic in structure but
 * currently written for Manuel Antonio — move these strings into the
 * database when a second destination goes live.
 */
const CARDS = [
  {
    icon: Trees, title: "National Park", href: "#park", sky: "jungle",
    image: "https://images.unsplash.com/photo-1657266376860-e928e21c1798?fm=jpg&q=72&w=1200&auto=format&fit=crop",
    alt: "Walkway through the rainforest in Manuel Antonio National Park",
    body: "Costa Rica's most famous rainforest — four trails, three beaches and 1,983 acres running down to the sea. Entry is timed, so tickets go online days ahead.",
  },
  {
    icon: Waves, title: "World Class Beaches", href: "#beaches", sky: "sand",
    image: "https://images.unsplash.com/photo-1719719595774-67f961da5d82?fm=jpg&q=72&w=1200&auto=format&fit=crop",
    alt: "Aerial view of a white-sand beach and turquoise ocean",
    body: "Turquoise water and white sand — four beaches within a mile, from a kilometre of beginner surf to a sheltered cove down a forest path.",
  },
  {
    icon: Mountain, title: "Adventure", href: "#do", sky: "dawn",
    image: "https://images.unsplash.com/photo-1580676875879-f20086f1e729?fm=jpg&q=72&w=1200&auto=format&fit=crop",
    alt: "Forested rock formations meeting the sea",
    body: "Zipline, ATV, catamarans and more — twelve-cable canopy tours behind the ridge and mangrove kayaking at first light.",
  },
  {
    icon: Bird, title: "Wildlife", href: "#wildlife", sky: "jungle",
    image: "https://images.unsplash.com/photo-1616115688058-6bbc3c72f47c?fm=jpg&q=72&w=1200&auto=format&fit=crop",
    alt: "White-faced capuchin monkey on a branch",
    body: "Sloths, monkeys, toucans and macaws — including the endangered squirrel monkey, found almost nowhere else on earth.",
  },
  {
    icon: Hotel, title: "Boutique Hotels", href: "hotels", sky: "dusk",
    image: "https://images.unsplash.com/photo-1581129724980-2ab2153c3d8d?fm=jpg&q=72&w=1200&auto=format&fit=crop",
    alt: "Palm tree over white sand on a Manuel Antonio beach",
    body: "Luxury jungle accommodations — cliffside villas facing the sunset and canopy-level suites, most under forty rooms.",
  },
  {
    icon: UtensilsCrossed, title: "Restaurants", href: "#eat", sky: "dusk",
    image: "https://images.unsplash.com/photo-1630535023808-33af48055773?fm=jpg&q=72&w=1200&auto=format&fit=crop",
    alt: "Sunset over the water off the Manuel Antonio coast",
    body: "Oceanfront dining and local cuisine — snapper off the Quepos boats, and a full casado at a roadside soda for a few dollars.",
  },
];

export default function DiscoverSection({ destination }) {
  const base = `/${destination.slug}`;
  const href = (t) => (t.startsWith("#") ? `${base}${t}` : `${base}/${t}`);

  return (
    <Section id="discover" tone="sand">
      <Reveal>
        <SectionHead
          eyebrow="Explore"
          title={`Discover ${destination.name}`}
          lede={
            destination.description ??
            "From pristine beaches and lush rainforest to unforgettable wildlife, discover why this is one of the world's most beautiful destinations."
          }
        />
      </Reveal>

      <Grid cols={3}>
        {CARDS.map(({ icon: Icon, title, body, href: target, image, alt, sky }, i) => (
          <Reveal key={title} delay={i * 70}>
            <Link
              href={href(target)}
              className="group flex h-full flex-col overflow-hidden rounded-card bg-white shadow-soft transition-all duration-500 ease-ease hover:-translate-y-2.5 hover:shadow-lift"
            >
              <div className="relative aspect-[4/3] overflow-hidden">
                <div className="absolute inset-0 transition-transform duration-[1000ms] ease-ease group-hover:scale-105">
                  <Media src={image} alt={alt} sky={sky} />
                </div>
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-abyss/50 to-transparent to-55%"
                />
                <span className="absolute left-6 top-6 z-[2] grid h-14 w-14 place-items-center rounded-full bg-white/90 text-green backdrop-blur-sm">
                  <Icon size={26} strokeWidth={1.7} aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-8">
                <h3 className="mb-3 font-display text-[1.6rem] font-normal leading-tight text-navy">{title}</h3>
                <p className="text-[1rem] leading-relaxed text-ink/55">{body}</p>
                <span className="mt-7 inline-flex items-center gap-2 text-[0.9rem] font-semibold text-green">
                  Explore
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-1.5" />
                </span>
              </div>
            </Link>
          </Reveal>
        ))}
      </Grid>
    </Section>
  );
}
