// Settings for npm run screenshots: the same two programs as the browser tests (playwright.config.mjs), but the API
// starts with empty tables that tests/screenshots.setup.js fills with made-up sample data, then tests/screenshots.shot.js
// takes every page in dark and light, on a desktop and on a phone.
import { defineConfig } from "@playwright/test";

import base from "./playwright.config.mjs";

const [desktop, phone] = base.projects;
const needs = { testMatch: "*.shot.js", dependencies: ["sample data"] };
const [api, web] = base.webServer;

export default defineConfig({
  ...base,
  retries: 0,
  timeout: 180_000,
  projects: [
    { name: "sample data", testMatch: "screenshots.setup.js" },
    ...["dark", "light"].flatMap((theme) => [
      { ...needs, name: `desktop-${theme}`, use: desktop.use, metadata: { theme } },
      { ...needs, name: `phone-${theme}`, use: phone.use, metadata: { theme } },
    ]),
  ],
  webServer: [{ ...api, command: `${api.command} --empty` }, web],
});
