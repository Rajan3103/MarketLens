// Small login helpers shared by proxy.js (runs on the server before each page) and the /login page.
//
//   safeNext("/etf-momentum?tab=sweep")   -> "/etf-momentum?tab=sweep"
//   safeNext("https://evil.example")      -> "/"      (never another website)
//   loginUrl("/live-trading?tab=limits")  -> "/login?next=%2Flive-trading%3Ftab%3Dlimits"

// The login cookie the Python API sets (COOKIE_NAME in marketlens/api/routes/auth.py).
export const COOKIE_NAME = "ml_session";
export const LOGIN_PATH = "/login";

// Where to go after logging in. Only a page of THIS app is allowed: it must start with one "/" (not "//" or "/\",
// which browsers read as another website), contain no control characters, and not be the login page itself.
export function safeNext(next) {
  if (typeof next !== "string" || next.length === 0 || next.length > 2000) return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f\u007f]/.test(next)) return "/";                         // e.g. a hidden newline or tab
  const path = next.split(/[?#]/)[0];
  if (path === LOGIN_PATH || path.startsWith(`${LOGIN_PATH}/`)) return "/";
  return next;
}

// The login page's address, remembering the page to come back to (the home page needs no "next").
export function loginUrl(next = "/") {
  const back = safeNext(next);
  return back === "/" ? LOGIN_PATH : `${LOGIN_PATH}?next=${encodeURIComponent(back)}`;
}

// The seconds in the API's "Too many wrong passwords. Try again in N seconds." answer (0 when there are none).
export function waitSeconds(message) {
  const found = /try again in (\d+) seconds?/i.exec(String(message || ""));
  return found ? Number(found[1]) : 0;
}
