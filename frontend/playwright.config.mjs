// Settings for the browser tests (npm run test:e2e): Playwright opens the real web app in Chromium, without a window.
//
// It starts two programs by itself and stops them afterwards, on their own ports, so your own API (8000) and web app
// (3000) can keep running and are never touched:
//   1. scripts/demo_api.py on port 8100: the Python API without keys, in paper mode, on the TEST database
//   2. a production build of this web app (in .next-e2e) on port 3100, which talks to that API
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "@playwright/test";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const API_PORT = 8100;
const WEB_PORT = 3100;

// The Python of the project's virtual environment (Windows, then Ubuntu), or the one on PATH (e.g. in a container).
const PYTHON = [".venv/Scripts/python.exe", ".venv/bin/python", "venv/Scripts/python.exe", "venv/bin/python"]
  .map((file) => path.join(ROOT, file)).find(existsSync) || (process.platform === "win32" ? "python" : "python3");

export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  outputDir: "test-results",
  reporter: "list",
  timeout: 60_000,
  fullyParallel: true,
  workers: 3,
  // The first try has no trace (--trace off); a test that fails runs once more with one, kept in test-results/.
  // A test that passes only the second time still counts as failed.
  retries: 1,
  failOnFlakyTests: true,
  use: { baseURL: `http://127.0.0.1:${WEB_PORT}`, trace: "on-first-retry", screenshot: "only-on-failure",
    timezoneId: "Asia/Kolkata", locale: "en-IN" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
  ],
  webServer: [
    { name: "api", command: `"${PYTHON}" scripts/demo_api.py --port ${API_PORT}`, cwd: ROOT,
      url: `http://127.0.0.1:${API_PORT}/api/health`, timeout: 120_000, reuseExistingServer: false, stdout: "pipe" },
    { name: "web", command: `npx next build && npx next start -p ${WEB_PORT}`, cwd: HERE,
      url: `http://127.0.0.1:${WEB_PORT}/login`, timeout: 300_000, reuseExistingServer: false,
      env: { BACKEND_URL: `http://127.0.0.1:${API_PORT}`, NEXT_DIST_DIR: ".next-e2e" } },
  ],
});
