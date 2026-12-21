// Runs on the Next.js server BEFORE each page is sent (Next.js 16 calls this file proxy.js; it was middleware.js).
//
// It only makes a quick "optimistic" check, as the Next.js docs advise: is there a login cookie at all?
//   - cookie present          -> show the page. The Python API checks the cookie properly on every /api call
//                                and answers 401 if it is wrong or old; the page then goes to /login by itself.
//   - no cookie, password set -> go to /login?next=<this page>, which comes back here after logging in.
//   - no cookie, no password  -> show the page (DASHBOARD_PASSWORD is empty, so there is nothing to log in to).
// Whether a password is set is asked from GET /api/auth/me and remembered for 30 seconds, so the API is not
// asked on every click. If the API does not answer, the page is shown and says "Cannot reach the API" itself.
import { NextResponse } from "next/server";

import { COOKIE_NAME, loginUrl } from "./lib/auth.js";

const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const REMEMBER_MS = 30_000;
const ASK_TIMEOUT_MS = 2_000;
let remembered = { passwordSet: null, at: 0 };

// true / false from GET /api/auth/me (remembered 30 s), or null when the API does not answer.
async function passwordSet() {
  if (remembered.passwordSet !== null && Date.now() - remembered.at < REMEMBER_MS) return remembered.passwordSet;
  try {
    const answer = await fetch(`${BACKEND_URL}/api/auth/me`, {
      cache: "no-store", signal: AbortSignal.timeout(ASK_TIMEOUT_MS), headers: { Accept: "application/json" },
    });
    if (!answer.ok) return null;
    const passwordIsSet = Boolean((await answer.json()).password_set);
    remembered = { passwordSet: passwordIsSet, at: Date.now() };
    return passwordIsSet;
  } catch {
    return null;
  }
}

// The check itself (see the top of this file).
export async function proxy(request) {
  if (request.cookies.has(COOKIE_NAME)) return NextResponse.next();
  if ((await passwordSet()) !== true) return NextResponse.next();
  const here = request.nextUrl.pathname + request.nextUrl.search;
  return NextResponse.redirect(new URL(loginUrl(here), request.url));
}

// Pages only: not /api and /webhook (the Python API guards those itself), not the login page, not the
// public 3D story (/explore and everything under it), and not the files every page needs (scripts, styles,
// images, the icon).
export const config = {
  matcher: ["/((?!api/|webhook/|login|explore|_next/static|_next/image|favicon\\.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt)$).*)"],
};
