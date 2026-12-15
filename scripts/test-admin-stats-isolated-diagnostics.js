"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const admin = fs.readFileSync("admin.html", "utf8");
const start = admin.indexOf("async function loadStats(){");
const end = admin.indexOf("\n}\n\nfunction statusOptions", start);
assert.ok(start >= 0 && end > start, "loadStats function must exist");
const loadStats = admin.slice(start, end + 2);

assert.ok(loadStats.includes("Promise.allSettled(metrics.map(metric=>metric.load()))"),
  "each dashboard metric must settle independently");
assert.ok(loadStats.includes('target.textContent=result.value'),
  "successful metrics must remain visible");
assert.ok(loadStats.includes('target.textContent="Unavailable"'),
  "failed metrics must not be presented as zero");
assert.ok(loadStats.includes("failures.push(metric.label"),
  "failure message must identify the affected metric");
assert.ok(!loadStats.includes("Promise.all(["), "one failed metric must not blank all metrics");

console.log("PASS: Admin dashboard metrics load and report failures independently.");
