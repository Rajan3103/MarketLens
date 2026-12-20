// Tests for lib/modules.js: what Ctrl+K finds first.   npm test
import assert from "node:assert/strict";
import test from "node:test";

import { paletteEntries, paletteScore } from "./modules.js";

// The address of the best entry for some typed text.
function best(search) {
  const scored = paletteEntries().map((e) => ({ href: e.href, score: paletteScore(e.title, search, e.keywords) }));
  return scored.filter((e) => e.score > 0).sort((a, b) => b.score - a.score)[0]?.href;
}

test("typed words find the right page or tab", () => {
  assert.equal(best("etf sweep"), "/etf-momentum?tab=sweep");
  assert.equal(best("kill"), "/live-trading?tab=limits");
  assert.equal(best("ranks"), "/momentum-engine?tab=ranks");
  assert.equal(best("claim"), "/etf-momentum?tab=claim");
  assert.equal(best("backtester"), "/options-backtester");
  assert.equal(best("zzz"), undefined);
});

test("every title is there once (cmdk tells entries apart by it)", () => {
  const titles = paletteEntries().map((e) => e.title);
  assert.equal(new Set(titles).size, titles.length);
});
