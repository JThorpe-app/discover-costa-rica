import { notFound } from "next/navigation";
import {
  getDestinationBySlug,
  getPublishedDestinations,
  getThreeKeysHotels,
} from "@/lib/destinations";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import HotelCard from "@/components/HotelCard";
import MembershipApplyForm from "@/components/MembershipApplyForm";
import { Container, Reveal, Scene } from "@/components/ui";
import { isPublisherOwned } from "@/lib/ownership";

/**
 * /membership — Three Keys.
 *
 * Part of this site, not a separate brand: same header, footer, type and
 * components. The one exception is the charcoal-and-gold band that runs
 * from the hero through the founding terms. The application form sits
 * back on the site's light sand.
 *
 * Voice: members apply and reserve. Never "book", "sign up", "customer",
 * "points" or "rewards" — including in anything added here later.
 */

export const revalidate = 60;

export const metadata = {
  title: "Three Keys — The Costa Rica insider membership | Discover Costa Rica",
  description:
    "You bring the dates. We’ll do the rest.",
};

const BENEFITS = [
  {
    title: "Your trips, planned",
    body: "A built itinerary, reservations made on your behalf, and introductions to the people we use on the ground. Twice a year.",
  },
  {
    title: "15% member rate",
    body: "At every property we own, every time you stay.",
  },
  {
    title: "Cancel without penalty",
    body: "Free cancellation up to 48 hours before arrival at the properties we own — 7 days in high season. No deposits held.",
  },
  {
    title: "A night and a dinner, on us",
    body: "One complimentary night a year at a property we own, and dinner for two at our restaurant.",
  },
  {
    title: "Someone to call",
    body: "When something goes sideways at 9pm on a Sunday — a cancelled transfer, a hotel that lost your booking, a closed road — you call one number and it gets handled.",
  },
  {
    title: "The playbook",
    body: "Where to stay, what to do, who to trust. Written from the ground and kept current.",
  },
];

// Fine print under the founding price.
const TERMS = [
  "Two trips planned per membership year.",
  "One complimentary night per membership year at a property we own, subject to availability.",
  "Dinner for two at our restaurant once per membership year, including one drink each.",
  "Free cancellation up to 48 hours before arrival at properties we own, or 7 days during high season (1 December – 30 April).",
  "The 15% member rate applies at properties we own and cannot be combined with other offers.",
  "Two rooms held for members in each peak window until 30 days out, first come among members.",
];

const PAID = [
  {
    title: "Our own properties",
    body: "We own them. There is no agency in the middle, so the member rate is our rate.",
  },
  {
    title: "Partner properties",
    body: "We never add anything to your rate. Where a partner property pays us a commission, it comes out of their side.",
  },
  {
    title: "Concierge by the job",
    body: "Reservations, drivers, guides and recommendations come with membership. Anything we arrange and pay for on your behalf is quoted at cost plus a stated fee, agreed before we start.",
  },
];

// Hero shade: the photo stays bright at the top, deepens behind the body
// copy and price, and an oval of shade sits behind the text block, where
// the headline crosses the bright surf. Tuned so the gold "Escape." keeps
// 3:1 and the small kicker 4.5:1 (WCAG AA) at desktop and phone widths.
const HERO_SHADE = [
  "radial-gradient(ellipse 46% 40% at 50% 48%, rgba(23,23,26,.42) 0%, rgba(23,23,26,.25) 45%, rgba(23,23,26,0) 100%)",
  "linear-gradient(180deg, rgba(23,23,26,.28) 0%, rgba(23,23,26,.20) 30%, rgba(23,23,26,.55) 60%, rgba(23,23,26,.88) 84%, rgba(23,23,26,1) 100%)",
].join(", ");

export default async function MembershipPage() {
  // /membership sits outside /[destination], but the shared header and
  // footer need one. Same resolution as the root redirect.
  const destinations = await getPublishedDestinations();
  const destination = await getDestinationBySlug(destinations[0]?.slug ?? "manuel-antonio");
  if (!destination) notFound();

  const hotels = (await getThreeKeysHotels()).filter((h) => h.destinationSlug);
  const owned = hotels.filter(isPublisherOwned);

  return (
    <>
      <SiteHeader destination={destination} transparent />

      <main>
        {/* =========================== Three Keys band =========================== */}
        <div className="bg-charcoal text-white">
          {/* ---- hero ---- */}
          {/* pt = header height, so the header never covers the hero copy.
              min-h, not a fixed height: if the copy is taller than the screen
              (phones), the hero grows instead of centring it up under the header. */}
          <section className="relative flex min-h-[max(680px,100svh)] items-center justify-center overflow-hidden pt-[var(--header-h)]">
            <div className="absolute inset-0 z-0">
              {destination.heroUrl ? (
                <img
                  src={destination.heroUrl}
                  alt=""
                  fetchPriority="high"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover object-[center_70%] [filter:brightness(.72)_saturate(.9)]"
                />
              ) : (
                <Scene sky="dusk" />
              )}
            </div>
            <div
              aria-hidden="true"
              className="absolute inset-0 z-[2]"
              style={{ background: HERO_SHADE }}
            />

            <div className="relative z-[3] w-full pb-16 pt-6 text-center">
              <Container>
                <div className="mb-3 flex items-center justify-center gap-4 sm:gap-6">
                  <i className="block h-[2px] w-[clamp(1.25rem,4vw,3.6rem)] bg-gold" />
                  <span className="whitespace-nowrap text-[clamp(1.05rem,1.7vw,1.45rem)] font-semibold uppercase tracking-[0.55em] [text-indent:0.55em]">
                    Three Keys
                  </span>
                  <i className="block h-[2px] w-[clamp(1.25rem,4vw,3.6rem)] bg-gold" />
                </div>
                <p className="text-[0.78rem] font-semibold uppercase tracking-[0.3em] [text-indent:0.3em] text-white/85">
                  The Costa Rica insider membership
                </p>

                {/* On short screens (laptops at 768px tall) the headline also scales with
                    height, so the Apply button stays above the fold. */}
                <h1 className="mt-6 font-display text-h1 [@media(max-height:820px)]:text-[length:max(2.99rem,min(9.24vw,11svh))] font-light [text-shadow:0_2px_12px_rgba(0,0,0,.3)]">
                  <span className="block">Ctrl. Alt.</span>
                  <span className="block italic text-gold">Escape.</span>
                </h1>

                <p className="mx-auto mt-6 max-w-[760px] font-display text-[clamp(1.35rem,2.4vw,1.9rem)] font-light leading-[1.35] text-white">
                  You bring the dates. We’ll do the rest.
                </p>
                <p className="mx-auto mt-3 max-w-[720px] text-[clamp(1.05rem,1.6vw,1.35rem)] leading-[1.6] text-white/85">
                  Where to stay, what to do, who to call when plans change. Member rates at
                  the properties we work with, a night and a dinner on us, and someone
                  in-country who picks up the phone.
                </p>

                <a
                  href="#apply"
                  className="mt-8 inline-flex h-[64px] items-center justify-center rounded-tile bg-gold px-[2.6rem] text-[0.88rem] font-semibold uppercase tracking-[0.09em] text-charcoal transition-all hover:-translate-y-1 hover:brightness-110"
                >
                  Apply for membership
                </a>
                <p className="mt-3 text-[0.9rem] tracking-[0.04em] text-white/70">
                  Founding membership — $499 a year.
                </p>
              </Container>
            </div>
          </section>

          {/* ---- benefits ---- */}
          <section className="pb-section">
            <Container>
              <BandHead eyebrow="Membership" title="What members get" />
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
                {BENEFITS.map((b, i) => (
                  <Reveal key={b.title} delay={i * 70} className="h-full">
                    <div className="h-full bg-charcoal p-8">
                      <span className="block font-display text-[1.1rem] text-gold">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <h3 className="mt-4 font-display text-h3 font-normal">{b.title}</h3>
                      <p className="mt-3 text-[0.95rem] leading-relaxed text-white/60">{b.body}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </Container>
          </section>

          {/* ---- how we are paid ---- */}
          <section className="border-t border-white/10 py-section">
            <Container>
              <BandHead eyebrow="Plainly" title="How we are paid" />
              <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
                {PAID.map((p, i) => (
                  <Reveal key={p.title} delay={i * 70}>
                    <div className="border-l-[3px] border-gold pl-6">
                      <h3 className="font-display text-h3 font-normal">{p.title}</h3>
                      <p className="mt-3 leading-relaxed text-white/65">{p.body}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </Container>
          </section>

          {/* ---- properties ---- */}
          <section id="properties" className="border-t border-white/10 py-section">
            <Container>
              <BandHead eyebrow="Where members stay" title="Properties" />
              {owned.length > 0 && (
                <p className="mx-auto -mt-6 mb-12 max-w-[60ch] text-center text-[0.95rem] leading-relaxed text-white/70">
                  <b className="font-semibold text-white">Disclosure:</b>{" "}
                  {owned.map((h) => h.name).join(", ")}{" "}
                  {owned.length === 1 ? "is" : "are"} owned by the publisher of this guide.
                </p>
              )}
              {hotels.length > 0 ? (
                <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
                  {hotels.map((hotel, i) => (
                    <Reveal key={hotel.id} delay={(i % 3) * 70}>
                      <HotelCard hotel={hotel} destinationSlug={hotel.destinationSlug} />
                    </Reveal>
                  ))}
                </div>
              ) : (
                <p className="text-center text-white/50">Member properties are being added.</p>
              )}
            </Container>
          </section>

          {/* ---- founding terms ---- */}
          <section className="border-t border-white/10 py-section">
            <Container>
              <BandHead eyebrow="Founding terms" title="What membership costs" />
              <div className="mx-auto max-w-[32rem] overflow-hidden rounded-card bg-white/10 p-px">
                <div className="rounded-[inherit] bg-charcoal p-10 text-center">
                  <span className="text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-gold">
                    Founding members
                  </span>
                  <p className="mt-4 font-display text-[clamp(3rem,6vw,4.5rem)] font-light leading-none">
                    $499<span className="ml-2 font-body text-[1rem] text-white/50">a year</span>
                  </p>
                  <p className="mt-5 leading-relaxed text-white/65">
                    $499 a year, and your rate never goes up.
                  </p>
                </div>
              </div>
              <ul className="mx-auto mt-8 max-w-[60ch] space-y-2 text-center text-[0.9rem] leading-relaxed text-white/50">
                {TERMS.map((t) => <li key={t}>{t}</li>)}
              </ul>
              <p className="mx-auto mt-6 max-w-[60ch] text-center text-[0.9rem] leading-relaxed text-white/50">
                No payment is taken on this page. Every application is reviewed, and accepted
                members receive a payment link by email.
              </p>
            </Container>
          </section>
        </div>

        {/* =========================== Application =========================== */}
        <section id="apply" className="scroll-mt-24 bg-sand py-section">
          <Container>
            <div className="mx-auto max-w-[44rem]">
              <div className="mb-10 text-center">
                <span className="mb-4 inline-block text-[0.78rem] font-semibold uppercase tracking-[0.4em] [text-indent:0.4em] text-green">
                  Apply
                </span>
                <h2 className="font-display text-h2 font-normal text-navy">Apply for a place</h2>
                <p className="mx-auto mt-6 max-w-[52ch] text-lede text-ink/55">
                  Tell us who you are and where you want to go. We read every application
                  and reply by email.
                </p>
              </div>
              <MembershipApplyForm destinations={destinations.map((d) => d.name)} />
            </div>
          </Container>
        </section>
      </main>

      <SiteFooter destination={destination} />
    </>
  );
}

/** SectionHead, recoloured for the charcoal band. */
function BandHead({ eyebrow, title, lede }) {
  return (
    <div className="mx-auto mb-[clamp(2.75rem,5vw,4.25rem)] max-w-[52rem] text-center">
      <span className="mb-4 inline-block text-[0.78rem] font-semibold uppercase tracking-[0.4em] [text-indent:0.4em] text-gold">
        {eyebrow}
      </span>
      <h2 className="font-display text-h2 font-normal text-white">{title}</h2>
      {lede && <p className="mx-auto mt-6 max-w-[60ch] text-lede text-white/55">{lede}</p>}
    </div>
  );
}
