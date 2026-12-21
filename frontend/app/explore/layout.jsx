// The frame of the public 3D story at /explore: its own fonts and styles, dark only, no dashboard menu (AppShell
// leaves /explore out) and no login (proxy.js leaves it out). Fonts are served from this app, no request to Google.
import { JetBrains_Mono, Plus_Jakarta_Sans, Syne } from "next/font/google";

import "@/explore/explore.css";

const display = Syne({ variable: "--font-display", subsets: ["latin"], weight: ["700", "800"], display: "swap" });
const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"], weight: ["300", "400", "500", "600",
  "700", "800"], display: "swap" });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500", "600", "700"],
  display: "swap" });

export const metadata = { title: "The Market Connectome" };

// Puts the three fonts (as --font-display, --font-body, --font-mono) and the colours on the story's wrapper only.
export default function ExploreLayout({ children }) {
  return <div className={`explore-root ${display.variable} ${body.variable} ${mono.variable}`}>{children}</div>;
}
