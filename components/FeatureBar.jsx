import Link from "next/link";

/**
 * The floating glass ribbon across the base of the hero.
 * Each item links to the section it names, so it doubles as first navigation.
 */

const FEATURES = [
  { title: "Beautiful Beaches", detail: "Unforgettable views", href: "#beaches", icon: "beach" },
  { title: "Amazing Wildlife", detail: "See it in the wild", href: "#wildlife", icon: "wildlife" },
  { title: "Adventure & Nature", detail: "Explore more", href: "#do", icon: "adventure" },
  { title: "Local Flavor", detail: "Great food & vibes", href: "#eat", icon: "food" },
  { title: "Pura Vida", detail: "Pure life", href: "#guide", icon: "heart" },
];

const PATHS = {
  beach: (
    <>
      <path d="M32 50V26" />
      <path d="M32 26c-7-6-16-6-22-1 5-8 16-10 22-3" />
      <path d="M32 26c7-6 16-6 22-1-5-8-16-10-22-3" />
      <path d="M6 58c4 0 4 3 8 3s4-3 8-3 4 3 8 3 4-3 8-3 4 3 8 3" />
    </>
  ),
  wildlife: (
    <>
      <circle cx="32" cy="32" r="24" />
      <circle cx="23" cy="28" r="3.5" />
      <circle cx="41" cy="28" r="3.5" />
      <path d="M26 41c3 3.5 9 3.5 12 0" />
    </>
  ),
  adventure: (
    <>
      <rect x="6" y="18" width="52" height="34" rx="5" />
      <path d="M22 18l5-8h10l5 8" />
      <circle cx="32" cy="35" r="9" />
    </>
  ),
  food: <path d="M18 8v20a6 6 0 0 0 6 6h1v22M25 8v22M46 8c-5 0-8 7-8 15s3 15 8 15 8-7 8-15-3-15-8-15zM46 38v18" />,
  heart: <path d="M32 54S8 40 8 24a13 13 0 0 1 24-7 13 13 0 0 1 24 7c0 16-24 30-24 30z" />,
};

export default function FeatureBar({ base = "" }) {
  return (
    <div className="absolute bottom-10 left-1/2 z-[4] w-[min(100%-3rem,theme(maxWidth.container))] -translate-x-1/2 rounded-card border border-white/[0.14] bg-navy/30 shadow-[0_24px_60px_rgba(7,27,41,.34)] backdrop-blur-[22px]">
      <ul className="flex snap-x snap-mandatory gap-6 overflow-x-auto px-9 py-6 [-ms-overflow-style:none] [scrollbar-width:none] sm:grid sm:grid-cols-3 sm:gap-7 sm:overflow-visible lg:grid-cols-5 [&::-webkit-scrollbar]:hidden">
        {FEATURES.map(({ title, detail, href, icon }) => (
          <li key={title} className="min-w-[12rem] shrink-0 snap-start sm:min-w-0">
            <Link href={`${base}${href}`} className="group flex items-center gap-4">
              <svg
                viewBox="0 0 64 64"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-[2.4rem] w-[2.4rem] shrink-0 text-green transition-transform group-hover:-translate-y-[3px]"
                aria-hidden="true"
              >
                {PATHS[icon]}
              </svg>
              <span className="min-w-0">
                <span className="block text-[0.86rem] font-bold uppercase tracking-[0.06em] text-white">
                  {title}
                </span>
                <span className="mt-[0.15rem] block text-[0.86rem] text-white/70">{detail}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
