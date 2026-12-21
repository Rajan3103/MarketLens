// Tests for the chapter card's helpers (chapters/cardText.js), its text colours and the stats of every chapter.
// Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { contrast, formatDate, formatPct, over, periodText, statText } from "./chapters/cardText.js";
import { chapters } from "./content.js";

const data = JSON.parse(readFileSync(new URL("./data.json", import.meta.url), "utf8"));
const css = readFileSync(new URL("./explore.css", import.meta.url), "utf8");

// A colour variable's value from explore.css ("--accent-cyan" -> "#38bdf8").
const cssVar = (name) => css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))[1];

test("fixed stats show their value; data stats come from data.json", () => {
  assert.equal(statText({ value: "12" }, data), "12");
  assert.equal(statText({ data: "claim.claimed_pct", format: "pct" }, data), formatPct(data.claim.claimed_pct));
  assert.equal(statText({ data: "claim.missing", format: "pct" }, data), "—");
  assert.equal(formatPct(670), "670%");
  assert.equal(formatPct(555.29), "555.3%");
  assert.equal(formatPct(1234.5), "1,234.5%");
});

test("every stat of every chapter has something to show", () => {
  for (const chapter of chapters) {
    for (const stat of chapter.stats) assert.notEqual(statText(stat, data), "—", `chapter ${chapter.id} ${stat.label}`);
  }
});

test("the claim chapter shows its period from data.json", () => {
  const claim = chapters.find((c) => c.interactive === "claim");
  assert.match(periodText(claim.period, data), /^\d{1,2} \w{3} \d{4} – \d{1,2} \w{3} \d{4}$/);
  assert.equal(periodText(null, data), "");
  assert.equal(formatDate("2016-11-01"), "1 Nov 2016");
});

test("all readable text is at least 4.5:1 against the card", () => {
  const card = [3, 7, 18, 0.68];
  // The card over the page background, and over a glowing part of the scene (a lit slate blue).
  const behind = [cssVar("--bg-deep"), "#334155"];
  const text = ["--text-pure", "--text-muted", "--accent-cyan", "--accent-emerald", "--accent-gold", "--accent-rose",
    "--accent-violet"];
  for (const scene of behind) {
    const background = over(card, scene);
    for (const name of text) {
      const colour = name === "--text-pure" ? "#ffffff" : cssVar(name);
      const ratio = contrast(colour, background);
      assert.ok(ratio >= 4.5, `${name} on the card over ${scene}: ${ratio.toFixed(2)}`);
    }
  }
});
