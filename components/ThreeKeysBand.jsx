import Link from "next/link";
import { Container, Reveal } from "./ui";

/**
 * Three Keys teaser on a destination homepage, linking to /membership.
 * Same charcoal-and-gold as the /membership band. All copy is lifted from
 * /membership; keep it in step with that page rather than writing new lines
 * here (and the same voice rules: members apply, never "book" or "sign up").
 */
export default function ThreeKeysBand() {
  return (
    <section aria-labelledby="three-keys-band" className="bg-charcoal py-section text-center text-white">
      <Container>
        <Reveal>
          <div className="mb-3 flex items-center justify-center gap-4 sm:gap-6">
            <i className="block h-[2px] w-[clamp(1.25rem,4vw,3.6rem)] bg-gold" />
            <span className="whitespace-nowrap text-[0.95rem] font-semibold uppercase tracking-[0.55em] [text-indent:0.55em]">
              Three Keys
            </span>
            <i className="block h-[2px] w-[clamp(1.25rem,4vw,3.6rem)] bg-gold" />
          </div>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.3em] [text-indent:0.3em] text-white/55">
            The Costa Rica insider membership
          </p>

          <h2 id="three-keys-band" className="mt-7 font-display text-h2 font-light">
            <span className="block">You bring the dates.</span>
            <span className="block italic text-gold">We’ll do the rest.</span>
          </h2>

          <p className="mx-auto mt-6 max-w-[60ch] text-[clamp(1rem,1.4vw,1.2rem)] leading-[1.6] text-white/80">
            Where to stay, what to do, who to call when plans change.
          </p>
          <p className="mt-2 text-[0.95rem] tracking-[0.04em] text-white/60">
            Founding membership — $499 a year.
          </p>

          <Link
            href="/membership"
            className="mt-9 inline-flex h-14 items-center justify-center rounded-tile bg-gold px-[2.2rem] text-[0.82rem] font-semibold uppercase tracking-[0.09em] text-charcoal transition-all hover:-translate-y-1 hover:brightness-110"
          >
            Apply for membership
          </Link>
        </Reveal>
      </Container>
    </section>
  );
}
