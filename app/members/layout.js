/**
 * /members is installable as the "Three Keys" home-screen app
 * (public/manifest.json, public/sw.js, components/InstallPrompt.jsx).
 * iOS ignores most of the manifest, so the apple-* tags below carry the
 * name, icon and standalone mode there.
 */
export const metadata = {
  title: "Members | Discover Costa Rica",
  robots: { index: false, follow: false },
  manifest: "/manifest.json",
  applicationName: "Three Keys",
  appleWebApp: { capable: true, title: "Three Keys", statusBarStyle: "black" },
  icons: { apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  other: { "mobile-web-app-capable": "yes" },
};

export const viewport = { themeColor: "#17171a" };

export default function MembersLayout({ children }) {
  return children;
}
