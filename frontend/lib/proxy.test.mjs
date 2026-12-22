// Tests for which addresses the login check (proxy.js) runs on. The public 3D story (/explore, its share picture)
// and robots.txt must never ask for a login; the dashboard pages must. Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The matcher from proxy.js, read from the file (importing proxy.js would need the Next.js server).
const source = readFileSync(new URL("../proxy.js", import.meta.url), "utf8");
const pattern = JSON.parse(source.match(/matcher: \[("(?:[^"\\]|\\.)*")\]/)[1]);
const checked = (path) => new RegExp(`^${pattern}$`).test(path);

test("the login check never runs for /explore, its share picture or robots.txt", () => {
  for (const path of ["/explore", "/explore/opengraph-image", "/robots.txt"]) assert.equal(checked(path), false, path);
});

test("the login check still runs for the dashboard pages", () => {
  for (const path of ["/", "/settings", "/option-chain", "/live-trading"]) assert.equal(checked(path), true, path);
});

test("the login check never runs for the API, webhooks, the login page or build files", () => {
  for (const path of ["/api/health", "/webhook/tradingview", "/login", "/_next/static/chunks/a.js", "/favicon.ico"]) {
    assert.equal(checked(path), false, path);
  }
});
