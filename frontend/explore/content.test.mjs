// Tests for explore/content.js: 20 complete chapters, the fixed texts, no 670% shown as a result, and the README
// numbers still matching README.md. Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { ACCENTS, GROUPS, brand, chapters, disclaimer, facts, historicalNote, hud, links } from "./content.js";

const README = readFileSync(new URL("../../README.md", import.meta.url), "utf-8");

test("the fixed texts are exactly the dashboard's", () => {
  assert.equal(historicalNote, "Historical analysis for learning, not a live trading recommendation.");
  assert.match(disclaimer, /Not investment advice/);
  assert.equal(brand.name, "MARKETLENS");
  assert.equal(links.dashboard, "/modules");
});

test("20 chapters, numbered 1 to 20, each complete", () => {
  assert.equal(chapters.length, 20);
  assert.deepEqual(chapters.map((c) => c.id), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(new Set(chapters.map((c) => c.id)).size, 20, "chapter ids are unique");
  for (const c of chapters) {
    assert.match(c.kicker, new RegExp(`^${String(c.id).padStart(2, "0")} // [A-Z0-9 ]+$`), c.kicker);
    for (const field of ["title", "lead", "body"]) assert.ok(c[field]?.length > 3, `${c.id} ${field}`);
    assert.ok(ACCENTS.includes(c.accent), `${c.id} accent ${c.accent}`);
    for (const s of c.stats) {
      assert.ok(ACCENTS.includes(s.color), `${c.id} stat colour`);
      assert.ok(s.value !== null || s.data, `${c.id} stat needs a value or data.json key`);
    }
  }
});

test("chapters 5 to 16 are the 12 modules in README order, coloured by group", () => {
  const modules = chapters.slice(4, 16);
  const readmeNames = [...README.matchAll(/\[MOD-\d+\] \S+ (.+)/g)].map((m) => m[1].trim());
  assert.deepEqual(modules.map((c) => c.name), readmeNames);
  modules.forEach((c, i) => {
    assert.equal(c.module, i);
    assert.match(c.title, new RegExp(`^Module ${String(i + 1).padStart(2, "0")}: The `));
    assert.equal(c.accent, GROUPS[c.group]);
  });
});

test("670% is only ever someone's claim, never a MarketLens result", () => {
  for (const c of chapters) {
    const text = JSON.stringify(c);
    if (text.includes("670")) assert.match(text, /claim/i, `chapter ${c.id}`);
  }
  const claim = chapters[12];
  assert.deepEqual(claim.stats.map((s) => s.data), ["claim.claimed_pct", "claim.no_costs_pct", "claim.with_costs_pct"]);
  assert.ok(claim.stats.every((s) => s.value === null));
});

test("the README numbers match README.md", () => {
  assert.match(README, new RegExp(`\\[TESTS\\]\\s+${facts.testsPassed} passed`));
  assert.match(README, new RegExp(`${facts.tables} tables`));
  assert.ok(README.includes(`migrations ${facts.migrations}`));
  assert.match(README, new RegExp(`scheduler \\(${facts.schedulerJobs} jobs\\)`));
  assert.ok(README.includes(facts.postgres));
  assert.equal([...README.matchAll(/\[GUARD-\d+\]/g)].length, facts.guardRules);
  assert.equal(chapters[17].rules.length, facts.guardRules);
});

test("the HUD's UNIVERSE line matches the universe files and the index cards", () => {
  const rows = (name) => readFileSync(new URL(`../../data/universe/${name}.csv`, import.meta.url), "utf-8")
    .trim().split(/\r?\n/).length - 1;
  const overview = readFileSync(new URL("../../marketlens/overview.py", import.meta.url), "utf-8");
  const cards = overview.slice(overview.indexOf("INDEX_CARDS = ["), overview.indexOf("]\n", overview.indexOf("INDEX_CARDS = [")));
  const indexCount = (cards.match(/^\s+\("/gm) || []).length;
  assert.equal(rows("nifty200"), 200);
  assert.equal(hud.universeValue, `Nifty 200 • ${rows("etfs")} ETFs • ${indexCount} indices`);
});
