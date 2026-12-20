// Second step of npm run screenshots: a picture of every page (and each of its tabs) in tests/screenshots/, named like
// options-backtester.desktop-dark.png or etf-momentum-sweep.phone-light.png. The prices and results in them are made up
// (the DEMO DATA badge says so). The folder is not in Git.
import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { MODULES, START_PAGES } from "../lib/modules.js";

// Bars that float over the page (top bar, Run button) would cover part of a picture of the whole page: keep them in place.
const NO_FLOATING = ".sticky { position: static !important; }";

// Scroll to the bottom and back, so charts that are drawn only when you reach them are in the picture.
async function showEverything(page) {
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => { setTimeout(resolve, 80); });
    }
    window.scrollTo(0, 0);
  });
  await expect(page.locator("[data-chart-waiting]")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);                       // charts finish drawing
}

for (const { title, href, tabs = [] } of [...START_PAGES, ...MODULES]) {
  test(title, async ({ page }, info) => {
    const stored = JSON.parse(readFileSync("test-results/sample.json", "utf-8"));
    await page.addInitScript(([values, theme]) => {
      for (const [key, value] of Object.entries(values)) {
        if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
      }
      localStorage.setItem("theme", theme);
    }, [stored, info.project.metadata.theme]);
    const name = href.slice(1) || "home";
    for (const tab of tabs.length ? tabs : [null]) {
      await page.goto(tab ? `${href}?tab=${tab.id}` : href);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      await showEverything(page);
      await page.screenshot({ fullPage: true, animations: "disabled", style: NO_FLOATING,
        path: `tests/screenshots/${tab ? `${name}-${tab.id}` : name}.${info.project.name}.png` });
    }
  });
}
