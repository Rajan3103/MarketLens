// Tests for how much the 3D scene draws on each device (scene/quality.js). Run with: npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import { qualityFor } from "./scene/quality.js";

test("a normal laptop gets the full scene", () => {
  const q = qualityFor({ width: 1440, cores: 8 });
  assert.deepEqual(q, { lite: false, still: false, particleScale: 1, bloomScale: 1, maxPixelRatio: 2, orbit: true });
});

test("phones (below 768px) get lite mode: half the points, half-resolution bloom, dpr 1.5, no orbit", () => {
  for (const width of [375, 767]) {
    const q = qualityFor({ width, cores: 8 });
    assert.equal(q.lite, true);
    assert.equal(q.particleScale, 0.5);
    assert.equal(q.bloomScale, 0.5);
    assert.equal(q.maxPixelRatio, 1.5);
    assert.equal(q.orbit, false);
  }
  assert.equal(qualityFor({ width: 768, cores: 8 }).lite, false);
});

test("weak devices (4 cores or fewer) get lite mode; an unknown core count does not", () => {
  assert.equal(qualityFor({ width: 1440, cores: 4 }).lite, true);
  assert.equal(qualityFor({ width: 1440, cores: 2 }).lite, true);
  assert.equal(qualityFor({ width: 1440, cores: 6 }).lite, false);
  assert.equal(qualityFor({ width: 1440, cores: undefined }).lite, false);
});

test("reduced motion makes the scene still, on any device", () => {
  assert.equal(qualityFor({ width: 1440, cores: 8, reducedMotion: true }).still, true);
  assert.equal(qualityFor({ width: 375, cores: 8, reducedMotion: true }).still, true);
});

test("the dashboard never loads three.js (only explore/scene imports it)", () => {
  const root = new URL("../", import.meta.url);
  for (const dir of ["app", "components", "lib"]) {
    for (const name of readdirSync(new URL(dir, root), { recursive: true })) {
      if (!/\.(m?js|jsx)$/.test(name)) continue;
      const text = readFileSync(new URL(`${dir}/${name.replaceAll("\\", "/")}`, root), "utf8");
      assert.doesNotMatch(text, /from ["']three|explore\/scene/, `${dir}/${name}`);
    }
  }
});
