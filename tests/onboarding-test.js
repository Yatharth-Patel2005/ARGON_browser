const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

// Exercise the actual renderer's onboarding functions against a minimal DOM/IPC double.
// This tests state transitions, not Electron's native Windows mouse hit-testing.
const source = fs.readFileSync(require("node:path").join(__dirname, "../src/chrome.js"), "utf8");
const section = source.slice(source.indexOf("let obBusy ="), source.indexOf("/* Drawer Panel */"));
function harness() {
  const nodes = new Map();
  function node(id) {
    if (!nodes.has(id)) {
      const classes = new Set();
      nodes.set(id, { classList: { contains: x => classes.has(x), add: x => classes.add(x), remove: x => classes.delete(x) },
        style: {}, children: [], append(...args) { this.children.push(...args); },
        set innerHTML(value) { this.children = []; for (const match of value.matchAll(/id="([^"]+)"/g)) nodes.delete(match[1]); } });
    }
    return nodes.get(id);
  }
  const settings = { glass: "liquid", theme: "dark", searchEngine: "google", onboarded: false };
  const persisted = { ...settings };
  let reject = false;
  const ctx = vm.createContext({
    ST: { settings }, obStep: 0, $: node,
    mk: (tag, cls, text) => ({tag, className: cls, textContent: text, children: [], append(...args) { this.children.push(...args); }}),
    openModal(id, render) { node(id).classList.add("open"); render(); },
    closeModals() { node("onboardBack").classList.remove("open"); },
    showToast() {},
    window: { argon: {
      async saveSetting(k,v) { if (reject) throw Error("disk failure"); persisted[k] = v; },
      async applyPreset() {}, async importBrowser() {}
    }}
  });
  vm.runInContext(section, ctx);
  return {ctx, node, settings, persisted, reject: () => reject = true,
    open: () => vm.runInContext("openOnboarding()", ctx)};
}
(async () => {
  const h = harness();
  h.open(); await h.node("obNext").onclick();
  assert.equal(h.node("obDots").textContent, "2 / 5");
  h.open();
  assert.equal(h.node("obDots").textContent, "2 / 5", "duplicate startup notification must not reset wizard");
  await h.node("obPrev").onclick();
  await h.node("obGlass").children[2].onclick();
  assert.equal(h.persisted.glass, "solid");
  assert.ok(h.node("obGlass").children[2].className.includes("active"), "acknowledged selection must appear even before state event");
  h.reject();
  await h.node("obSkip").onclick();
  assert.ok(h.node("onboardBack").classList.contains("open"), "failed save must not dismiss wizard");
  console.log("Onboarding regression checks passed");
})().catch(e => { console.error(e); process.exitCode = 1; });
