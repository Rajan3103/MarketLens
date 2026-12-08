// Tests for lib/auth.js with Node's built-in test runner:
//     npm test            (from the frontend folder)
import assert from "node:assert/strict";
import { test } from "node:test";

import { COOKIE_NAME, loginUrl, safeNext, waitSeconds } from "./auth.js";

// A page of this app (with its ?tab= and #part) is kept exactly.
test("safeNext keeps pages of this app", () => {
  assert.equal(safeNext("/"), "/");
  assert.equal(safeNext("/etf-momentum?tab=sweep"), "/etf-momentum?tab=sweep");
  assert.equal(safeNext("/live-trading?tab=limits#kill"), "/live-trading?tab=limits#kill");
});

// Anything that could lead to another website, or back to the login page, becomes the home page.
test("safeNext refuses other websites and odd values", () => {
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "evil.example", "javascript:alert(1)",
    "", null, undefined, 42, "/ok\nSet-Cookie: x", "/login", "/login?next=/x", "/login/", "/" + "a".repeat(2001)]) {
    assert.equal(safeNext(bad), "/", `should refuse ${JSON.stringify(bad)}`);
  }
  assert.equal(safeNext("/loginhelp"), "/loginhelp");        // only the login page itself is refused
});

// The login address carries the page to return to, encoded; the home page needs none.
test("loginUrl", () => {
  assert.equal(loginUrl("/live-trading?tab=limits"), "/login?next=%2Flive-trading%3Ftab%3Dlimits");
  assert.equal(loginUrl("/"), "/login");
  assert.equal(loginUrl("//evil.example"), "/login");
});

// The wait in the API's rate-limit answer.
test("waitSeconds reads the API's wait", () => {
  assert.equal(waitSeconds("Too many wrong passwords. Try again in 42 seconds."), 42);
  assert.equal(waitSeconds("Too many wrong passwords. Try again in 1 second."), 1);
  assert.equal(waitSeconds("Wrong password."), 0);
  assert.equal(waitSeconds(undefined), 0);
});

// The same cookie name as marketlens/api/routes/auth.py.
test("cookie name matches the API", () => {
  assert.equal(COOKIE_NAME, "ml_session");
});
