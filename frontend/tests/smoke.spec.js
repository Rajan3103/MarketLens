// Opens every page of the menu (lib/modules.js) and each of its tabs, on a desktop and on a 375 px wide phone
// (the two projects in playwright.config.mjs), with the API in DEMO mode and no keys.
// A page fails when it shows an ErrorBox or a "Coming soon" card, or when the browser console reports an error.
import { expect, test } from "@playwright/test";

import { MODULES, START_PAGES } from "../lib/modules.js";

const PAGES = [...START_PAGES, ...MODULES];

// Collect everything the browser complains about: console errors and errors the page did not catch.
function watchConsole(page) {
  const problems = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`${message.text()} (${message.location().url})`);
  });
  page.on("pageerror", (error) => problems.push(String(error)));
  return problems;
}

// Open an address, wait until it has finished loading, and check what it shows.
async function openAndCheck(page, href) {
  await page.goto(href);
  await expect(page.locator("h1").first(), `${href}: the title`).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/^Loading/), `${href}: still loading`).toHaveCount(0, { timeout: 30_000 });
  const errors = await page.getByTestId("error-box").allInnerTexts();
  expect(errors, `${href}: an ErrorBox is shown`).toEqual([]);
  await expect(page.getByTestId("coming-soon"), `${href}: a Coming soon card`).toHaveCount(0);
}

test("the menu has all 12 modules", () => {
  expect(MODULES.map((m) => m.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

for (const { title, href, tabs = [] } of PAGES) {
  test(`${title} (${href})`, async ({ page }) => {
    const problems = watchConsole(page);
    await openAndCheck(page, href);
    for (const tab of tabs) {
      await openAndCheck(page, `${href}?tab=${tab.id}`);
      // the menu's list and the page agree: this address really opened that tab
      await expect(page.locator(`main [role=tab][id$="-trigger-${tab.id}"]`)).toHaveAttribute("aria-selected", "true");
    }
    expect(problems, "browser console errors").toEqual([]);
  });
}
