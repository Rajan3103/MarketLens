// Tests for lib/tickers.js. Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";

import { typedToYahoo } from "./tickers.js";

test("a typed NSE share gets .NS; indices and full tickers are kept", () => {
  assert.equal(typedToYahoo("irctc"), "IRCTC.NS");
  assert.equal(typedToYahoo("  zomato "), "ZOMATO.NS");
  assert.equal(typedToYahoo("^nsei"), "^NSEI");
  assert.equal(typedToYahoo("TCS.NS"), "TCS.NS");
  assert.equal(typedToYahoo("500325.BO"), "500325.BO");
  assert.equal(typedToYahoo(""), "");
  assert.equal(typedToYahoo(undefined), "");
});
