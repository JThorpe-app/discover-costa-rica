"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Shared primitives. If a section needs a value that isn't here or in
 * tailwind.config.js, add it here rather than inline — that's what keeps
 * spacing and type consistent across pages.
 */

export function Container({ className = "", children }) {
  return (
    <div className={`mx-auto w-[min(100%-3rem,theme(maxWidth.container))] ${className}`}>
      {children}
    </div>
  );
}

const TONES = {
  light: "bg-white text-ink",
  sand: "bg-sand text-ink",
  ink: "bg-abyss text-white",
};

export function Section({ id, tone = "light", className = "", children }) {
  return (
    <section id={id} className={`py-section ${TONES[tone]} ${className}`}>
      <Container>{children}</Container>
    </section>
  );
}

export function SectionHead({ eyebrow, title, lede, align = "center" }) {
  return (
    <div
      className={`mb-[clamp(2.75rem,5vw,4.25rem)] max-w-[52rem] ${
        align === "center" ? "mx-auto text-center" : ""
      }`}
    >
      {eyebrow && (
        <span className="mb-4 inline-block text-[0.78rem] font-semibold uppercase tracking-[0.4em] [text-indent:0.4em] text-green">
          {eyebrow}
        </span>
      )}
      <h2 className="font-display text-h2 font-normal text-navy">{title}</h2>
      {lede && (
        <p className={`mt-6 max-w-[60ch] text-lede text-ink/55 ${align === "center" ? "mx-auto" : ""}`}>
          {lede}
        </p>
      )}
    </div>
  );
}

export function Grid({ cols = 3, className = "", children }) {
  const map = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" };
  return <div className={`grid grid-cols-1 gap-7 ${map[cols]} ${className}`}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Scene — drawn stand-in for a photograph that doesn't exist yet.     */
/* Not a grey box: an unfinished page still reads as designed.         */
/* ------------------------------------------------------------------ */
const SKIES = {
  dawn: "linear-gradient(180deg,#123a5f 0%,#3a6d8d 34%,#c98a53 68%,#e9a23b 86%,#f6d9a6 100%)",
  sea: "linear-gradient(180deg,#0F4C81 0%,#1573a4 42%,#1FA8A0 74%,#7FD5CE 100%)",
  jungle: "linear-gradient(180deg,#0b3a1f 0%,#1c5c2c 42%,#2E7D32 72%,#43A047 100%)",
  sand: "linear-gradient(180deg,#1FA8A0 0%,#7FD5CE 30%,#e8dcc0 58%,#F5F3EE 100%)",
  dusk: "linear-gradient(180deg,#04182c 0%,#0F4C81 46%,#8a4f3a 82%,#E9A23B 100%)",
};

const RIDGE_NEAR =
  "M0,140 C60,96 118,120 170,88 C228,52 272,86 330,66 C392,44 430,84 494,72 C556,60 604,26 668,48 C726,68 764,44 820,58 C880,72 940,44 1000,60 L1000,200 L0,200 Z";
const RIDGE_FAR =
  "M0,150 C70,120 130,142 200,118 C280,90 330,120 400,104 C470,88 520,116 590,100 C660,84 720,110 790,94 C860,78 930,104 1000,88 L1000,200 L0,200 Z";
const HEADLAND =
  "M0,120 C40,118 74,106 96,84 C120,60 148,52 178,60 C214,70 236,96 240,124 L240,200 L0,200 Z";

export function Scene({ sky = "dawn" }) {
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden" style={{ background: SKIES[sky] }}>
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[22%] h-[34%] w-full">
        <path d={RIDGE_FAR} fill="#123f5f" opacity=".5" />
      </svg>
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[12%] h-[42%] w-full">
        <path d={RIDGE_NEAR} fill="#10402c" opacity=".85" />
      </svg>
      <svg viewBox="0 0 240 200" preserveAspectRatio="none" className="absolute bottom-0 right-0 h-[30%] w-[38%]">
        <path d={HEADLAND} fill="#07281a" />
      </svg>
      <div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(22% 30% at 74% 26%,rgba(255,240,214,.85),transparent 70%)",
          mixBlendMode: "screen",
        }}
      />
    </div>
  );
}

/** Photo if it loads, Scene if it doesn't. Pass src={null} for empty slots. */
export function Media({ src, alt, sky = "dawn", className = "" }) {
  const [failed, setFailed] = useState(!src);
  if (failed) return <Scene sky={sky} />;
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      loading="lazy"
      decoding="async"
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

/** Scroll-triggered entrance. Respects reduced motion. */
export function Reveal({ delay = 0, className = "", children }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(true);
    const io = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && (setShown(true), io.unobserve(el)),
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-[900ms] ease-ease ${
        shown ? "translate-y-0 opacity-100" : "translate-y-7 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}
