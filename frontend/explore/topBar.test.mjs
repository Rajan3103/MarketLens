// Tests for the top bar's code samples and syntax colouring (hud/codeSamples.js), and the print stylesheet.
// Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { CODE_SAMPLES, highlight } from "./hud/codeSamples.js";

const css = readFileSync(new URL("./explore.css", import.meta.url), "utf8");
const sample = (id) => CODE_SAMPLES.find((s) => s.id === id);

test("three tabs: Pine Script v6, Python API and Webhook JSON", () => {
  assert.deepEqual(CODE_SAMPLES.map((s) => s.label), ["Pine Script v6", "Python API", "Webhook JSON"]);
  assert.match(sample("pine").code, /^\/\/@version=6/);
  assert.match(sample("python").code, /"http:\/\/localhost:8000\/api\/[a-z/-]+"/);
});

test("no key, password or secret is written in any sample", () => {
  for (const { code, label } of CODE_SAMPLES) {
    assert.doesNotMatch(code, /(api[_-]?key|access[_-]?token|client[_-]?secret|authorization|bearer)\s*["':=]/i, label);
    assert.doesNotMatch(code, /"password"\s*:/i, label);
  }
  const webhook = JSON.parse(sample("webhook").code);
  assert.equal(webhook.secret, "<your WEBHOOK_SECRET>");
  assert.deepEqual(Object.keys(webhook), ["secret", "strategy", "symbol", "action", "qty", "price", "note"]);
});

test("colouring keeps every character and finds comments, strings, numbers, keywords and JSON keys", () => {
  for (const { code, id } of CODE_SAMPLES) assert.equal(highlight(code, id).map((p) => p.text).join(""), code);
  const kinds = (code, lang) => highlight(code, lang).filter((p) => p.kind).map((p) => [p.kind, p.text]);
  assert.deepEqual(kinds('fast = ta.ema(close, 9) // fast line', "pine"),
    [["kw", "ta"], ["fn", "ema"], ["kw", "close"], ["num", "9"], ["comment", "// fast line"]]);
  assert.deepEqual(kinds('import requests  # get "x"', "python"), [["kw", "import"], ["comment", '# get "x"']]);
  assert.deepEqual(kinds('{"qty": 10, "note": "a \\"b\\""}', "webhook"),
    [["key", '"qty"'], ["num", "10"], ["key", '"note"'], ["str", '"a \\"b\\""']]);
});

test("Project PDF prints the chapters on white without the canvas and the HUD", () => {
  const print = css.slice(css.indexOf("@media print"));
  assert.ok(print.length > 20, "an @media print block");
  for (const hidden of ["explore-canvas", "explore-topbar", "explore-view"]) assert.ok(print.includes(hidden), hidden);
  assert.match(print, /\.explore-print \{ display: block/);
  assert.match(print, /background: #fff/);
});
