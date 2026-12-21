// Tests for explore/content.js (more are added with the 20 chapters). Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";

import { brand, disclaimer, historicalNote, links } from "./content.js";

test("the fixed texts are exactly the dashboard's", () => {
  assert.equal(historicalNote, "Historical analysis for learning, not a live trading recommendation.");
  assert.match(disclaimer, /Not investment advice/);
  assert.equal(brand.name, "MARKETLENS");
  assert.equal(links.dashboard, "/");
});
