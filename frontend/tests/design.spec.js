// The design rules on every page (lib/modules.js). Keyboard: Tab reaches the page's controls and each one shows where you are,
// Ctrl+K opens the page search from anywhere (also while typing in a box), Escape closes it, and dialogs, menus and the
// phone menu close with Escape. On the 375 px phone: no page scrolls sideways and everything you tap is 40 px tall.
// And no page asks the API the same thing again and again.
import { expect, test } from "@playwright/test";

import { chapters } from "../explore/content.js";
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
  await open(page, "/modules");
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

// ---------- The public 3D story (/explore) ----------

// Open the story and wait until the loading screen has gone and chapter 1 is shown.
async function openStory(page) {
  await page.goto("/explore");
  await expect(page.locator(".explore-loader")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator("h1#chapter-title")).toHaveText(chapters[0].title);
}

test("explore: on the phone no chapter scrolls sideways and everything you tap is 40 px tall", async ({ page, isMobile }) => {
  test.skip(!isMobile, "only for the phone");
  await openStory(page);
  const problems = [];
  for (let i = 0; i < chapters.length; i += 1) {
    await page.evaluate((n) => window.scrollTo(0, 1.3 * window.innerHeight * n), i);
    await expect(page.locator("h1#chapter-title")).toHaveText(chapters[i].title);
    const found = await page.evaluate(() => {
      const wide = document.documentElement.scrollWidth - window.innerWidth;
      const small = [...document.querySelectorAll(".explore-root button, .explore-root a[href], .explore-root input, .explore-root select")]
        .filter((e) => {
          const box = (e.type === "checkbox" ? e.closest("label") : e).getBoundingClientRect();
          return box.width > 1 && box.height > 1 && box.height < 39.5 && !e.closest("[aria-hidden=true], dialog:not([open])");
        }).map((e) => `${e.tagName} ${(e.getAttribute("aria-label") || e.innerText || "").slice(0, 30)}`);
      return { wide, small };
    });
    if (found.wide > 0) problems.push(`chapter ${i + 1} scrolls sideways by ${found.wide} px`);
    for (const name of found.small) problems.push(`chapter ${i + 1}: ${name} is less than 40 px tall`);
  }
  expect(problems).toEqual([]);
});

test("explore: Tab, Escape and the arrow keys; no dashboard menu or top bar", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has no keyboard");
  await openStory(page);
  await expect(page.locator("aside[aria-label=Menu]"), "the dashboard menu").toHaveCount(0);
  await expect(page.getByRole("button", { name: "Change the theme" }), "the dashboard top bar").toHaveCount(0);

  // Tab reaches the top bar and its Next button, and every stop shows a focus ring
  const stops = [];
  for (let i = 0; i < 15; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;           // past the last control
      const s = getComputedStyle(e);
      return { name: (e.getAttribute("aria-label") || e.innerText || e.tagName).trim(), inTopBar: Boolean(e.closest(".explore-topbar")),
        marked: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 };
    });
    if (!stop) break;
    stops.push(stop);
  }
  expect(stops.some((s) => s.inTopBar), "Tab reaches the top bar").toBe(true);
  expect(stops.map((s) => s.name), "Tab reaches Next").toContain("Next →");
  expect(stops.filter((s) => !s.marked).map((s) => s.name), "focused, but nothing shows it").toEqual([]);

  // Escape closes the Modules and the Code dialogs
  for (const name of ["◈ Modules", "</> Code"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }

  // The right arrow goes to chapter 2, and the counter says so
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("h1#chapter-title")).toHaveText(chapters[1].title);
  await expect(page.locator(".explore-counter .sr-only")).toHaveText("Chapter 2 of 20");
});
