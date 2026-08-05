import Link from "next/link";
import FeatureBar from "./FeatureBar";
import { Scene } from "./ui";

/**
 * Hero — the approved design: centred, Fraunces headline, green rules,
 * white COSTA RICA, two 74px buttons, floating feature ribbon.
 *
 * Every string comes from the destination row. No destination name is
 * hardcoded here, which is what lets Arenal reuse this untouched.
 */
export default function Hero({ destination }) {
  const base = `/${destination.slug}`;

  return (
    <section className="relative flex min-h-[720px] items-center justify-center overflow-hidden text-white [height:100svh]">
      <div className="absolute inset-0 z-0">
        {destination.heroUrl ? (
          <img
            src={destination.heroUrl}
            alt={`${destination.name}, ${destination.country?.name ?? "Costa Rica"}`}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover [filter:saturate(1.1)_contrast(1.05)]"
          />
        ) : (
          <Scene sky="dawn" />
        )}
      </div>

      {/* Light scrim only — the photograph should stay bright. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[2] bg-[linear-gradient(180deg,rgba(8,20,33,.22)_0%,rgba(8,20,33,.04)_38%,rgba(8,20,33,.34)_100%)]"
      />

      <div className="relative z-[3] w-full pb-[calc(5rem+220px)] pt-36 text-center">
        <div className="mx-auto w-[min(100%-3rem,theme(maxWidth.container))]">
          <div className="mb-5 flex items-center justify-center gap-6">
            <i className="block h-[2px] w-[clamp(2rem,4vw,3.6rem)] bg-green" />
            <span className="text-[clamp(1.05rem,1.7vw,1.45rem)] font-semibold uppercase tracking-[0.55em] [text-indent:0.55em]">
              Discover
            </span>
            <i className="block h-[2px] w-[clamp(2rem,4vw,3.6rem)] bg-green" />
          </div>

          <h1 className="font-display text-h1 font-light [text-shadow:0_2px_12px_rgba(0,0,0,.25)]">
            {destination.name}
            <span className="mt-[1.1rem] block font-body text-[clamp(1.15rem,2.3vw,2rem)] font-semibold uppercase tracking-[0.42em] [text-indent:0.42em] [text-shadow:none]">
              {destination.country?.name ?? "Costa Rica"}
            </span>
          </h1>

          <p className="mx-auto mt-13 max-w-[600px] text-[clamp(1.05rem,1.6vw,1.45rem)] leading-[1.5] text-white/95 [margin-top:3.25rem] [text-shadow:0_2px_12px_rgba(0,0,0,.25)]">
            {destination.tagline ?? "Everything you need to plan the perfect Costa Rica vacation."}
          </p>

          <div className="mt-15 flex flex-wrap justify-center gap-6 [margin-top:3.75rem]">
            <Link
              href={`${base}#plan`}
              className="inline-flex h-[74px] items-center justify-center gap-3 rounded-tile bg-green px-[2.9rem] text-[0.92rem] font-semibold uppercase tracking-[0.09em] text-white shadow-cta brightness-105 transition-all hover:-translate-y-1 hover:bg-green-hi hover:shadow-[0_28px_64px_rgba(132,181,63,.52)]"
            >
              <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.5"
                strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                <path d="M32 56V28" />
                <path d="M32 28c-8-7-18-7-25-1 6-9 18-11 25-4" />
                <path d="M32 28c8-7 18-7 25-1-6-9-18-11-25-4" />
              </svg>
              Plan Your Trip
            </Link>
            <Link
              href={`${base}/hotels`}
              className="inline-flex h-[74px] items-center justify-center rounded-tile border-[1.5px] border-white/85 bg-white/[0.08] px-[2.9rem] text-[0.92rem] font-semibold uppercase tracking-[0.09em] text-white shadow-[0_18px_44px_rgba(7,27,41,.38)] backdrop-blur-md transition-all hover:-translate-y-1 hover:bg-white hover:text-ink"
            >
              Find the Perfect Hotel
            </Link>
          </div>
        </div>
      </div>

      <FeatureBar base={base} />
    </section>
  );
}
