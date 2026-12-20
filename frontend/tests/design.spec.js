// The design rules on every page (lib/modules.js). Keyboard: Tab reaches the page's controls and each one shows where you are,
// Ctrl+K opens the page search from anywhere (also while typing in a box), Escape closes it, and dialogs, menus and the
// phone menu close with Escape. On the 375 px phone: no page scrolls sideways and everything you tap is 40 px tall.
// And no page asks the API the same thing again and again.
import { expect, test } from "@playwright/test";

import { MODULES, START_PAGES } from "../lib/modules.js";

const PAGES = [...START_PAGES, ...MODULES];
const MOST_TABS = 70;                                   // enough for the menu, the top bar and the first boxes

// Open a page and wait until it has finished loading.
async function open(page, href) {
  await page.addInitScript(() => {                      // no fade-ins, so what is measured is the final look
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "* { transition: none !important; animation: none !important; }";
      document.head.append(style);
    });
  });
  await page.goto(href);
  await expect(page.locator("h1").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
}

// What has the focus: its name, whether it is on the page's main part, and whether it looks focused.
function focused() {
  const e = document.activeElement;
  if (!e || e === document.body) return null;
  // the mark may be on the element or, for a file box, on the area around it
  const marked = [e, e.closest("label"), e.parentElement].filter(Boolean).some((x) => {
    const s = getComputedStyle(x);
    return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0)
      || /0px 0px 0px [1-9]/.test(s.boxShadow);
  });
  const parts = ["time", "date"].includes(e.type);        // hours, minutes: the browser marks the part itself
  return { parts, name: `${e.tagName} ${(e.getAttribute("aria-label") || e.innerText || e.id).slice(0, 40)}`, marked,
    inMain: Boolean(e.closest("main")) };
}

for (const { title, href } of PAGES) {
  test(`requests: ${title} (${href})`, async ({ page, isMobile }) => {
    test.skip(isMobile, "the same as on the desktop");
    const asked = {};
    page.on("request", (r) => {
      if (r.url().includes("/api/")) asked[r.url()] = (asked[r.url()] || 0) + 1;
    });
    await open(page, href);
    await page.waitForTimeout(4000);
    expect(Object.entries(asked).filter(([, times]) => times > 2), "asked more than twice in 4 seconds").toEqual([]);
  });

  test(`keyboard: ${title} (${href})`, async ({ page, isMobile }) => {
    test.skip(isMobile, "a phone has no keyboard");
    await open(page, href);
    const unmarked = [];
    let reached = 0;
    for (let i = 0; i < MOST_TABS; i += 1) {
      await page.keyboard.press("Tab");
      const now = await page.evaluate(focused);
      if (!now) break;
      if (now.inMain) reached += 1;
      if (!now.marked && !now.parts) unmarked.push(now.name);
    }
    expect(reached, "controls of the page reached with Tab").toBeGreaterThan(0);
    expect(unmarked, "focused, but nothing shows it").toEqual([]);

    // Ctrl+K from inside a box when the page has one, then Escape
    const box = page.locator("main input:enabled:visible").first();
    if (await box.count()) await box.focus();
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Go to a page" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test(`phone layout: ${title} (${href})`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "only for the phone");
    await open(page, href);
    const found = await page.evaluate(() => {
      const wide = document.documentElement.scrollWidth - window.innerWidth;
      const small = [...document.querySelectorAll("button, select, input:not([type=file]), textarea")].filter((e) => {
        const box = e.getBoundingClientRect();
        const shared = e.matches("[data-slot=switch], [data-slot=checkbox], [data-slot=slider-thumb], [data-tap=small]");
        return !shared && box.width > 1 && box.height > 1 && box.height < 39.5 && !e.closest("[aria-hidden=true]");
      }).map((e) => `${e.tagName} ${(e.getAttribute("aria-label") || e.innerText || e.id).slice(0, 40)}`);
      return { wide, small };
    });
    expect(found.wide, "the page scrolls sideways (px)").toBeLessThanOrEqual(0);
    expect(found.small, "less than 40 px tall").toEqual([]);
  });
}

test("Enter chooses in the page search, Escape closes menus and the phone menu", async ({ page, isMobile }) => {
  await open(page, "/");
  if (isMobile) {
    await page.getByRole("button", { name: "Open the menu" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    return;
  }
  await page.getByRole("button", { name: "Change the theme" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("etf sweep");
  await expect(page.locator("[cmdk-item][data-selected=true]")).toContainText(/sweep/i);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/etf-momentum\?tab=sweep/);
});

test("a dangerous action asks first, and Escape cancels it", async ({ page }) => {
  await open(page, "/live-trading?tab=limits");
  await page.getByRole("button", { name: "Kill switch ON" }).press("Enter");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
