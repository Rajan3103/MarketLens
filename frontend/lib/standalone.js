// Pages that are shown on their own, without the menu, the top bar and the search box (components/AppShell.jsx):
// the login page, and the public 3D story at /explore and everything under it.
//
//   standsAlone("/explore")  -> true      standsAlone("/explore/x") -> true      standsAlone("/explorer") -> false
import { LOGIN_PATH } from "./auth.js";

export const EXPLORE_PATH = "/explore";

// True when `path` is `base` itself or a page under it ("/explore", "/explore/..."), not just a name that starts
// the same way ("/explorer").
function isUnder(path, base) {
  return path === base || path.startsWith(`${base}/`);
}

// True for the public story pages (/explore ...): no login, no menu, never remembered in "recent pages".
export function isExplorePage(path) {
  return isUnder(path || "", EXPLORE_PATH);
}

// True for every page that is shown without the dashboard frame.
export function standsAlone(path) {
  return path === LOGIN_PATH || isExplorePage(path);
}
