// Tests for lib/standalone.js and for the proxy.js matcher: /login and /explore stand alone and are never sent
// to the login page; every dashboard page still is. Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { isExplorePage, standsAlone } from "./standalone.js";

// The pattern in proxy.js's config.matcher, read from the file (importing proxy.js needs the Next.js server).
// Next.js matches it against the whole path.
function proxyMatches(path) {
  const source = readFileSync(new URL("../proxy.js", import.meta.url), "utf-8");
  const pattern = JSON.parse(`"${source.match(/matcher: \["(.+?)"\]/)[1]}"`);
  return new RegExp(`^${pattern}$`).test(path);
}

test("the login page and the story pages stand alone", () => {
  assert.equal(standsAlone("/login"), true);
  assert.equal(standsAlone("/explore"), true);
  assert.equal(standsAlone("/explore/opengraph-image"), true);
  assert.equal(standsAlone("/"), false);
  assert.equal(standsAlone("/options-backtester"), false);
  assert.equal(isExplorePage("/explorer"), false);
  assert.equal(isExplorePage(undefined), false);
});

test("the proxy never sends /explore to the login page, but still checks the dashboard", () => {
  assert.equal(proxyMatches("/explore"), false);
  assert.equal(proxyMatches("/explore/opengraph-image"), false);
  assert.equal(proxyMatches("/login"), false);
  assert.equal(proxyMatches("/"), true);
  assert.equal(proxyMatches("/market-overview"), true);
});
