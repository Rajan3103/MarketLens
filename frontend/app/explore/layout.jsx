// The frame of the public 3D story at /explore: its own fonts and styles, dark only, no dashboard menu (AppShell
// leaves /explore out) and no login (proxy.js leaves it out). Fonts are served from this app, no request to Google.
// The metadata gives search engines and shared links (Open Graph, Twitter / X) the title, the description and the
// picture from opengraph-image.jsx. SITE_URL (in .env.local) is the site's public address, so shared links point to
// it; without it they point to http://localhost:3000.
import { JetBrains_Mono, Plus_Jakarta_Sans, Syne } from "next/font/google";

import { share } from "@/explore/content";
import "@/explore/explore.css";

const display = Syne({ variable: "--font-display", subsets: ["latin"], weight: ["700", "800"], display: "swap" });
const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"], weight: ["300", "400", "500", "600",
  "700", "800"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500", "600", "700"],
  display: "swap" });

const SITE_URL = process.env.SITE_URL || "http://localhost:3000";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { absolute: share.title },            // not "… · MarketLens" from the dashboard's title template
  description: share.description,
  alternates: { canonical: "/explore" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    url: "/explore",
    siteName: "MarketLens",
    title: share.title,
    description: share.description,
  },
  twitter: {
    card: "summary_large_image",
    title: share.title,
    description: share.description,
    images: [{ url: "/explore/opengraph-image", alt: share.imageAlt }],
  },
};

// The browser bar colour on phones: the story's dark background.
export const viewport = { themeColor: "#020617" };

// Puts the three fonts (as --font-display, --font-body, --font-mono) and the colours on the story's wrapper only.
export default function ExploreLayout({ children }) {
  return <div className={`explore-root ${display.variable} ${body.variable} ${mono.variable}`}>{children}</div>;
}
