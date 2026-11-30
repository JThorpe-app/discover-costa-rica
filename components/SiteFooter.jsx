import Link from "next/link";

export default function SiteFooter({ destination }) {
  const base = `/${destination.slug}`;
  return (
    <footer className="bg-abyss py-16 text-white/60">
      <div className="mx-auto w-[min(100%-3rem,theme(maxWidth.container))]">
        <div className="flex flex-wrap items-start justify-between gap-10">
          <div className="max-w-[34ch]">
            <span className="block font-display text-[1.05rem] uppercase tracking-[0.17em] text-white">
              Discover {destination.name}
            </span>
            <span className="mt-1.5 block text-[0.62rem] uppercase tracking-[0.34em] text-white/45">
              {destination.country?.name ?? "Costa Rica"}
            </span>
            <p className="mt-5 text-[0.9rem] leading-relaxed">
              An owner-operated guide to {destination.name}.
            </p>
          </div>

          <nav className="flex flex-wrap gap-x-12 gap-y-3 text-[0.9rem]">
            <Link href={`${base}/hotels`} className="hover:text-white">Hotels</Link>
            <Link href={`${base}#discover`} className="hover:text-white">Discover</Link>
            <Link href="/membership" className="hover:text-white">Membership</Link>
            <Link href="/login" className="hover:text-white">Admin</Link>
          </nav>
        </div>

        <div className="mt-12 border-t border-white/10 pt-6 text-[0.78rem] text-white/40">
          <p>© {new Date().getFullYear()} Discover Costa Rica. An owner-operated guide to {destination.name}.</p>
          <p className="mt-2">
            Disclosure: Layan Hotel &amp; Spa is owned by the publisher of this site.
          </p>
        </div>
      </div>
    </footer>
  );
}
