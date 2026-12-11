const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const main=fs.readFileSync(require("node:path").join(__dirname,"../src/main.js"),"utf8");
const chrome=fs.readFileSync(require("node:path").join(__dirname,"../src/chrome.js"),"utf8");
const extract=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)));
const ctx=vm.createContext({URL,ST:{settings:{searchEngine:"custom:docs",customProviders:[{kw:"docs",url:"https://docs.example/search?q=%s"}]},siteShortcuts:[{kw:"yt",url:"https://youtube.com/results?search_query=%s"}]},state:{history:[],closedStack:[],spaces:[{id:"personal"}],currentSpace:"personal"},Date,clearTimeout(){},setTimeout(){},savePersisted(){},app:{on(){}},isInternalUrl:u=>u.startsWith("argon://")});
vm.runInContext(extract(chrome,"function resolveUrl(","function runBarCommand("),ctx);
assert.equal(vm.runInContext('resolveUrl("yt music & more")',ctx),"https://youtube.com/results?search_query=music%20%26%20more");
assert.equal(vm.runInContext('resolveUrl("hello world")',ctx),"https://docs.example/search?q=hello%20world");
assert.equal(vm.runInContext('resolveUrl("example.com")',ctx),"https://example.com");
vm.runInContext(extract(main,"function validSearchTemplate(","ipcMain.handle(\"argon:saveSearchConfig\""),ctx);
assert.equal(vm.runInContext('validSearchTemplate("https://example.com/?q=%s")',ctx),true);
assert.equal(vm.runInContext('validSearchTemplate("javascript:%s")',ctx),false);
vm.runInContext(extract(main,"let historySaveTimer;","async function syncScrollbarCssForView"),ctx);
vm.runInContext('recordHistory({url:"https://secret.example",isPrivate:true});recordHistory({url:"https://example.com",title:"Example"});recordHistory({url:"https://example.com",title:"Updated"});',ctx);
assert.equal(ctx.state.history.length,1);assert.equal(ctx.state.history[0].title,"Updated");
assert.ok(chrome.includes('r.onclick = () => executeNtSuggestion(it)'));
console.log("Contribution logic checks passed: URL encoding, template validation, private history exclusion, de-duplication and click handler");

ctx.createTab = (url, opts) => ({ url, ...opts });
ctx.state.tabs = [{ id: 1, isPrivate: true }, { id: 2, isPrivate: false }];
vm.runInContext(extract(main, "function createTabFromActive(", "function createTab(url"), ctx);
ctx.state.activeTabId = 1;
const child = ctx.createTabFromActive("https://private.example");
assert.equal(child.isPrivate, true);
ctx.recordHistory(child);
assert.equal(ctx.state.history.some(entry => entry.url === child.url), false);
assert.equal(ctx.createTabFromActive("argon://newtab", { isPrivate: false }).isPrivate, false);
ctx.state.activeTabId = 2;
assert.equal(ctx.createTabFromActive("https://example.com").isPrivate, false);
assert.equal(ctx.createTabFromActive("argon://newtab", { isPrivate: true }).isPrivate, true);
console.log("Child tab privacy inheritance and explicit regular/private mode checks passed");

ctx.views = new Map([[2, {}]]);
ctx.lastWebTabId = 2;
ctx.state.tabs[0].url = "argon://newtab";
ctx.state.tabs[1].url = "https://regular.example";
vm.runInContext(extract(main, "function getTargetWebTab()", "// Enhanced Split View"), ctx);
ctx.state.activeTabId = 1;
assert.equal(ctx.getTargetWebTab(), null);
ctx.state.activeTabId = 2;
assert.equal(ctx.getTargetWebTab().id, 2);
console.log("Web commands stay within the active tab's privacy mode");

vm.runInContext(extract(main, "const ZOOM_LEVELS", "function adjustZoom("), ctx);
assert.equal(ctx.nextZoomFactor(1.1, 0.1), 1.25);
assert.equal(ctx.nextZoomFactor(1.5, -0.1), 1.25);
assert.equal(ctx.nextZoomFactor(1.25, 0), 1);
assert.equal(ctx.nextZoomFactor(3, 0.1), 3);
console.log("Standard zoom steps, 125% zoom and 100% reset checks passed");

vm.runInContext(extract(main, "function styleOrigin(", "function syncSiteStyle("), ctx);
assert.equal(ctx.styleOrigin("https://example.com:8443/path"), "https://example.com:8443");
assert.equal(ctx.styleOrigin("http://example.com/path"), "http://example.com");
assert.equal(ctx.styleOrigin("file:///home/example.html"), null);
assert.equal(ctx.styleOrigin("argon://newtab"), null);

ctx.state.adBlockPausedSites = ["example.com"];
vm.runInContext(extract(main, "function isAdBlockPaused(", "function configureSession("), ctx);
assert.equal(ctx.isAdBlockPaused({ url: "https://example.com/page" }), true);
assert.equal(ctx.isAdBlockPaused({ url: "https://other.example.com/page" }), false);
assert.equal(ctx.isAdBlockPaused(null), false);
console.log("Site CSS origin boundaries and Shield pause checks passed");

const menu = { offsetWidth: 315, offsetHeight: 220, style: {}, replaceChildren() {}, querySelector() {} };
const menuContext = vm.createContext({
  $: () => menu, window: { innerWidth: 900, innerHeight: 600 }, syncOverlayVisibility() {}
});
vm.runInContext(extract(chrome, "function showCtxMenu(", "function hideCtxMenu("), menuContext);
menuContext.showCtxMenu(880, 590, []);
assert.equal(menu.style.left, "585px");
assert.equal(menu.style.top, "380px");
console.log("Wide context menus remain inside the viewport");

vm.runInContext(extract(main, "function restorableURL(", "function saveLastSession("), ctx);
const saved = ctx.sessionSnapshot([
  {id:1, url:"https://example.com/a", spaceId:"work"},
  {id:2, url:"https://private.example/", isPrivate:true},
  {id:3, url:"https://example.com/b", spaceId:"school"},
  {id:4, url:"https://user:pass@example.com"}
], 3);
assert.deepEqual(JSON.parse(JSON.stringify(saved)), [
  {url:"https://example.com/a", spaceId:"work", active:false},
  {url:"https://example.com/b", spaceId:"school", active:true}
]);
console.log("Session serialization preserves order, spaces and selection and excludes private and credential-bearing URLs");

const pageSource = fs.readFileSync(require("node:path").join(__dirname, "../src/preload-page.js"), "utf8");
const gestures = [];
let wheel, clock = 1000;
vm.runInNewContext(pageSource.slice(pageSource.indexOf("// Precision touchpads")), {
  window: {addEventListener: (_, fn) => { wheel = fn; }},
  performance: {now: () => clock},
  ipcRenderer: {send: (_, direction) => gestures.push(direction)}
});
function scroll(dx, extras = {}) {
  clock += 10;
  wheel({deltaX:dx, deltaY:0, deltaMode:0, composedPath:() => [], ...extras});
}
for (let i=0; i<60; i++) scroll(-5);
clock += 300;
for (let i=0; i<30; i++) scroll(5);
clock += 300;
scroll(-150, {ctrlKey:true});
scroll(-150, {deltaY:170});
assert.deepEqual(gestures, ["back", "forward"]);
console.log("Precision touchpad deltas, momentum, pinch and vertical scrolling checks passed");

const downloadsContext = vm.createContext({
  state: {activeTabId: 1, tabs: [{id: 1}], downloads: [
    {id:"legacy"}, {id:"active"}, {id:"private", private:true}
  ]},
  downloadItems: new Map([["active", {}]]), savePersisted() {}, broadcastState() {},
  ipcMain: {handle(_, handler) { handler(); }}
});
vm.runInContext(main.split("\n").find(line => line.startsWith('ipcMain.handle("argon:clearDownloads"')), downloadsContext);
assert.deepEqual(Array.from(downloadsContext.state.downloads, item => item.id), ["active","private"]);

const paletteInput = {};
const paletteContext = vm.createContext({
  $: () => paletteInput, items: Array(50).fill({}), sel: 35, PALETTE_RESULT_LIMIT: 36, paintPalette() {}
});
vm.runInContext(extract(chrome, '$("pin").onkeydown =', '\n};') + '\n};', paletteContext);
paletteInput.onkeydown({key:"ArrowDown", preventDefault() {}});
assert.equal(paletteContext.sel, 35);

const attributes = {};
const buttonContext = vm.createContext({
  mk: () => ({replaceChildren() {}, setAttribute(key, value) {attributes[key] = value;}}),
  icon: () => ({})
});
vm.runInContext(extract(chrome, "function btn(", "function showToast("), buttonContext);
buttonContext.btn("close", "Remove bookmark", () => {});
assert.equal(attributes["aria-label"], "Remove bookmark");
