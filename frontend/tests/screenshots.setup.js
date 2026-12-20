// First step of npm run screenshots: fill the test database with made-up data and write down what the browser needs.
import { mkdirSync, writeFileSync } from "node:fs";

import { test } from "@playwright/test";

import { makeSampleData } from "./sampleData.js";

test("make the sample data", async ({ request, baseURL }) => {
  const stored = await makeSampleData(request, baseURL);
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/sample.json", JSON.stringify(stored));
});
