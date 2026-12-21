# MarketLens 3D Website Prompts (version 3, corrected)

**What this builds:** a 3D story website for MarketLens in the style of octoflow-connectome.vercel.app, at the page
`/explore` inside `frontend/`.

**What changed from version 2:**
- No "+670%" result: 670% is only the example in the ETF page's "Check a claim" tab, so chapter 13 tells that story,
  with a real number from your own backtest.
- Payoff curves and sample equity lines are worked out in Python (with pytest) and saved as `explore/data.json`.
  The page only reads and adds them up.
- The exact learning note is shown under every result widget.
- Prompt 4 now has every scene method the later prompts use.
- The tests run with `npm test` and Playwright, with no new test packages.
- `robots` allows only `/explore`.
- The HUD has no made-up numbers; samples say "sample".
- The card copies the real site's values, with no blur on phones.
- Arrow keys ignore text boxes and sliders.
- The docs are updated in the last prompt.

**What Octoflow is (measured on the live site):**
- A long scrolling story with "Prev / 01 / 27 / Next" at the top, arrow keys and an Auto-Tour.
- A full-screen three.js scene of glowing particle creatures on deep navy, with bloom.
- One glass card per chapter. It has:
  - a cyan mono kicker ("01 // THE ALIEN BRAIN")
  - a Syne 800 headline
  - a white lead and a grey paragraph
  - stats with a coloured left border
- A HUD: system lines bottom left, "Synaptic Pulse" and "Free Orbit" bottom centre, progress bottom right.
- **Fonts:** Syne 700/800 (headings), Plus Jakarta Sans (text), JetBrains Mono (labels, buttons 11 px).
- **Card:** background `rgba(3,7,18,0.68)`, radius 20 px, shadow `0 20px 60px rgba(0,0,0,0.78), 0 0 36px rgba(3,7,18,0.85)`, no blur.
- **Pill buttons:** `rgba(255,255,255,0.04)` fill, `1px solid rgba(255,255,255,0.08)`, radius 999 px, mono 11 px.

| Use | Colour |
| --- | --- |
| Background | #020617 |
| Cyan | #38bdf8 |
| Emerald | #34d399 |
| Gold | #facc15 |
| Rose | #f43f5e |
| Violet | #c084fc |
| Muted text | #94a3b8 |
| Dim text | #475569 (decoration only: below 4.5:1 on the background) |

**The MarketLens version: a market connectome.**
- A glowing particle core (the market).
- 12 particle tentacles, one per module, each ending in its own particle shape.
- 20 chapters, from the problem, through every module, to "All 12 modules working as one".

**Rules that still apply:**
- One new package only: `three`, pinned exactly, loaded only on `/explore`.
- The page never calls `/api` and works without keys.
- `/explore` is a stated exception to the "theme tokens only" rule: its colours live only in `explore/explore.css`.

**How to use:**
- Paste the prompts into Claude Code one at a time, in order, in the MarketLens repo.
- Open `/explore` in the browser after each one.
- Commit after each prompt that works, with yourself as the author.

---

## Prompt 1 — The /explore page, outside the dashboard frame and login

```
In frontend/, add a public story page at /explore for the new 3D MarketLens website.

- Add the package three (latest stable, pinned exactly in package.json, no ^). No other new packages.
  Explain in the summary why it is needed (WebGL 3D drawing in the browser) and that it is loaded only on /explore.
- Create frontend/app/explore/ with page.jsx and a layout.jsx that loads its own fonts with next/font:
  Syne (700, 800) for headings, Plus Jakarta Sans (300-800) for text, JetBrains Mono (400-700) for labels and numbers.
  Expose them as --font-display, --font-body, --font-mono on the .explore-root wrapper only.
- components/AppShell.jsx already shows /login without the sidebar and top bar. Do the same for every path that
  starts with /explore: render the children alone, full screen, no sidebar, no top bar, no command palette, and do
  not remember it in "recent pages" (lib/recentPages.js).
- proxy.js: add explore to the matcher's exclusions (next to login) so /explore and everything under it
  (e.g. /explore/opengraph-image) never redirects to /login. The page is public and must never call /api.
- Put all the site's code under frontend/explore/ (not inside app/, so it is not routed):
  frontend/explore/scene/       plain three.js, no React (one class per object)
  frontend/explore/chapters/    one React component per chapter card and widget
  frontend/explore/hud/         top bar, HUD, controls, progress
  frontend/explore/content.js   ALL text and numbers of the site
  frontend/explore/data.json    numbers made by Python (Prompt 2b); never edited by hand
  frontend/explore/explore.css  the site's own styles (imported only by app/explore/layout.jsx)
- explore.css colours as CSS variables on .explore-root:
  --bg-deep #020617, --text-pure #fff, --text-muted #94a3b8, --text-dim #475569,
  --accent-cyan #38bdf8, --accent-emerald #34d399, --accent-gold #facc15, --accent-rose #f43f5e,
  --accent-violet #c084fc. Dark only, it ignores the dashboard's light/dark toggle.
  --text-dim is for decoration only (lines, dots), never for text you must read: it is below 4.5:1.
  This page is the one stated exception to "theme tokens only"; these colours are used nowhere else.
- package.json "test": make it run lib/*.test.mjs AND explore/*.test.mjs.
- Add an "Explore the 3D tour" link on the dashboard Home page that opens /explore.
- A comment above every function and component, in simple English.
Run npm run lint, npm test and npm run build in frontend/ and make sure they pass.
```

## Prompt 2 — The content file (all 20 chapters)

```
Write frontend/explore/content.js. Every word on the site comes from here; numbers come from the README or from
explore/data.json (Prompt 2b), never invented. Read README.md now for the current test count, table count,
migration range, scheduler job count and the 9 GUARD rules.

Export `chapters`, an array of 20 objects:
{ id, kicker, title, lead, body, stats: [{value, label, color}], accent, interactive, camera, target }
kicker looks like "01 // THE MARKET NEVER SLEEPS" (number, two slashes, upper case).
accent is one of cyan, emerald, gold, rose, violet. camera and target are [x, y, z] (fill them in Prompt 4).
Any number that is an example and not a fact gets the word "sample" or "illustrative" next to it.

The 20 chapters:
01 // THE MARKET NEVER SLEEPS: "Thousands of Instruments. One Lens." Stats: 12 Modules, NSE + BSE, PAPER by default.
02 // THE RETAIL TRAP: "Why Manual Trading Breaks Down." Many screens, emotional exits, late entries, no records.
   Stats: 6+ tabs, seconds late, 0 journal.
03 // DATA FLOWS IN: "Every Tick Has a Path." Dhan API v2 quotes and option chains, yfinance daily prices,
   TradingView / Chartink webhooks. Stats: 3 sources, 1-min candles, PostgreSQL 18.
04 // THE CLEANING LAYER: "Bad Prices Never Reach a Backtest." Yahoo price-error repair, DEMO data always labelled
   and never mixed with real prices. Stats: table count from README, migration range from README, DEMO labelled.
05 to 16: one chapter per module, MOD-01 to MOD-12, in README order. For each: kicker "05 // MODULE 01",
   title is the module name plus a nickname ("Module 01: The Market Radar", "Module 02: The Chain Reader",
   "Module 03: The Archivist", "Module 04: The Time Machine", "Module 05: The Replay Room",
   "Module 06: The Proving Ground", "Module 07: The Signal Smith", "Module 08: The Momentum Engine",
   "Module 09: The ETF Rotator", "Module 10: The Ledger", "Module 11: The Autopilot", "Module 12: The Messenger"),
   lead = the module's one-line description from the README, two metric tiles that describe what the module does
   (e.g. "Expected move" / "ATM straddle", "Top-K" / "after tax"; no speed or return claims unless they are in the
   README), and a group tag (Market & Data, Options Testing, Indicator & Portfolio, Control Centre).
   Chapter 13 (MOD-09) tells the "Check a claim" story: title stays "Module 09: The ETF Rotator", lead
   "Someone says a strategy made 670%. MarketLens checks it.", and the stats show three values from data.json:
   the claimed return, the same rules without costs, and with costs and tax, each with its period.
   Never present 670% as a MarketLens result.
17 // THE KILL SWITCH: "Pull the Plug. Everything Stops." Kill switch at the daily loss limit, live orders wait for
   Confirm, live only after a saved backtest + 10 forward-test days.
18 // GUARD RAILS: "Nine Rules Between You and a Bad Day." The 9 GUARD rules from the README.
19 // PRODUCTION VERIFICATION: "Engineered, Tested, Logged." Stats: tests passed (README), scheduler jobs (README),
   no look-ahead (tested).
20 // ALL 12 MODULES WORKING AS ONE: final dashboard chapter (Prompt 13).

Also export:
- brand ("MARKETLENS", sub "MARKET CONNECTOME"), hud labels, links (GitHub https://github.com/Rajan3103/MarketLens,
  dashboard "/")
- historicalNote: exactly "Historical analysis for learning, not a live trading recommendation." (shown under every
  widget that shows a payoff, backtest, equity line or signal)
- disclaimer: "Historical analysis for learning. Not investment advice. Past backtests do not guarantee future returns."
Keep sentences short and punchy like Octoflow, but never claim live profits.
```

## Prompt 2b — The numbers, made in Python

```
Add scripts/build_explore_data.py. It writes frontend/explore/data.json, every number the story's widgets draw,
calculated by the existing MarketLens code, so no maths is written twice in JavaScript.

- Payoff at expiry (use the existing leg/payoff code in marketlens/options/, no new strategy types):
  for NIFTY with a sample spot and the current lot size, a spot grid of about 121 points (spot -8% to +8%),
  - the curve of each template: short straddle, short strangle, iron condor (existing templates)
  - the curve of every single leg the Custom tab can pick: BUY/SELL x CE/PE x strike ATM-5..ATM+5 (50-point steps),
    each with its sample premium, so the page makes a Custom curve by adding leg curves
  - for each template: max profit, max loss, breakevens
  All labelled "sample, payoff at expiry, before costs".
- Momentum sample lines for Module 08: the stock momentum backtest (marketlens/momentum/portfolio_bt.py) for
  Top N = 10, 20, 30 and Nifty 50, as about 120 monthly points each, from the stored prices. If the prices are not
  stored, use the clearly labelled DEMO data the app already uses and write "demo": true.
- The claim check for Module 09: the same numbers the ETF page's "Check a claim" tab shows for 670% from Nov-2016
  (claimed, rules without costs, with costs and tax), with the period. Same DEMO rule.
- A "generated" date and the README facts (tests passed, tables, migrations, jobs) are NOT here: content.js reads
  those from the README text in Prompt 2.
- Read prices only from DATABASE_URL (read-only, nothing written to the database). Run it with:
  python scripts/build_explore_data.py
- tests/test_build_explore_data.py: run the builder on TEST_DATABASE_URL / DEMO data, check the shape of the JSON,
  that each template curve equals the sum of its legs, the max profit/loss and breakevens, and that it never writes
  to the database. Then run the script once and commit data.json.
Run pytest for the new test.
```

## Prompt 3 — The three.js stage (renderer, bloom, background)

```
Build the 3D stage in frontend/explore/scene/ with plain three.js (no React Three Fiber), copying Octoflow's look.

- Stage.js: a class that takes a canvas and creates WebGLRenderer (antialias, dpr capped at 2, ACES tone mapping),
  a Scene with background #020617 and FogExp2, a PerspectiveCamera (fov 50), and post-processing from
  three/addons: EffectComposer + RenderPass + UnrealBloomPass (strength about 1.1, radius 0.6, threshold 0.1)
  + OutputPass. It also has resize(), start(), stop() and dispose() that frees every geometry, material,
  texture and render target.
- Starfield.js: about 4,000 tiny far-away points in soft blues and pinks that drift slowly. Soft round points:
  a ShaderMaterial that draws a circle with a smooth edge, AdditiveBlending, depthWrite false.
- Nebula.js: 3 or 4 huge, very faint coloured glows (sprites with a radial gradient texture made on a canvas) in
  violet, rose and cyan, for the pink and blue haze.
- app/explore/page.jsx renders <canvas className="explore-canvas" aria-hidden="true"> fixed full screen behind
  everything, and mounts the Stage in a useEffect (client component). It cleans up fully on unmount, so leaving the
  page does not leak WebGL.
- Load the three.js code with dynamic import() inside the effect, so it is only downloaded on /explore.
  Check with npm run build that no dashboard page's JavaScript contains three.
Show the starfield and haze with bloom working.
```

## Prompt 4 — The market connectome (the particle creature)

```
Build frontend/explore/scene/Connectome.js: the main particle creature.

- Core: a glowing sphere of about 6,000 points (Fibonacci sphere plus noise) that slowly "breathes" (the vertex
  shader moves each point with a little sin(time) noise). Colours mixed from cyan and violet.
- 12 tentacles, one per module, coloured by group: Market & Data cyan, Options Testing violet,
  Indicator & Portfolio emerald, Control Centre gold.
  Each tentacle is a CatmullRomCurve3 that curves out of the core. About 600 points along it, thinner towards the
  tip. One THREE.Points for all tentacles (one draw call), with per-point colour, size, tentacle index and a
  per-tentacle dim value (attribute or uniform array).
- Tentacles sway gently in the vertex shader (time uniform, per-tentacle phase). No CPU position updates.
- Pulses: bright dots travelling along the tentacles, like price ticks. One Points object; each pulse has a tentacle
  index, a progress value and a direction. Emerald or rose at random (up and down ticks).
- Tip shapes: at the end of each tentacle a small particle sculpture, built from points:
  MOD-01 candlesticks, MOD-02 a ladder of strikes (11 rungs, one per strike ATM-5..ATM+5), MOD-03 stacked discs,
  MOD-04 a payoff curve (starts as a short straddle tent), MOD-05 a rewind arrow, MOD-06 a target,
  MOD-07 a sine wave with crossing lines, MOD-08 a rising stair, MOD-09 a ring of 5 orbs, MOD-10 a grid,
  MOD-11 a gear, MOD-12 a paper plane.
- Public methods (all later prompts use only these):
  tipPosition(i)                         world position of tentacle i's tip
  setFocus(i | null)                     tentacle i brighter, the others at 30%; null = all normal
  setTentacleDim(i, bool)                one tentacle dimmed (its pulses stop), others unchanged
  firePulse(i, { reverse, color })       one pulse along tentacle i; reverse = from the tip back to the core
  burst(count)                           count pulses spread over all tentacles, plus a short bloom flash event
  flashPoint(i, index)                   one point of tentacle i's tip shape flashes (e.g. strike rung 7)
  morphTip(i, points, ms)                tentacle i's tip points move smoothly to new positions over ms
  setFrozen(bool)                        no new pulses, pulses in flight stop
  setAlert(bool)                         everything turns rose
  pulsesInFlight()                       number of pulses moving now (the HUD shows it)
- Fill in camera and target for all 20 chapters in content.js: chapter 1 far away (whole creature), 2-4 close to
  the core, 5-16 close to each tentacle tip, 17-19 wide shots, 20 pulled far back.
Use a seeded random so the creature looks the same every visit.
```

## Prompt 5 — Chapter flight: scroll, arrow keys, Prev / Next

```
Make the page move through the 20 chapters like Octoflow.

- frontend/explore/chapterMath.js (pure functions, no React, no three): progress from scroll position
  (0..19.999, clamped at both ends), active chapter = Math.round(progress), the chapter's scroll position, and
  the smoothstep blend between two chapters. Tests in explore/chapterMath.test.mjs.
- frontend/explore/useChapters.js uses it: the page is 20 x 130vh tall (an empty tall div).
- The camera does not jump. Each frame it moves towards the blend of the current and next chapter's camera/target
  (smoothstep on the fraction), damped with THREE.MathUtils.damp.
- Keyboard: ArrowRight / ArrowDown / PageDown next chapter, ArrowLeft / ArrowUp / PageUp previous, Home first,
  End last, each scrolling smoothly to that chapter. Ignore these keys when the focus is in an input, select,
  textarea, slider, a [role=tablist] or a dialog, so widgets keep working.
- The 3D focus follows the chapter: chapters 5-16 call connectome.setFocus(module index), the others setFocus(null).
- Keep state outside React for the 3D loop (a tiny store with subscribe). React re-renders only when the chapter
  number changes, never every frame.
```

## Prompt 6 — The glass chapter card

```
Build frontend/explore/chapters/ChapterCard.jsx, which shows the active chapter's content, with Octoflow's values:

- Card: background rgba(3,7,18,0.68), border 1px rgba(255,255,255,0.08), border-radius 20px,
  box-shadow 0 20px 60px rgba(0,0,0,0.78), 0 0 36px rgba(3,7,18,0.85), padding 28px, max width 520px.
  On screens 1024px and wider only, add backdrop-filter blur(12px); never on phones (it is slow over a moving scene).
- Centred, as on Octoflow; chapters with a wide widget may sit on the left on wide screens.
- Inside, from top to bottom:
  kicker: JetBrains Mono 11px, letter-spacing 0.2em, in the chapter's accent colour
  title: Syne 800, about 31-40px, letter-spacing -0.03em, tight line height, white
  lead: Plus Jakarta Sans 600, 15px, white
  body: Plus Jakarta Sans 400, 14px, var(--text-muted)
  stats row
- Stats row: each stat has a 2px left border in its colour. Value in Syne 800, 22px, in that colour.
  Label in JetBrains Mono, 9px (at least 10px on phones), upper case, var(--text-muted) (not --text-dim:
  it must be readable).
- When the chapter changes: fade out and slide up, then fade in the new one (about 450 ms, CSS transitions only).
- Chapter 1 also shows "SCROLL DOWN ↓ • USE ARROW KEYS • OR CLICK 'AUTO-TOUR'" in cyan mono under the stats.
- A chapter with interactive set renders its widget (Prompts 9 to 13) inside the card under the body; every widget
  that shows a payoff, backtest, equity line or signal ends with content.historicalNote in muted mono, 12px.
- All readable text at least 4.5:1 against the card.
```

## Prompt 7 — Top bar: logo, Prev / Next, Auto-Tour and menus

```
Build frontend/explore/hud/TopBar.jsx, fixed at the top:

- Left: a glowing cyan dot, "MARKETLENS" in Syne 800 with wide letter spacing, under it "MARKET CONNECTOME" in cyan
  mono 9px. The logo is a link to the top of the story.
- Right: one pill-shaped glass group (radius 999px, the pill style from the top of this file) holding:
  "← Prev", the counter "05 / 20" (mono, current number white, total muted; screen readers hear
  "Chapter 5 of 20"), "Next →",
  "▶ Auto-Tour" in gold: next chapter every 7 seconds, shows "❚❚ Pause"; stops when the user scrolls or presses a key,
  "◈ Modules": a glass dialog with all 12 module cards; clicking one jumps to its chapter,
  "</> Code": a glass dialog with tabs "Pine Script v6" (a short sample strategy), "Python API" (a short sample
  request to /api/... with no key or password in it) and "Webhook JSON" (with "secret": "<your WEBHOOK_SECRET>"
  as a placeholder). Syntax colouring with CSS classes, a copy button per tab,
  "Project PDF": window.print(). An @media print stylesheet hides the canvas and HUD and prints every chapter card
  one after another on white (title, lead, body, stats, the disclaimer at the end).
- Dialogs: Escape closes them, focus moves into them and back to the button that opened them.
- Every button at least 40px tall on phones, with a visible focus ring.
- On phones: the logo, the counter, and a ☰ button that opens the other buttons in a sheet.
```

## Prompt 8 — The live HUD and bottom controls

```
Build the rest of the HUD in frontend/explore/hud/:

- Bottom left (hidden below 768px): a small glass box in mono, 10px, with three lines:
  LOCUS: X: 12.4 • Y: 3.1 • Z: 48.0   (the real camera position, updated about 10 times a second, not every frame)
  UNIVERSE: Nifty 200 • 9 ETFs • 4 indices • TICKS: 60 active   (TICKS = connectome.pulsesInFlight())
  ENGINE: PAPER MODE • CHAPTER 05 / 20
  Labels in var(--text-muted), values cyan or emerald. No made-up speed or latency numbers.
- Bottom centre: a glass pill with two buttons:
  "↯ Market Pulse": connectome.burst(200) with a short bloom flash.
  "Free Orbit": turns on OrbitControls (damping, zoom limits) so the user can drag the creature; a second click
  returns the camera to the chapter's flight path. Not offered on phones.
- Bottom right: the progress percentage ("37%") in mono and a thin cyan bar under it that fills as you scroll.
- Optional ambient sound: a "♪" toggle, off by default, a soft WebAudio drone whose pitch rises a little with every
  burst. The AudioContext starts only after the user clicks the toggle.
```

## Prompt 9 — Interactive chapter: option chain strike inspector (Module 02)

```
Add a widget to the Module 02 chapter, in the style of Octoflow's "Sucker Receptor" chapter:

- An inner glass card titled "STRIKE 24500 CE" with a small gold badge "IV: 14.2%" and the word "sample".
  Under it, in mono: SPOT, DISTANCE FROM ATM, DELTA, THETA, OI, CHANGE IN OI, all from content.js, labelled sample.
  Numbers in Indian grouping (e.g. 12,34,500).
- Three chips in a row: the strike below, the selected strike (gold border), the strike above. Clicking a chip
  selects that strike and updates the numbers (keyboard: Tab and Enter work).
- A white pill button "↯ Send Tick to Core": connectome.flashPoint(1, rung of the selected strike), then
  connectome.firePulse(1, { reverse: true }) so a bright pulse travels from the tip back to the core.
```

## Prompt 10 — Interactive chapter: payoff (Module 04)

```
Add a widget to the Module 04 (Options Backtester) chapter. All numbers come from explore/data.json (Prompt 2b);
the page does no option maths of its own, it only adds leg curves for Custom.

- Tabs: Straddle | Strangle | Iron Condor | Custom.
- A 2D SVG payoff-at-expiry chart: zero line, emerald area above zero, rose area below, spot axis in index points,
  P&L axis in Rs with Indian grouping.
- Leg rows: BUY/SELL, CE/PE, strike as ATM ± N, premium (sample). Custom lets the user change these within the
  legs data.json contains; the curve is the sum of those legs' curves (explore/addCurves.js, tested in
  explore/addCurves.test.mjs: adding gives the template curves from data.json exactly).
- At the same time connectome.morphTip(3, new shape points, 600) makes the 3D tip take the new payoff shape.
- Stats row: max profit, max loss and breakevens (from data.json for templates; for Custom, read from the summed
  curve). Note: "sample, payoff at expiry, before costs", then content.historicalNote.
```

## Prompt 11 — Interactive chapters: Momentum vs Nifty (Module 08) and Check a claim (Module 09)

```
Add widgets to the Module 08 and Module 09 chapters, with numbers only from explore/data.json:

- Module 08: a 2D SVG chart with two lines, "Momentum Top-N" in emerald and "Nifty 50" in muted grey, from the
  momentum lines in data.json, labelled "illustrative" (and "DEMO data" when data.json says demo).
  The lines draw themselves (stroke-dashoffset) when the chapter opens. A segmented control
  "Top N: 10 / 20 / 30" picks the line. Then content.historicalNote.
- Module 09, "Check a claim": three numbers count up from 0 when the chapter opens: "Claimed: 670%",
  "Same rules, no costs: X%", "With costs and tax: Y%" (X and Y from data.json, with the period). The words
  "someone's claim, checked by MarketLens; not a promise" are always visible at 13px or larger.
  A ring of 5 ETF chips (NIFTYBEES, GOLDBEES, BANKBEES, JUNIORBEES, ITBEES) rotates slowly; the top 2 glow emerald,
  like the 3D ring of 5 orbs. Then content.historicalNote.
- prefers-reduced-motion: no counting and no rotating, the final numbers are shown at once.
```

## Prompt 12 — Interactive chapter: the kill switch (chapter 17)

```
Add the kill switch widget to chapter 17, in the style of Octoflow's "Sever a Limb. Zero Downtime." chapter.
Everything here is a simulation: it never calls the API and the word "simulation" is visible.

- A grid of 6 strategy chips such as "Short Straddle #1 · RUNNING" and "ETF Rotation · RUNNING", status in emerald
  with a ● dot. Text above in mono: "CLICK ANY STRATEGY TO STOP IT, OR HIT THE KILL SWITCH (SIMULATION)".
- Clicking a chip turns it rose "■ STOPPED" (word and shape, not colour alone) and calls
  connectome.setTentacleDim(module of that strategy, true). The other tentacles keep pulsing.
- A big round red "KILL SWITCH" button with a tick box "I understand". The button works only after the box is
  ticked, like the real app's confirm. Pressing it:
  turns every chip STOPPED, calls connectome.setFrozen(true) and setAlert(true) (all pulses stop, rose for 3 seconds),
  and shows "All positions squared off (simulation)".
- A "Reset" link brings everything back (setFrozen(false), setAlert(false), all tentacles undimmed).
```

## Prompt 13 — Final chapter: all 12 modules working as one

```
Build chapter 20 as a wide dashboard card, like Octoflow's last chapter ("All 8 Octopuses Working as One"):

- Up to 1100px wide, centred. Header: kicker "20 // THE LIVING MARKET CONNECTOME", a badge
  "12 MODULES SYNCHRONIZED", the title "All 12 Modules Working as One.", one line of lead text.
- Toggle chips "◈ Paper Mode" and "○ Live Mode (needs confirm)" (a display only, labelled "simulation").
  On the right: "↯ Market Pulse Burst" in gold (connectome.burst) and "⇄ Rotate View" in violet (slow camera orbit).
- A thin bar "DATA HIGHWAY & ORDER FLOW" with a moving gradient and "256 ticks/s · sample" in mono.
- A 4 x 3 grid of module cards (2 columns on phones, 1 below 400px). Each card: a coloured dot, the module name and
  nickname, a "✓ Active" pill, its group, a row of 8 small dots that light up as pulses pass through, and one
  metric labelled sample where it is not a README fact. Each card's top border is in its group colour.
- Bottom row: three stats (tests passed, tables, scheduled jobs, from content.js), a "LIVE MARKET FEED · sample"
  box that adds sample log lines every 2 seconds (e.g. "[Signal ──► Module 11] NIFTY 24500 CE BUY · waiting for
  Confirm"; at most 8 lines kept; aria-live off so screen readers are not flooded), and a button
  "Open the dashboard →" linking to /.
- Under the card: content.historicalNote and the disclaimer in muted mono.
```

## Prompt 14 — Loading screen

```
Add a loading screen for /explore:

- Full-screen #020617 with "MARKETLENS" in Syne in the centre and a thin cyan progress bar. The scene is built in
  code (nothing to download but the script and fonts), so drive the bar with steps: script loaded, fonts ready
  (document.fonts.ready), scene built, first frame drawn.
- Boot lines that type out in mono, one after another: "[BOOT] Market connectome v1", "[DATA] 12 modules ready",
  "[MODE] PAPER", "[LINK] NSE · BSE".
- Fade out when everything is ready, but stay at least 900 ms so it does not flash. prefers-reduced-motion: no
  typing effect, the lines appear at once.
```

## Prompt 15 — Phones, slow devices, reduced motion and accessibility

```
Make /explore work well on every device:

- Phones (width < 768px) and weak devices (navigator.hardwareConcurrency <= 4): half the particle counts,
  bloom at half resolution, dpr at most 1.5, no OrbitControls, no backdrop blur, and the chapter card becomes a
  bottom sheet up to 55% of the screen with the scene visible above it. No page scrolls sideways at 375px.
- prefers-reduced-motion: no camera flight (cut straight to each chapter's view), no swaying, no automatic pulses,
  cards change with a simple fade.
- No WebGL: a CSS gradient background with the same haze colours; every chapter card and widget still works.
- Stop the render loop when the tab is hidden (visibilitychange) and on unmount.
- Keyboard and screen readers: every control reachable with Tab and Enter, visible focus ring, Escape closes
  dialogs, the canvas is aria-hidden, the active chapter is announced with aria-live="polite", the counter reads
  "Chapter 5 of 20", buttons at least 40px tall on phones.
- Measure in Chrome DevTools: aim for 60 fps on a normal laptop and no long tasks over 100 ms while scrolling.
  Lighthouse on /explore: aim for Accessibility 90+; Performance will be lower than the dashboard because of the
  3D scene (report the number, aim for 70+ on desktop). Dashboard pages must keep their scores (they never load three).
```

## Prompt 16 — SEO and share preview

```
Finish /explore for sharing:

- metadata in app/explore/layout.jsx: title "MarketLens: The Market Connectome", description from content.js,
  Open Graph and Twitter card tags, theme-color #020617.
- app/explore/opengraph-image.jsx (Next.js ImageResponse): dark background, "MARKETLENS" in Syne,
  "The Market Connectome", and three stat chips (12 Modules, tests passed from content.js, PAPER by default).
- app/robots.js: allow only /explore (and its opengraph image); disallow everything else, so search engines never
  index the private dashboard. /explore is never behind the login.
```

## Prompt 17 — Tests, checks and docs

```
Add checks for the /explore work and finish the docs:

- npm test (node --test, lib/*.test.mjs and explore/*.test.mjs, no new packages):
  explore/chapterMath.test.mjs: progress to chapter number, clamping at both ends, scroll position of a chapter
  explore/addCurves.test.mjs: summed legs equal the template curves in data.json; max profit / loss and breakevens
  of a summed curve
  explore/content.test.mjs: exactly 20 chapters, each with kicker, title and lead, unique ids, every accent one of
  the five colours, historicalNote is the exact sentence, no chapter says 670% without the word claim
  lib/proxy.test.mjs: the proxy matcher does not match /explore or /explore/opengraph-image, and still matches /
- Playwright (no new packages):
  add /explore to tests/smoke.spec.js (desktop and 375px: no error box, no browser console error) and to
  tests/design.spec.js (no sideways scroll at 375px, buttons at least 40px, Tab reaches the top bar and Next,
  Escape closes the Modules and Code dialogs, ArrowRight moves to chapter 2, the sidebar and dashboard top bar are
  not shown). Add /explore to npm run screenshots.
- Docs: README.md and docs/GUIDE.md get a short "/explore: the 3D story" section (what it is, that it uses the
  three package only on that page, python scripts/build_explore_data.py to refresh data.json, the test commands),
  and the folder layout gets frontend/explore/. Update the test counts.
- Run pytest, then in frontend/: npm run lint, npm test, npm run build, npm run test:e2e, and report the results.
```

## Prompt 18 — (Optional, last) Also publish it as a free public website

```
Make it possible to deploy only the /explore story as a free static site on Vercel, without the Python API.

- Add website/ at the repo root: a minimal Next.js app with output: "export", its own package.json (next, react,
  react-dom, three, at the same exact versions as frontend/) and package-lock.json.
  It imports frontend/explore/ through a path alias so there is one copy of the code; set the Next.js options that
  allow importing code from outside the app folder (turbopack root / outputFileTracingRoot as the current Next.js
  docs say) and check npm run build works on Windows and Ubuntu.
  Its only page renders the story at /, with the same fonts and explore.css.
- Chapter 20's dashboard button uses NEXT_PUBLIC_DASHBOARD_URL (empty by default, which hides the button).
- website/README.md: 1. Import the GitHub repo in Vercel. 2. Set Root Directory to website. 3. Deploy.
- Optional: .github/workflows/website.yml (the repo has no workflows yet) that runs npm ci and npm run build in
  website/ on every push that changes frontend/explore/** or website/**.
- Nothing private goes into the public site: no API addresses, no keys, only content.js and data.json.
```
