// Tests for where the app starts: http://localhost:3000/ opens the 3D tour (/explore), the dashboard with the 12
// modules is at /modules, and the tour's top bar has an "Open Modules →" link to it. Run with: npm test
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import nextConfig from "../next.config.mjs";
import { links, hud } from "../explore/content.js";
import { START_PAGES } from "./modules.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf-8");

test("/ redirects to the 3D tour (not permanent, so it can change later)", async () => {
  const rules = await nextConfig.redirects();
  assert.deepEqual(rules.find((r) => r.source === "/"), { source: "/", destination: "/explore", permanent: false });
});

test("the dashboard lives at /modules and the old home page is gone", () => {
  assert.ok(existsSync(new URL("../app/modules/page.jsx", import.meta.url)));
  assert.ok(!existsSync(new URL("../app/page.jsx", import.meta.url)));
  assert.match(read("../app/modules/page.jsx"), /title: "Home"/);
  assert.equal(START_PAGES[0].href, "/modules");
  assert.ok(!START_PAGES.some((p) => p.href === "/"));
});

test("the tour's top bar links to the Modules page", () => {
  assert.equal(links.dashboard, "/modules");
  assert.equal(hud.openModules, "Open Modules →");
  assert.match(read("../explore/hud/TopBar.jsx"), /href=\{links\.dashboard\}[^>]*>\{hud\.openModules\}/);
});

test("the menu, the breadcrumb and the login all lead to /modules", () => {
  assert.match(read("../components/shell/Sidebar.jsx"), /<Link href="\/modules"/);
  assert.match(read("../components/shell/Sidebar.jsx"), /href: "\/explore"/);
  assert.match(read("../components/shell/TopBar.jsx"), /<Link href="\/modules"/);
  assert.match(read("../app/login/LoginForm.jsx"), /get\("next"\) \|\| "\/modules"/);
});

test("the start page shows About MarketLens, not the 12 module cards (they are in the menu)", () => {
  const page = read("../app/modules/HomeDashboard.jsx");
  assert.match(page, /<ProjectInfo \/>/);
  assert.doesNotMatch(page, /ModuleCards|GROUPS\.map/);
  const about = read("../app/modules/ProjectInfo.jsx");
  for (const title of ["About MarketLens", "What you can do", "How it works", "Safety first", "Built with"]) {
    assert.ok(about.includes(title), title);
  }
});
