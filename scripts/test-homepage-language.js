const fs = require("node:fs");
const assert = require("node:assert/strict");
const html = fs.readFileSync("index.html", "utf8");

const required = [
  'const liveUiText={',
  '"en-IN":{listening:"🎙️ Listening… Please describe your issue."',
  'function liveText(key)',
  '$("hint").textContent=liveText("listening")',
  '$("hint").textContent=liveText("received")',
  '$("hint").textContent=liveText("voiceError")',
  '$("hint").textContent=liveText("chipSelected")',
  '$("hint").textContent=liveText("govSelected")',
  '||liveText("voiceDefault")',
  'nav.setAttribute("aria-label",liveText("nav"))'
];
for (const fragment of required) assert.ok(html.includes(fragment), `Missing localized homepage behavior: ${fragment}`);

for (const fragment of [
  'अब “मेरी मदद शुरू करें” दबाएं',
  '🎙️ सुन रहा हूँ… अपनी problem बताइए.',
  'Voice input नहीं मिला. आप type भी कर सकते हैं.'
]) assert.ok(!html.includes(fragment), `Unlocalized live string remains: ${fragment}`);

console.log("Homepage language consistency contract passed.");
