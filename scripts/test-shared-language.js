"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("assets/ils-i18n.js", "utf8");
new vm.Script(source, { filename: "assets/ils-i18n.js" });
const checks = [
  ["dynamic observer is installed", /observeDynamicContent\(\)/.test(source) && /new MutationObserver/.test(source)],
  ["observer scans newly inserted elements", /record\.addedNodes\.forEach/.test(source) && /mark\(node\)/.test(source)],
  ["dynamic translated strings use the selected locale", /translateText\(el\.getAttribute\("data-ils-original"\),lang\)/.test(source)],
  ["editable and user-provided content is excluded", /contenteditable='true'/.test(source) && /data-ils-user-content/.test(source)],
  ["existing language selector invokes shared set flow", /existing\.addEventListener\("change",e=>set\(e\.target\.value\)\)/.test(source)],
  ["observer watches only added child nodes", /observe\(document\.body,\{childList:true,subtree:true\}\)/.test(source)]
];
for (const [label, ok] of checks) {
  console.log((ok ? "PASS " : "FAIL ") + label);
  if (!ok) process.exitCode = 1;
}
