// The picture shown when someone shares /explore (Open Graph and Twitter / X cards): 1200 × 630, dark background,
// "MARKETLENS" in Syne, "The Market Connectome" and three stat chips. Next.js draws it once at build time.
// The font file is in explore/fonts (Syne ExtraBold, SIL Open Font License, see explore/fonts/OFL.txt): the
// picture maker cannot read the .woff2 files next/font makes, and the build must not need the internet.
// The colours are the same as explore.css (--bg-deep and the accents); CSS variables cannot be used in this picture.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

import { facts, share } from "@/explore/content";

export const alt = share.imageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const COLOURS = { bg: "#020617", text: "#ffffff", muted: "#94a3b8", cyan: "#38bdf8", violet: "#c084fc",
  emerald: "#34d399" };

// The three chips under the title.
const CHIPS = [
  { value: String(facts.modules), label: "Modules", colour: COLOURS.cyan },
  { value: facts.testsPassed.toLocaleString("en-IN"), label: "Tests passed", colour: COLOURS.emerald },
  { value: "PAPER", label: "By default", colour: COLOURS.violet },
];

// Draw the picture.
export default async function OpengraphImage() {
  const syne = await readFile(join(process.cwd(), "explore/fonts/syne-latin-800-normal.woff"));
  return new ImageResponse(
    (
      <div style={{
        width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center",
        justifyContent: "center", color: COLOURS.text, fontFamily: "Syne",
        backgroundColor: COLOURS.bg,
        backgroundImage: "radial-gradient(circle at 50% 30%, rgba(192, 132, 252, 0.30), transparent 55%), "
          + "radial-gradient(circle at 15% 85%, rgba(56, 189, 248, 0.22), transparent 50%), "
          + "radial-gradient(circle at 88% 80%, rgba(244, 63, 94, 0.16), transparent 45%)",
      }}>
        <div style={{ fontSize: 76, letterSpacing: 12, paddingLeft: 12 }}>MARKETLENS</div>
        <div style={{ marginTop: 12, fontSize: 40, color: COLOURS.cyan, letterSpacing: 4 }}>The Market Connectome</div>
        <div style={{ display: "flex", gap: 28, marginTop: 64 }}>
          {CHIPS.map((chip) => (
            <div key={chip.label} style={{
              display: "flex", flexDirection: "column", alignItems: "center", padding: "18px 34px",
              borderRadius: 24, border: `2px solid ${chip.colour}`, backgroundColor: "rgba(255, 255, 255, 0.04)",
            }}>
              <div style={{ fontSize: 44, color: chip.colour }}>{chip.value}</div>
              <div style={{ fontSize: 20, color: COLOURS.muted, letterSpacing: 3, textTransform: "uppercase" }}>
                {chip.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Syne", data: syne, weight: 800, style: "normal" }] },
  );
}
