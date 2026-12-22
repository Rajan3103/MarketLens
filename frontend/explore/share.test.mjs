// Tests for sharing /explore: the words in content.js, app/robots.js and the share picture (the login matcher is
// in lib/proxy.test.mjs). Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import robots from "../app/robots.js";
import { share } from "./content.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the title and description for search engines and shared links", () => {
  assert.equal(share.title, "MarketLens: The Market Connectome");
  assert.ok(share.description.length >= 70 && share.description.length <= 200, "a description search engines show whole");
  const layout = read("../app/explore/layout.jsx");
  for (const part of ["openGraph", "twitter", "summary_large_image", 'themeColor: "#020617"', "share.description"]) {
    assert.ok(layout.includes(part), part);
  }
});

test("robots.txt opens only /explore (and the files it needs) and closes the dashboard", () => {
  const { rules } = robots();
  assert.equal(rules.userAgent, "*");
  assert.equal(rules.disallow, "/");
  assert.deepEqual(rules.allow, ["/explore", "/_next/static/"]);
});

test("the share picture uses the font in the repo and numbers from content.js", () => {
  const image = read("../app/explore/opengraph-image.jsx");
  assert.match(image, /explore\/fonts\/syne-latin-800-normal\.woff/);
  assert.match(image, /facts\.testsPassed/);
  assert.match(image, /facts\.modules/);
  assert.ok(readFileSync(new URL("./fonts/syne-latin-800-normal.woff", import.meta.url)).length > 10000);
  assert.match(read("./fonts/OFL.txt"), /SIL Open Font License/);
});
