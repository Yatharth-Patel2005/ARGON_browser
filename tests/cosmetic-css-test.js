const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname,"../src/preload-page.js"),"utf8");
const css = source.slice(source.indexOf("const AD_COSMETIC_CSS"),source.indexOf("const KILL_ANIMATIONS_CSS"));
for (const selector of ['ins.adsbygoogle','ytd-ad-slot-renderer','shreddit-ad-post','[id^="google_ads_iframe"]']) {
  assert.ok(css.includes(selector), "CSS must preserve " + selector);
}
assert.match(css,/display: none !important/);
assert.ok(!source.includes("startDynamicAdSweeper"));
console.log("Cosmetic filter coverage checks passed (static)");
