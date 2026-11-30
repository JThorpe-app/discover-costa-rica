"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

/**
 * Glass navigation. Transparent over the hero, solid everywhere else.
 * `transparent` should only be true on pages that open with a full-bleed image.
 */

const NAV = [
  { label: "Where to Stay", href: "hotels" },
  { label: "Things to Do", href: "#do" },
  { label: "Restaurants", href: "#eat" },
  { label: "Travel Guide", href: "#guide" },
  { label: "Membership", href: "/membership" },
];

function Mark({ className = "" }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.6"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="45" cy="17" r="6.5" />
      <path d="M23 47V27" />
      <path d="M23 27c-6-5-13-5-18-1 4-7 13-8 18-3" />
      <path d="M23 27c6-5 13-5 18-1-4-7-13-8-18-3" />
      <path d="M23 27c-5 1-9 5-11 10 1-8 5-12 11-13" />
      <path d="M6 54c4 0 4 3 8 3s4-3 8-3 4 3 8 3 4-3 8-3 4 3 8 3" />
    </svg>
  );
}

export default function SiteHeader({ destination, transparent = false }) {
  const [stuck, setStuck] = useState(!transparent);
  const [open, setOpen] = useState(false);
  const headerRef = useRef(null);
  const base = `/${destination.slug}`;

  useEffect(() => {
    if (!transparent) return;
    const onScroll = () => setStuck(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [transparent]);

  // Publish the unscrolled header height as --header-h so a full-bleed hero
  // can pad itself clear of the fixed header. The height depends on content
  // (the destination name wraps at some widths), so it is measured, not
  // hard-coded. Only the unscrolled height is recorded: the hero is at the
  // top of the page, and updating it while scrolled would shift the layout.
  useEffect(() => {
    const el = headerRef.current;
    if (!el || stuck && transparent) return;
    const set = () =>
      document.documentElement.style.setProperty("--header-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stuck, transparent]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  // "/x" = site-wide page; "#x" = section of this destination; "x" = page under it.
  const href = (target) =>
    target.startsWith("/") ? target : target.startsWith("#") ? `${base}${target}` : `${base}/${target}`;

  return (
    <>
      <header
        ref={headerRef}
        className={`fixed inset-x-0 top-0 z-50 border-b backdrop-blur-[24px] transition-all duration-500 ${
          stuck
            ? "border-white/10 bg-navy/85 shadow-[0_10px_40px_rgba(7,27,41,.22)]"
            : "border-white/[0.08] bg-navy/[0.15]"
        }`}
      >
        <div
          className={`mx-auto flex w-[min(100%-5.5rem,94rem)] items-center gap-8 transition-all duration-500 ${
            stuck ? "py-4" : "py-[calc(1.9rem-5px)]"
          }`}
        >
          <Link href={base} className="flex items-center gap-4 text-white">
            <span
              className={`grid shrink-0 place-items-center rounded-full border-2 border-white/70 transition-all duration-500 ${
                stuck ? "h-[2.8rem] w-[2.8rem]" : "h-[3.4rem] w-[3.4rem]"
              }`}
            >
              <Mark className="h-[62%] w-[62%]" />
            </span>
            <span className="leading-none">
              <span className="block text-[0.82rem] font-bold uppercase tracking-[0.15em]">Discover</span>
              <span className="block text-[1.08rem] font-bold uppercase leading-[1.08] tracking-[0.09em]">
                {destination.name}
              </span>
              <span className="mt-[0.3rem] block text-[0.52rem] uppercase tracking-[0.34em] text-white/80">
                {destination.country?.name ?? "Costa Rica"}
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="ml-auto hidden items-center gap-[2.4rem] xl:flex">
            {NAV.map(({ label, href: target }) => (
              <Link
                key={label}
                href={href(target)}
                className="whitespace-nowrap border-b-[1.5px] border-transparent pb-[3px] text-[15px] font-medium uppercase tracking-[0.13em] text-white transition-colors hover:border-green"
              >
                {label}
              </Link>
            ))}
          </nav>

          <Link
            href={`${base}#plan`}
            className="ml-auto hidden h-14 shrink-0 items-center whitespace-nowrap rounded-tile bg-green px-[0.55rem] min-[1440px]:px-[1.9rem] text-[0.82rem] font-semibold uppercase tracking-[0.11em] text-white shadow-cta transition-all hover:-translate-y-0.5 hover:bg-green-hi xl:ml-0 xl:inline-flex"
          >
            Plan Your Trip
          </Link>

          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="ml-auto grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur-md xl:hidden"
          >
            <Menu size={18} />
          </button>
        </div>
      </header>

      <div
        className={`fixed inset-0 z-[60] overflow-y-auto bg-abyss/[0.97] p-7 backdrop-blur-xl transition-transform duration-500 xl:hidden ${
          open ? "translate-y-0" : "-translate-y-full"
        }`}
        aria-hidden={!open}
      >
        <div className="mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white"
          >
            <X size={20} />
          </button>
        </div>
        {[...NAV, { label: "Plan Your Trip", href: "#plan" }].map(({ label, href: target }) => (
          <Link
            key={label}
            href={href(target)}
            onClick={() => setOpen(false)}
            className="block border-b border-white/10 py-3.5 text-[0.95rem] uppercase tracking-[0.13em] text-white"
          >
            {label}
          </Link>
        ))}
      </div>
    </>
  );
}
