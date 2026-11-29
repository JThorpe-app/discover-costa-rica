/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        green: {
          DEFAULT: "#84B53F",
          hi: "#92C84A",
        },
        navy: "#0B1F35",
        abyss: "#071B29",
        sand: "#F5F3EE",
        ink: "#111827",
        ocean: "#0F4C81",
        rainforest: "#2E7D32",
        palm: "#43A047",
        turquoise: "#1FA8A0",
        shallow: "#7FD5CE",
        sunrise: "#E9A23B",
        // Three Keys band — dark charcoal with a gold accent, /membership only.
        charcoal: "#17171a",
        gold: "#c8a560",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      fontSize: {
        h1: ["clamp(2.99rem, 9.24vw, 8.36rem)", { lineHeight: "1.04", letterSpacing: "-0.02em" }],
        h2: ["clamp(2.25rem, 4.6vw, 3.75rem)", { lineHeight: "1.08", letterSpacing: "-0.02em" }],
        h3: ["clamp(1.3125rem, 2vw, 1.6875rem)", { lineHeight: "1.2" }],
        lede: ["clamp(1.02rem, 1.4vw, 1.2rem)", { lineHeight: "1.65" }],
      },
      spacing: { section: "clamp(4.75rem, 9vw, 8.75rem)" },
      maxWidth: { container: "82rem" },
      borderRadius: { card: "24px", tile: "16px" },
      boxShadow: {
        soft: "0 2px 10px rgba(7,27,41,.06)",
        lift: "0 30px 60px rgba(7,27,41,.16)",
        cta: "0 18px 44px rgba(132,181,63,.44)",
      },
      transitionTimingFunction: { ease: "cubic-bezier(.2,.8,.3,1)" },
    },
  },
  plugins: [],
};
