const $ = id => document.getElementById(id);
const QUICK_COLORS = ["#ffffff", "#a1a1aa", "#3b82f6", "#22c55e", "#f97316", "#ef4444", "#ec4899"];
const QUICK_EMOJIS = ["🏠", "💼", "🔬", "🎨", "⚡", "🎮", "📚", "🔒", "🌍", "🎵"];
const PASTEL_COLORS = [
  { name: "Lavender Mist", hex: "#e8dff5" },
  { name: "Mint Cream", hex: "#dcf5e8" },
  { name: "Peach Blush", hex: "#fce1d6" },
  { name: "Sky Breeze", hex: "#dce8f5" },
  { name: "Rose Milk", hex: "#f8dce6" },
  { name: "Lemon Chiffon", hex: "#fbf3d5" },
  { name: "Sage Fog", hex: "#e0ebe2" },
  { name: "Warm Sand", hex: "#efe6da" },
  { name: "Cloud White", hex: "#f4f4f6" },
  { name: "Obsidian", hex: "#18181b" }
];

let ST = null;
let selectedMediaTabId = null;
let sel = 0;
let items = [];
let ntSuggestItems = [];
let ntSel = -1;
let ntSuggestTimer = 0;
let ntRequest = 0;
let isolated = false;
let chosenColor = "#3b82f6";
let editingSpaceId = null;
let rafQueued = false;
let activeSettingsSection = "Appearance";
let folderDialogMode = "pinFolder";
let obStep = 0;
let toastTimer = 0;
let currentRamMB = 0;
let detectedCwsId = null;
let draggedTabId = null;

let pdfMode = "native";
let pdfZoom = 100;
let pdfRot = 0;
let pdfInverted = false;
let pdfPaper = "dark";

function mk(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function btn(name, title, fn, cls = "mini") {
  const b = mk("button", cls);
  b.replaceChildren(icon(name));
  if (title) {
    b.title = title;
    b.setAttribute("aria-label", title);
  }
  b.onclick = e => { e.stopPropagation(); fn(e); };
  return b;
}

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

function hexLuminance(hex) {
  const m = String(hex || "").replace("#", "");
  if (m.length !== 6) return 0.1;
  return (0.2126 * parseInt(m.slice(0, 2), 16) + 0.7152 * parseInt(m.slice(2, 4), 16) + 0.0722 * parseInt(m.slice(4, 6), 16)) / 255;
}

function rgbToHex(r, g, b) {
  return "#" + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
}

function analyzeWallImage(dataUrl) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 48; c.height = 48;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, 48, 48);
        const data = ctx.getImageData(0, 0, 48, 48).data;
        let rS = 0, gS = 0, bS = 0, cnt = 0;
        for (let i = 0; i < data.length; i += 4) { rS += data[i]; gS += data[i + 1]; bS += data[i + 2]; cnt++; }
        const r = rS / cnt, g = gS / cnt, b = bS / cnt;
        const theme = ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) > 0.54 ? "light" : "dark";
        const sr = theme === "light" ? (r * 0.25 + 245 * 0.75) : (r * 0.28 + 20 * 0.72);
        const sg = theme === "light" ? (g * 0.25 + 245 * 0.75) : (g * 0.28 + 20 * 0.72);
        const sb = theme === "light" ? (b * 0.25 + 248 * 0.75) : (b * 0.28 + 24 * 0.72);
        resolve({ theme, searchBarColor: rgbToHex(sr, sg, sb) });
      } catch (e) { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function pickAndAnalyzeWallImage() {
  const dataUrl = await window.argon.pickWallImage();
  if (!dataUrl) return;
  if (ST?.settings?.autoThemeFromWall) {
    const res = await analyzeWallImage(dataUrl);
    if (res) {
      await window.argon.saveSettingsBatch({ theme: res.theme, searchBarColor: res.searchBarColor });
      showToast(`Matched ${res.theme} theme & search bar color from wallpaper`);
    }
  }
}

function resolveUrl(q) {
  q = String(q || "").trim();
  if (!q) return null;
  if (/^https?:\/\//i.test(q)) return q;
  const parts = q.split(/\s+/);
  if (parts.length >= 2 && ST?.siteShortcuts) {
    const sc = ST.siteShortcuts.find(s => s.kw.toLowerCase() === parts[0].toLowerCase());
    if (sc) return sc.url.replace("%s", encodeURIComponent(parts.slice(1).join(" ")));
  }
  if ((!/\s/.test(q) && /\.[a-z]{2,}(\/|:|$)/i.test(q)) || /^localhost(:|\/|$)/.test(q)) return "https://" + q;
  const eng = ST?.settings?.searchEngine || "duckduckgo";
  if (eng === "google") return "https://www.google.com/search?q=" + encodeURIComponent(q);
  if (eng === "brave") return "https://search.brave.com/search?q=" + encodeURIComponent(q);
  if (eng === "bing") return "https://www.bing.com/search?q=" + encodeURIComponent(q);
  if (eng === "kagi") return "https://kagi.com/search?q=" + encodeURIComponent(q);
  const custom = ST?.settings?.customProviders?.find(x => "custom:" + x.kw === eng);
  if (custom) return custom.url.replace("%s", encodeURIComponent(q));
  if (eng === "custom" && ST?.settings?.customSearchUrl) return ST.settings.customSearchUrl.replace("%s", encodeURIComponent(q));
  return "https://duckduckgo.com/?q=" + encodeURIComponent(q);
}

function runBarCommand(cmdId) {
  if (cmdId === "pdf") window.argon.openPdfDialog();
  else if (cmdId === "split") window.argon.toggleSplit();
  else if (cmdId === "reader") window.argon.toggleReader();
  else if (cmdId === "capture") window.argon.capturePage();
  else if (cmdId === "darken") window.argon.toggleDarkenPage();
  else if (cmdId === "hide") window.argon.startHideElement();
  else if (cmdId === "pip") window.argon.togglePiP();
  else if (cmdId === "translate") window.argon.translatePage(false);
  else if (cmdId === "freeram") window.argon.freeRamNow();
  else if (cmdId === "store") window.argon.openChromeWebStore();
  else if (cmdId === "private") window.argon.createTab("argon://newtab", { active: true, isPrivate: true });
  else if (cmdId === "devtools") window.argon.openDevTools();
  else if (cmdId === "siteStyle") openDrawer("siteStyle");
  else if (cmdId === "settings") window.argon.createTab("argon://settings", { active: true });
}

function scheduleRender() {
  if (rafQueued) return;
  rafQueued = true;
  requestAnimationFrame(() => { rafQueued = false; render(); });
}

function applySettings(s) {
  for (const [k, v] of Object.entries(s)) {
    if (typeof v !== "object" && k !== "newTabWallImage") document.body.dataset[k] = String(v);
  }
  document.body.dataset.fullscreen = String(!!ST?.isFullscreen);
  document.documentElement.style.setProperty("--radius", (Number(s.cornerRadius) ?? 12) + "px");
  document.documentElement.style.setProperty("--card-pad", (Number(s.cardPadding) ?? 8) + "px");

  // Solid Color Theme (custom pastel or clean theme default)
  if (s.solidColor) {
    document.documentElement.style.setProperty("--solid-bg", s.solidColor);
  } else {
    document.documentElement.style.removeProperty("--solid-bg");
  }

  // Search bar color wheel override + auto-contrast text
  if (s.searchBarColor && /^#[0-9a-f]{6}$/i.test(s.searchBarColor)) {
    const lum = hexLuminance(s.searchBarColor);
    document.documentElement.style.setProperty("--searchbar-bg", s.searchBarColor);
    document.documentElement.style.setProperty("--searchbar-fg", lum > 0.5 ? "#111113" : "#f4f4f5");
    document.documentElement.style.setProperty("--searchbar-muted", lum > 0.5 ? "#52525b" : "#a1a1aa");
  } else {
    document.documentElement.style.removeProperty("--searchbar-bg");
    document.documentElement.style.removeProperty("--searchbar-fg");
    document.documentElement.style.removeProperty("--searchbar-muted");
  }

  if (s.layout === "sidebar") $("sidebar").style.width = Math.max(180, Math.min(420, Number(s.sidebarWidth) || 244)) + "px";
  else if (s.layout === "icons" && document.body.dataset.hoverExpanded !== "true") $("sidebar").style.width = "54px";

  const nt = $("newtabView");
  nt.style.backgroundImage = ""; nt.style.backgroundColor = ""; nt.style.backgroundSize = "";
  if (s.newTabWall === "gradient") {
    nt.style.backgroundImage = s.theme === "light" ? "linear-gradient(145deg, #ffffff 0%, #e4e4e7 100%)" : "linear-gradient(145deg, #1b1b1e 0%, #0f0f11 100%)";
  } else if (s.newTabWall === "dots") {
    nt.style.backgroundImage = `radial-gradient(${s.theme === "light" ? "rgba(0,0,0,.11)" : "rgba(255,255,255,.10)"} 1px, transparent 1px)`;
    nt.style.backgroundSize = "20px 20px";
  } else if (s.newTabWall === "solid" && s.newTabWallColor) {
    nt.style.backgroundColor = s.newTabWallColor;
  } else if (s.newTabWall === "image" && s.newTabWallImage) {
    nt.style.backgroundImage = `url("${s.newTabWallImage}")`;
    nt.style.backgroundSize = "cover";
  }
}

function visual(t) {
  const v = mk("span", "visual");
  if (t.isPrivate) { v.replaceChildren(icon("lock")); return v; }
  if (t.url === "argon://newtab") { v.replaceChildren(icon("globe")); return v; }
  if (t.url === "argon://settings") { v.replaceChildren(icon("settings")); return v; }
  if (t.url === "argon://pdf") { v.replaceChildren(icon("pdf")); return v; }
  if (ST.settings.tabDisplay === "letter") {
    v.classList.add("letter"); v.textContent = (t.title || "?")[0].toUpperCase();
  } else if (t.favicon && /^(https?|data):/.test(t.favicon)) {
    const i = new Image(); i.src = t.favicon; i.onerror = () => v.replaceChildren(icon("globe")); v.append(i);
  } else {
    v.replaceChildren(icon("globe"));
  }
  return v;
}

function showCtxMenu(x, y, entries) {
  const m = $("ctxMenu");
  m.replaceChildren(...entries.map(en => {
    const b = mk("button", "ctx-item", en.label);
    b.onclick = () => { hideCtxMenu(); en.run(); };
    return b;
  }));
  m.hidden = false;
  syncOverlayVisibility();
  m.querySelector("button")?.focus({ preventScroll: true });
  m.style.left = "0px";
  m.style.left = Math.max(0, Math.min(x, window.innerWidth - m.offsetWidth)) + "px";
  m.style.top = Math.max(0, Math.min(y, window.innerHeight - m.offsetHeight)) + "px";
}
function hideCtxMenu() {
  const menu = $("ctxMenu");
  if (menu.hidden) return;
  menu.hidden = true;
  syncOverlayVisibility();
}
window.addEventListener("click", hideCtxMenu);

function openTabContextMenu(e, t) {
  e.preventDefault(); e.stopPropagation();
  const entries = [{ label: "Edit tab address…", run: () => {
    openModal("panelBack", () => {
      $("panelTitle").textContent = "Edit tab address";
      $("panelAction").hidden = true;
      const form = mk("form", "prow");
      const input = mk("input", "field");
      input.setAttribute("aria-label", "Address or search");
      input.value = t.url.startsWith("argon://") ? "" : t.url;
      const go = mk("button", "chip-btn", "Go");
      form.append(input, go);
      form.onsubmit = async event => {
        event.preventDefault();
        const url = resolveUrl(input.value);
        if (!url) return;
        await window.argon.activateTab(t.id);
        await window.argon.navigateTab(t.id, url);
        closeModals();
      };
      $("panelBody").replaceChildren(form);
      input.focus(); input.select();
    });
  } }];
  if (!t.pinned) {
    entries.push({ label: "Pin to this Space", run: () => window.argon.pinTab(t.id, true, "space", null) });
    entries.push({ label: "Pin in Every Space", run: () => window.argon.pinTab(t.id, true, "global", null) });
  } else {
    entries.push({ label: t.pinScope === "global" ? "Make Space-only Pin" : "Keep in Every Space", run: () => window.argon.pinTab(t.id, true, t.pinScope === "global" ? "space" : "global", t.pinFolderId) });
    entries.push({ label: "Unpin", run: () => window.argon.pinTab(t.id, false) });
  }
  entries.push({ label: "Duplicate Tab", run: () => window.argon.duplicateTab(t.id) });
  entries.push({ label: "Sleep Tab Now (Free RAM)", run: () => window.argon.sleepTabNow(t.id) });
  entries.push({ label: "Split View with this Tab", run: () => window.argon.toggleSplit(t.id) });
  if (t.url && /^https?:/i.test(t.url)) {
    entries.push({ label: "Peek in Glance", run: () => window.argon.openGlance(t.url) });
    entries.push({ label: "Copy URL", run: () => { navigator.clipboard?.writeText(t.url); showToast("Copied URL"); } });
  }
  for (const sp of ST.spaces.filter(x => x.id !== t.spaceId)) {
    entries.push({ label: `Move to Space: ${sp.emoji ? sp.emoji + " " : ""}${sp.name}`, run: () => window.argon.moveTabToSpace(t.id, sp.id) });
  }
  for (const f of ST.pinFolders.filter(f => f.spaceId === ST.currentSpace && !f.feedUrl)) {
    entries.push({ label: `Move to Folder: ${f.name}`, run: () => window.argon.pinTab(t.id, true, "space", f.id) });
  }
  for (const g of ST.tabGroups.filter(g => g.spaceId === ST.currentSpace)) {
    entries.push({ label: `Add to Group: ${g.name}`, run: () => window.argon.assignTabGroup(t.id, g.id) });
  }
  if (t.groupId) entries.push({ label: "Remove from Tab Group", run: () => window.argon.assignTabGroup(t.id, null) });
  try {
    const host = new URL(t.url).hostname;
    if (host) {
      const awake = ST.keepAwakeDomains.includes(host);
      entries.push({ label: awake ? `Allow ${host} to sleep` : `Keep ${host} awake`, run: () => window.argon.toggleKeepAwake(host) });
    }
  } catch (err) {}
  entries.push({ label: "Close Other Tabs in Space", run: () => window.argon.closeOtherTabs(t.id) });
  entries.push({ label: "Close Tab", run: () => window.argon.closeTab(t.id) });
  showCtxMenu(e.clientX, e.clientY, entries);
}

function openSpaceContextMenu(e, s) {
  e.preventDefault(); e.stopPropagation();
  const entries = [
    { label: "Edit Space (Name / Color / Emoji)", run: () => openSpaceDialog(s) },
    { label: s.isolated ? "Switch to Shared Cookies" : "Enable Isolated Cookies", run: () => window.argon.updateSpace(s.id, { isolated: !s.isolated }) }
  ];
  if (ST.spaces.length > 1) entries.push({ label: `Delete Space "${s.name}"`, run: () => window.argon.deleteSpace(s.id) });
  showCtxMenu(e.clientX, e.clientY, entries);
}

function renderTabRow(t, idx) {
  const r = mk("div", "tab-item" + (t.id === ST.activeTabId ? " active" : "") + (t.sleeping ? " sleeping" : "") + (t.id === ST.splitTabId ? " split-peer" : "") + (t.isPrivate ? " private-tab" : ""));
  r.dataset.id = t.id;
  r.title = t.title || t.url || "New Tab";
  if (t.edited) r.title += " · Kept awake because this page was edited";
  r.draggable = true;
  r.ondragstart = () => { draggedTabId = t.id; };
  r.ondragover = e => { e.preventDefault(); r.classList.add("drag-over"); };
  r.ondragleave = () => r.classList.remove("drag-over");
  r.ondrop = e => { e.preventDefault(); r.classList.remove("drag-over"); if (draggedTabId && draggedTabId !== t.id) window.argon.reorderTabs(draggedTabId, t.id); draggedTabId = null; };

  const pr = mk("div", "progress");
  pr.style.width = (t.progress || 0) + "%";
  r.append(pr, mk("span", "num", idx + 1), visual(t), mk("span", "title", t.title || "New Tab"));
  const a = mk("div", "actions");
  if (t.audible || t.muted) a.append(btn(t.muted ? "muted" : "volume", "Mute or unmute", () => window.argon.muteTab(t.id)));
  a.append(
    btn("split", "Split View", () => window.argon.toggleSplit(t.id), "mini hover-only"),
    btn("pin", "Pin to Space", () => window.argon.pinTab(t.id, true, "space", null), "mini hover-only"),
    btn("close", "Close", () => window.argon.closeTab(t.id))
  );
  r.append(a);
  r.onclick = () => window.argon.activateTab(t.id);
  r.oncontextmenu = e => openTabContextMenu(e, t);
  r.onauxclick = e => { if (e.button === 1) window.argon.closeTab(t.id); };
  return r;
}

function getMediaTabs() { return ST ? ST.tabs.filter(t => t.audible || t.hadMedia) : []; }

function cycleMediaTab(direction) {
  const list = getMediaTabs();
  if (list.length <= 1) return;
  let idx = list.findIndex(t => t.id === selectedMediaTabId);
  if (idx === -1) idx = 0;
  selectedMediaTabId = list[(idx + direction + list.length) % list.length].id;
  renderPlayer();
}

function renderPlayer() {
  const list = getMediaTabs();
  if (!list.length) { $("media").hidden = true; selectedMediaTabId = null; return; }
  if (!list.some(t => t.id === selectedMediaTabId)) {
    const au = list.find(t => t.audible);
    selectedMediaTabId = au ? au.id : list[0].id;
  }
  const idx = list.findIndex(t => t.id === selectedMediaTabId);
  const cur = list[idx];
  $("media").hidden = false;
  $("mediaTitle").textContent = cur.title || "Playing Audio";
  let host = "Playing";
  try { host = new URL(cur.url).hostname.replace(/^www\./, ""); } catch (e) {}
  $("mediaSub").textContent = cur.audible ? `${host} · Playing` : `${host} · Paused`;

  if (cur.favicon && /^(https?|data):/.test(cur.favicon)) {
    const img = new Image(); img.src = cur.favicon; img.onerror = () => $("mediaArt").replaceChildren(icon("volume"));
    $("mediaArt").replaceChildren(img);
  } else {
    $("mediaArt").replaceChildren(icon("volume"));
  }
  $("mediaBtn").replaceChildren(icon(cur.audible ? "pause" : "play"));

  const multi = list.length > 1;
  $("mediaPrev").hidden = !multi;
  $("mediaNext").hidden = !multi;
  $("mediaDots").hidden = !multi;
  if (multi) $("mediaDots").replaceChildren(...list.map((_, i) => mk("span", "p-dot" + (i === idx ? " active" : ""))));
}

function renderSpaceChip(s) {
  const c = mk("button", "space-chip" + (s.id === ST.currentSpace ? " active" : ""));
  const dot = mk("span", "space-dot"); dot.style.background = s.color || "#ffffff";
  c.append(dot);
  if (s.emoji) c.append(mk("span", "space-em", s.emoji));
  c.append(document.createTextNode(s.name));
  c.title = `${s.name} (${s.isolated ? "Isolated cookies" : "Shared cookies"}) · Right-click to edit`;
  c.onclick = () => window.argon.switchSpace(s.id);
  c.oncontextmenu = e => openSpaceContextMenu(e, s);
  return c;
}



function renderPdfViewer() {
  const data = ST?.pdfTab;
  if (!data) {
    $("pdfTitle").textContent = "No PDF loaded — click Open PDF or press Ctrl+O";
    $("pdfFrame").src = "about:blank";
    $("pdfSanAiBody").innerHTML = "<p>Click <b>Open PDF</b> (or press <b>Ctrl+O</b>) to open a PDF document and read or export it in clean <b>SAN AI Font</b> typography.</p>";
    return;
  }
  $("pdfTitle").textContent = data.title || "Document.pdf";
  $("pdfZoomLbl").textContent = `${pdfZoom}%`;
  const isSan = pdfMode === "sanai";
  $("pdfFrame").hidden = isSan;
  $("pdfSanAi").hidden = !isSan;
  $("pdfSanAi").dataset.paper = pdfPaper;

  if (!isSan) {
    if ($("pdfFrame").dataset.loadedSrc !== data.srcUrl) {
      $("pdfFrame").src = data.srcUrl;
      $("pdfFrame").dataset.loadedSrc = data.srcUrl;
    }
    $("pdfFrame").classList.toggle("dark-invert", pdfInverted);
    $("pdfFrame").style.transform = `scale(${pdfZoom / 100}) rotate(${pdfRot}deg)`;
  } else {
    $("pdfSanAiBody").style.fontSize = Math.round(15.5 * (pdfZoom / 100)) + "px";
    $("pdfSanAiBody").replaceChildren(...(data.pages || []).map(p => mk("p", "", p)));
  }
}

function render() {
  if (!ST) return;
  applySettings(ST.settings);

  if (!ST.settings.onboarded && !$("onboardBack").classList.contains("open")) openOnboarding();

  // New Version Available Alert Banner
  const upd = ST.updateInfo;
  const showUpd = !!(upd && upd.available && !upd.dismissed);
  $("updateBanner").hidden = !showUpd;
  if (showUpd) {
    $("updTitle").textContent = upd.downloading ? `Downloading v${upd.latestVersion}... ${upd.progress}%` : `New version v${upd.latestVersion} available`;
    $("updDownloadBtn").textContent = upd.downloading ? `${upd.progress}%` : (upd.ready ? "Restart and install" : "Download update");
  }

  // Folded rail active Space badge
  const activeSp = ST.spaces.find(s => s.id === ST.currentSpace) || ST.spaces[0];
  if (activeSp) {
    $("foldedSpacePill").textContent = activeSp.emoji || activeSp.name[0].toUpperCase();
    $("foldedSpacePill").title = `Space: ${activeSp.name} (Click for next Space)`;
  }

  // Top Bookmarks Bar
  const showBmBar = ST.settings.bookmarksMode === "bar";
  $("bmBar").hidden = !showBmBar;
  if (showBmBar) {
    $("bmBar").replaceChildren(...(ST.bookmarks.length
      ? ST.bookmarks.slice(0, 20).map(b => {
          const c = mk("button", "bm-chip", b.title || b.url); c.title = b.url;
          c.onclick = () => window.argon.createTab(b.url, { active: true }); return c;
        })
      : [mk("span", "bm-chip", "Press Ctrl+D on any page to bookmark")]));
  }

  // Sidebar Bookmarks
  const showSbBm = ST.settings.bookmarksMode === "sidebar";
  $("sbBookmarks").hidden = !showSbBm;
  if (showSbBm) {
    $("sbBmList").replaceChildren(...(ST.bookmarks.length
      ? ST.bookmarks.slice(0, 25).map(b => {
          const row = mk("div", "sb-bm-row");
          row.append(mk("span", "", b.title || b.url), btn("close", "Remove", () => window.argon.removeBookmark(b.url)));
          row.title = b.url;
          row.onclick = () => window.argon.createTab(b.url, { active: true });
          return row;
        })
      : [mk("div", "sb-bm-row", "No bookmarks yet (Ctrl+D)")]));
  }

  // Pins
  const visiblePins = ST.tabs.filter(t => t.pinned && !t.pinFolderId && (t.pinScope === "global" || t.spaceId === ST.currentSpace));
  $("pins").style.display = visiblePins.length ? "grid" : "none";
  $("foldedDivider").hidden = visiblePins.length === 0;
  $("pins").replaceChildren(...visiblePins.map(t => {
    const p = mk("div", "pin-tile" + (t.id === ST.activeTabId ? " active" : ""));
    p.title = `${t.title || t.url} (${t.pinScope === "global" ? "All Spaces" : "This Space"})`;
    p.append(visual(t));
    if (t.unreadCount) p.append(mk("span", "pin-badge", t.unreadCount));
    if (t.pinScope === "global") p.append(mk("span", "pin-scope-dot"));
    p.onclick = () => window.argon.activateTab(t.id);
    p.oncontextmenu = e => openTabContextMenu(e, t);
    return p;
  }));

  // Pin Folders & Live Folders
  const spFolders = ST.pinFolders.filter(f => f.spaceId === ST.currentSpace);
  $("pinFolders").replaceChildren(...spFolders.map(f => {
    const wrap = mk("div", "pin-folder");
    const head = mk("div", "folder-head");
    const right = mk("div", "actions");
    if (f.feedUrl) right.append(btn("rss", "Refresh Live Folder", () => window.argon.refreshLiveFolder(f.id)));
    right.append(btn("close", "Delete folder", () => window.argon.deletePinFolder(f.id)));
    head.append(mk("span", "", (f.collapsed ? "\u25B8 " : "\u25BE ") + f.name), right);
    head.onclick = () => window.argon.togglePinFolder(f.id);
    wrap.append(head);
    if (!f.collapsed) {
      const itemsBox = mk("div", "folder-items");
      if (f.feedUrl) {
        const fl = f.feedItems || [];
        if (!fl.length) itemsBox.append(mk("div", "folder-link", "No feed items yet"));
        fl.forEach(fi => { const ln = mk("div", "folder-link", fi.title); ln.title = fi.url; ln.onclick = () => window.argon.createTab(fi.url, { active: true }); itemsBox.append(ln); });
      } else {
        const fp = ST.tabs.filter(t => t.pinned && t.pinFolderId === f.id);
        if (!fp.length) itemsBox.append(mk("div", "folder-link", "Right-click a tab to move here"));
        fp.forEach(t => { const ln = mk("div", "folder-link", t.title || t.url); ln.onclick = () => window.argon.activateTab(t.id); ln.oncontextmenu = e => openTabContextMenu(e, t); itemsBox.append(ln); });
      }
      wrap.append(itemsBox);
    }
    return wrap;
  }));

  // Tabs & Tab Groups
  const spaceTabs = ST.tabs.filter(t => !t.pinned && t.spaceId === ST.currentSpace);
  const spGroups = ST.tabGroups.filter(g => g.spaceId === ST.currentSpace);
  const frag = document.createDocumentFragment();
  let visualIdx = 0;
  for (const g of spGroups) {
    const gTabs = spaceTabs.filter(t => t.groupId === g.id);
    const gh = mk("div", "group-head");
    const dot = mk("span", "space-dot"); dot.style.background = g.color || "#a1a1aa";
    gh.append(dot, document.createTextNode(`${g.collapsed ? "\u25B8" : "\u25BE"} ${g.name} (${gTabs.length})`));
    gh.onclick = () => window.argon.toggleTabGroup(g.id);
    frag.append(gh);
    if (!g.collapsed) for (const t of gTabs) frag.append(renderTabRow(t, visualIdx++));
  }
  for (const t of spaceTabs.filter(x => !x.groupId || !spGroups.some(g => g.id === x.groupId))) frag.append(renderTabRow(t, visualIdx++));

  const tabsEl = $("tabs"), L = $("liquid");
  tabsEl.replaceChildren(L, frag);
  const act = tabsEl.querySelector(".tab-item.active");
  L.style.display = act ? "" : "none";
  if (act) { L.style.height = act.offsetHeight + "px"; L.style.transform = `translateY(${act.offsetTop}px)`; }

  if (ST.settings.layout === "top") {
    $("topSpaces").replaceChildren(...ST.spaces.map(renderSpaceChip));
    $("topTabs").replaceChildren(...spaceTabs.map(t => {
      const tt = mk("div", "top-tab" + (t.id === ST.activeTabId ? " active" : ""));
      tt.append(visual(t), mk("span", "tt-title", t.title || "New Tab"), btn("close", "Close", () => window.argon.closeTab(t.id)));
      tt.onclick = () => window.argon.activateTab(t.id);
      tt.oncontextmenu = e => openTabContextMenu(e, t);
      return tt;
    }));
  }

  const chips = ST.spaces.map(renderSpaceChip);
  const add = mk("button", "space-chip"); add.replaceChildren(icon("add")); add.title = "New Space";
  add.onclick = () => openSpaceDialog(null);
  chips.push(add);
  $("spaces").replaceChildren(...chips);

  renderPlayer();

  const cur = ST.tabs.find(t => t.id === ST.activeTabId);
  const split = ST.splitTabId ? ST.tabs.find(t => t.id === ST.splitTabId) : null;
  const hasSplit = !!(split && cur && split.id !== cur.id && !ST.isFullscreen);

  const bc = cur?.blockedCount || 0;
  $("shieldCount").hidden = bc === 0;
  $("shieldCount").textContent = bc > 99 ? "99+" : String(bc);

  const cwsMatch = cur?.url && cur.url.match(/chromewebstore\.google\.com\/detail\/[^/]+\/([a-p]{32})/i);
  detectedCwsId = cwsMatch ? cwsMatch[1].toLowerCase() : null;
  $("cwsBanner").hidden = !detectedCwsId;

  const gOpen = !!ST.glance?.open;
  $("glanceBack").hidden = !gOpen;
  if (gOpen) $("glanceTitle").textContent = ST.glance.title || ST.glance.url || "Peek";

  // Enhanced Split View Bar & Panes
  $("splitBar").hidden = !hasSplit;
  $("splitDivider").hidden = !hasSplit;
  if (hasSplit) {
    const allOpts = ST.tabs.filter(t => !t.pinned && t.spaceId === ST.currentSpace);
    const buildSel = (selEl, selectedId) => {
      selEl.replaceChildren(...allOpts.map(t => {
        const opt = document.createElement("option");
        opt.value = String(t.id);
        opt.textContent = (t.title || t.url).slice(0, 36);
        opt.selected = t.id === selectedId;
        return opt;
      }));
    };
    buildSel($("splitLeftSel"), cur.id);
    buildSel($("splitRightSel"), split.id);
  }

  // Determine which internal card (if any) should display in Left or Right pane
  const leftUrl = cur?.url || "";
  const rightUrl = hasSplit ? (split?.url || "") : "";
  const showNewTab = leftUrl === "argon://newtab" || rightUrl === "argon://newtab";
  const showSettings = leftUrl === "argon://settings" || rightUrl === "argon://settings";
  const showPdf = leftUrl === "argon://pdf" || rightUrl === "argon://pdf";

  $("newtabView").hidden = !showNewTab;
  $("settingsView").hidden = !showSettings;
  $("pdfView").hidden = !showPdf;

  // Position internal card on right half if right pane is internal while left pane is a web page
  const ratio = Math.max(0.22, Math.min(0.78, ST.splitRatio || 0.5));
  if (hasSplit) {
    const leftIsWeb = !leftUrl.startsWith("argon://");
    const rightIsWeb = !rightUrl.startsWith("argon://");
    const internalCard = showNewTab ? $("newtabView") : (showSettings ? $("settingsView") : (showPdf ? $("pdfView") : null));
    if (internalCard && leftIsWeb && !rightIsWeb) {
      internalCard.style.marginLeft = `calc(${Math.round(ratio * 100)}% + 4px)`;
    } else if (internalCard && !leftIsWeb && rightIsWeb) {
      internalCard.style.marginRight = `calc(${Math.round((1 - ratio) * 100)}% + 4px)`;
      internalCard.style.marginLeft = "0";
    } else if (internalCard) {
      internalCard.style.marginLeft = "0";
      internalCard.style.marginRight = "0";
    }
  } else {
    [$("newtabView"), $("settingsView"), $("pdfView")].forEach(el => { el.style.marginLeft = "0"; el.style.marginRight = "0"; });
  }

  if (showNewTab) {
    const ntTab = leftUrl === "argon://newtab" ? cur : split;
    $("ntPrivateBadge").hidden = !ntTab?.isPrivate;
    if (document.activeElement !== $("ntInput") && !$("paletteBack").classList.contains("open") && !$("onboardBack").classList.contains("open")) {
      $("ntInput").value = ""; $("ntSuggest").hidden = true;
      setTimeout(() => $("ntInput").focus(), 20);
    }
  }
  if (showPdf) renderPdfViewer();
  if (showSettings) renderSettingsPage();
}

/* Instant zero-lag Tab Switch listener (Ctrl+1..9) */
window.argon.onTabActivated(({ activeTabId, currentSpace }) => {
  if (!ST) return;
  ST.activeTabId = activeTabId;
  ST.currentSpace = currentSpace;
  const tabsEl = $("tabs"), L = $("liquid");
  tabsEl.querySelectorAll(".tab-item").forEach(el => {
    el.classList.toggle("active", Number(el.dataset.id) === activeTabId);
  });
  const act = tabsEl.querySelector(".tab-item.active");
  if (act && L) {
    L.style.display = "";
    L.style.height = act.offsetHeight + "px";
    L.style.transform = `translateY(${act.offsetTop}px)`;
  }
});

/* Folded Space Pill Click -> Next Space */
$("foldedSpacePill").onclick = () => {
  if (!ST || ST.spaces.length <= 1) return;
  const idx = ST.spaces.findIndex(s => s.id === ST.currentSpace);
  window.argon.switchSpace(ST.spaces[(idx + 1) % ST.spaces.length].id);
};

/* Split View Controls & Draggable Divider */
$("splitLeftSel").onchange = e => window.argon.activateTab(Number(e.target.value));
$("splitRightSel").onchange = e => window.argon.setSplitTab(Number(e.target.value));
$("splitSwapBtn").onclick = () => window.argon.swapSplitTabs();
$("splitCloseBtn").onclick = () => window.argon.toggleSplit();

(() => {
  let dragging = false;
  $("splitDivider").onmousedown = () => { dragging = true; document.body.style.cursor = "col-resize"; };
  window.addEventListener("mousemove", e => {
    if (!dragging) return;
    const rect = $("stagePanes").getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(200, rect.width);
    window.argon.setSplitRatio(Math.max(0.22, Math.min(0.78, ratio)));
  });
  window.addEventListener("mouseup", () => { if (dragging) { dragging = false; document.body.style.cursor = ""; } });
})();

/* Update Alert Banner Buttons */
$("updDownloadBtn").onclick = () => window.argon.downloadUpdate();
$("updDismiss").onclick = () => window.argon.dismissUpdate();
$("updNotesBtn").onclick = () => {
  if (!ST?.updateInfo) return;
  $("readerTitle").textContent = ST.updateInfo.title || `Argon v${ST.updateInfo.latestVersion}`;
  renderMarkdownInto($("readerBody"), ST.updateInfo.notes || "New release available on GitHub.");
  $("readerBack").classList.add("open");
};

/* Player Swipe Left (Upper Sound Tab) / Swipe Right (Lower Sound Tab) */
(() => {
  let acc = 0, resetT = 0, cooldown = 0;
  $("media").addEventListener("wheel", e => {
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
    if (Math.abs(dx) < 8) return;
    e.stopPropagation();
    if (Date.now() < cooldown) return;
    acc += dx; clearTimeout(resetT); resetT = setTimeout(() => { acc = 0; }, 220);
    if (Math.abs(acc) > 55) { const dir = acc < 0 ? -1 : 1; acc = 0; cooldown = Date.now() + 240; cycleMediaTab(dir); }
  }, { passive: true });
  let dragX = null;
  $("media").addEventListener("pointerdown", e => { if (!e.target.closest("button")) dragX = e.clientX; });
  $("media").addEventListener("pointerup", e => { if (dragX === null) return; const diff = e.clientX - dragX; dragX = null; if (Math.abs(diff) > 26) cycleMediaTab(diff < 0 ? -1 : 1); });
})();

$("mediaPrev").onclick = e => { e.stopPropagation(); cycleMediaTab(-1); };
$("mediaNext").onclick = e => { e.stopPropagation(); cycleMediaTab(1); };
$("mediaBtn").onclick = e => { e.stopPropagation(); if (selectedMediaTabId) window.argon.toggleMedia(selectedMediaTabId); };
$("mediaInfo").onclick = () => { if (selectedMediaTabId) window.argon.activateTab(selectedMediaTabId); };

/* Sidebar Space Swipe */
(() => {
  let acc = 0, resetT = 0, cooldown = 0;
  $("sidebar").addEventListener("wheel", e => {
    if (e.target.closest("#media")) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.4 && Math.abs(e.deltaX) > 12) {
      if (Date.now() < cooldown) return;
      acc += e.deltaX; clearTimeout(resetT); resetT = setTimeout(() => { acc = 0; }, 220);
      if (Math.abs(acc) > 90 && ST && ST.spaces.length > 1) {
        const dir = acc > 0 ? 1 : -1; acc = 0; cooldown = Date.now() + 340;
        const idx = ST.spaces.findIndex(s => s.id === ST.currentSpace);
        window.argon.switchSpace(ST.spaces[(idx + dir + ST.spaces.length) % ST.spaces.length].id);
      }
    }
  }, { passive: true });
})();

/* Smooth Debounced Hover Auto-Reveal when Folded */
(() => {
  let enterT = 0, leaveT = 0;
  $("sidebar").addEventListener("mouseenter", () => {
    clearTimeout(leaveT);
    if (!ST?.settings?.sidebarAutoHide || ST.settings.layout !== "icons") return;
    if (document.body.dataset.hoverExpanded === "true") return;
    enterT = setTimeout(() => {
      document.body.dataset.hoverExpanded = "true";
      $("sidebar").style.width = (ST.settings.sidebarWidth || 244) + "px";
      window.argon.setHoverExpand(true);
    }, 120);
  });
  $("sidebar").addEventListener("mouseleave", () => {
    clearTimeout(enterT);
    if (!ST?.settings?.sidebarAutoHide || ST.settings.layout !== "icons") return;
    leaveT = setTimeout(() => {
      delete document.body.dataset.hoverExpanded;
      $("sidebar").style.width = "54px";
      window.argon.setHoverExpand(false);
    }, 260);
  });
})();

/* Page Tools Quick Menu */
$("toolsBtn").onclick = e => {
  e.stopPropagation();
  const rect = $("toolsBtn").getBoundingClientRect();
  showCtxMenu(rect.left, rect.top - 310, [
    { label: "Reading Mode & Markdown (Alt+R)", run: () => window.argon.toggleReader() },
    { label: "Hide Anything on Page (Ctrl+Shift+H)", run: () => window.argon.startHideElement() },
    { label: "Undo Last Hidden Element", run: () => window.argon.undoHideElement() },
    { label: "Darken Light Page", run: () => window.argon.toggleDarkenPage() },
    { label: "Capture Screenshot (Ctrl+Shift+C)", run: () => window.argon.capturePage() },
    { label: "Translate Page", run: () => window.argon.translatePage(false) },
    { label: "Picture-in-Picture (Ctrl+Shift+P)", run: () => window.argon.togglePiP() },
    { label: "Bookmarks (Ctrl+D)", run: () => openDrawer("bookmarks") },
    { label: "New Private Tab (Ctrl+Shift+N)", run: () => runBarCommand("private") },
    { label: "New Regular Tab", run: () => window.argon.createTab("argon://newtab", { active: true, isPrivate: false }) },
    { label: "Recently closed tabs", run: () => openDrawer("closed") },
    { label: "Custom CSS for this site", run: () => openDrawer("siteStyle") },
    { label: "Restore last session", run: () => window.argon.restoreSession() },
    { label: "Report a broken site", run: () => openDrawer("siteReport") },
    { label: "Browser profiles", run: () => openDrawer("profiles") },
    { label: "Site zoom settings", run: () => openDrawer("zoom") },
    { label: "Search providers and shortcuts", run: () => openDrawer("searchConfig") },
    { label: "History (Ctrl+H)", run: () => openDrawer("history") },
    { label: "Downloads (Ctrl+J)", run: () => openDrawer("downloads") },
    { label: "Fullscreen (F11)", run: () => window.argon.winControl("fullscreen") },
    { label: "Web Inspector (F12)", run: () => window.argon.openDevTools() }
  ]);
};

/* Ad & Tracker Shield Modal */
function openShieldModal() {
  openModal("shieldBack", () => {
    const cur = ST.tabs.find(t => t.id === ST.activeTabId);
    let host = "";
    try { if (cur?.url && /^https?:/.test(cur.url)) host = new URL(cur.url).hostname; } catch (e) {}
    $("shTabCount").textContent = String(cur?.blockedCount || 0);
    $("shTotalCount").textContent = String(ST.totalBlocked || 0);

    const rows = [
      { title: "Ad, Pop-up & Tracker Blocker", desc: "Blocks ads, pop-unders, redirects, pixels & video ads", checked: !!ST.settings.adBlock, on: v => window.argon.saveSetting("adBlock", v) },
      { title: "Cosmetic Ad Hiding & YouTube Skip", desc: "Hides sponsored blocks, ad overlays & skips YouTube ads cleanly", checked: !!ST.settings.cosmeticAdBlock, on: v => window.argon.saveSetting("cosmeticAdBlock", v) },
      { title: "Auto-Reject Cookie Popups", desc: "Rejects non-essential cookies automatically when available", checked: !!ST.settings.autoRejectCookies, on: v => window.argon.saveSetting("autoRejectCookies", v) },
      { title: "Block 3rd-Party Tracking Cookies", desc: "Strips tracking cookies and cross-site identifiers", checked: !!ST.settings.blockThirdPartyCookies, on: v => window.argon.saveSetting("blockThirdPartyCookies", v) },
      { title: "Strip Tracking Parameters", desc: "Removes utm_*, fbclid, gclid, mc_cid from URLs", checked: !!ST.settings.privacyStrip, on: v => window.argon.saveSetting("privacyStrip", v) }
    ];
    const box = $("shieldControls");
    box.replaceChildren(...rows.map(rw => {
      const r = mk("div", "srow");
      const t = mk("div"); t.append(mk("div", "stitle", rw.title), mk("div", "sdesc", rw.desc));
      const l = mk("label", "switch"), i = mk("input"); i.type = "checkbox"; i.checked = rw.checked;
      i.onchange = () => rw.on(i.checked);
      l.append(i, mk("span", "slider")); r.append(t, l); return r;
    }));
    if (host) {
      const paused = ST.adBlockPausedSites.includes(host);
      const r = mk("div", "srow");
      const t = mk("div"); t.append(mk("div", "stitle", host), mk("div", "sdesc", paused ? "Paused on this site" : "Protected"));
      const b = mk("button", "chip-btn" + (paused ? " active" : ""), paused ? "Resume" : "Pause Site");
      b.onclick = () => { window.argon.toggleSiteAdBlock(host); closeModals(); };
      r.append(t, b); box.append(r);
    }
  });
}

async function openHistoryPicker(e) {
  e.preventDefault();
  const entries = await window.argon.getNavHistory();
  if (!entries.length) return;
  showCtxMenu(e.clientX, e.clientY, entries.slice().reverse().map(en => ({
    label: (en.active ? "\u2022 " : "") + (en.title || en.url).slice(0, 40),
    run: () => window.argon.nav("goto", en.index)
  })));
}
$("back").oncontextmenu = openHistoryPicker;
$("tBack").oncontextmenu = openHistoryPicker;

/* New Tab Live Suggestions */
function paintNtSuggest() {
  const box = $("ntSuggest");
  if (!ntSuggestItems.length) { box.hidden = true; return; }
  box.hidden = false;
  box.replaceChildren(...ntSuggestItems.map((it, i) => {
    const r = mk("button", "nt-srow" + (i === ntSel ? " sel" : ""));
    r.append(mk("span", "", it.label), mk("span", "sub", it.sub || ""));
    r.type = "button";
    r.onmousedown = e => e.preventDefault();
    r.onclick = () => executeNtSuggestion(it);
    return r;
  }));
}
function executeNtSuggestion(it) {
  ++ntRequest; clearTimeout(ntSuggestTimer); ntSuggestItems = []; ntSel = -1;
  $("ntSuggest").hidden = true;
  if (it.kind === "cmd") { runBarCommand(it.id); return; }
  const url = it.url || resolveUrl(it.query || it.label);
  if (url && ST.activeTabId) window.argon.navigateTab(ST.activeTabId, url);
}
$("ntInput").oninput = () => {
  const q = $("ntInput").value.trim(); const request = ++ntRequest; const tabId = ST?.activeTabId; ntSel = -1; clearTimeout(ntSuggestTimer); ntSuggestItems = []; $("ntSuggest").hidden = true;
  if (!q) { ntSuggestItems = []; $("ntSuggest").hidden = true; return; }
  ntSuggestTimer = setTimeout(async () => {
    try {
      const results = await window.argon.suggest(q);
      if (request !== ntRequest || ST?.activeTabId !== tabId || $("ntInput").value.trim() !== q || $("newtabView").hidden) return;
      ntSuggestItems = results; paintNtSuggest();
    } catch (err) { /* keep manual search available */ }
  }, 130);
};
$("ntInput").onkeydown = e => {
  if (e.key === "ArrowDown" && ntSuggestItems.length) { e.preventDefault(); ntSel = (ntSel + 1) % ntSuggestItems.length; paintNtSuggest(); }
  else if (e.key === "ArrowUp" && ntSuggestItems.length) { e.preventDefault(); ntSel = ntSel <= 0 ? ntSuggestItems.length - 1 : ntSel - 1; paintNtSuggest(); }
  else if (e.key === "Escape") { ++ntRequest; clearTimeout(ntSuggestTimer); ntSuggestItems = []; ntSel = -1; $("ntSuggest").hidden = true; }
  else if (e.key === "Enter") {
    e.preventDefault(); ++ntRequest; clearTimeout(ntSuggestTimer);
    if (ntSel >= 0 && ntSuggestItems[ntSel]) executeNtSuggestion(ntSuggestItems[ntSel]);
    else {
      const q = $("ntInput").value.trim();
      if (q.startsWith(">") && ntSuggestItems[0]) { executeNtSuggestion(ntSuggestItems[0]); return; }
      const url = resolveUrl(q);
      if (url && ST.activeTabId) { ntSuggestItems = []; $("ntSuggest").hidden = true; window.argon.navigateTab(ST.activeTabId, url); }
    }
  }
};

/* Resizable Sidebar */
(() => {
  let dragging = false;
  $("resizer").onmousedown = () => { if (ST?.settings?.layout === "sidebar") { dragging = true; document.body.style.cursor = "col-resize"; } };
  window.addEventListener("mousemove", e => {
    if (!dragging) return;
    const isRight = ST?.settings?.sidebarSide === "right";
    const clamped = Math.max(180, Math.min(420, isRight ? (window.innerWidth - e.clientX) : e.clientX));
    $("sidebar").style.width = clamped + "px"; window.argon.setSidebarWidth(clamped);
  });
  window.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false; document.body.style.cursor = "";
    window.argon.saveSetting("sidebarWidth", parseInt($("sidebar").style.width, 10) || 244);
  });
})();

/* PDF Viewer Controls */
$("pdfOpenBtn").onclick = () => window.argon.openPdfDialog();
$("pdfModeSeg").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  $("pdfModeSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
  pdfMode = b.dataset.m; renderPdfViewer();
};
$("sanaiPaperSeg").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  $("sanaiPaperSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
  pdfPaper = b.dataset.p; renderPdfViewer();
};
$("pdfZoomIn").onclick = () => { pdfZoom = Math.min(200, pdfZoom + 15); renderPdfViewer(); };
$("pdfZoomOut").onclick = () => { pdfZoom = Math.max(50, pdfZoom - 15); renderPdfViewer(); };
$("pdfRotate").onclick = () => { pdfRot = (pdfRot + 90) % 360; renderPdfViewer(); };
$("pdfDark").onclick = () => { pdfInverted = !pdfInverted; renderPdfViewer(); };
$("pdfPrintBtn").onclick = () => window.print();
$("pdfExportBtn").onclick = () => {
  if (!ST?.pdfTab) return showToast("Open a PDF first");
  const html = (ST.pdfTab.pages || []).map(p => `<p>${p.replace(/</g, "&lt;")}</p>`).join("");
  window.argon.exportSanAiPdf(html, ST.pdfTab.title);
};

/* Categorized Shortcuts */
const SHORTCUT_CATEGORIES = [
  {
    name: "Navigation",
    items: [
      ["New Tab", ["Ctrl", "N"]],
      ["New Tab (Alt)", ["Ctrl", "T"]],
      ["Address / Command", ["Ctrl", "K"]],
      ["Focus Address", ["Ctrl", "L"]],
      ["Reload / Hard", ["Ctrl", "R"]],
      ["Back / Forward", ["Alt", "← / →"]],
      ["Find on Page", ["Ctrl", "F"]],
      ["Fullscreen", ["F11"]]
    ]
  },
  {
    name: "Tabs & Spaces",
    items: [
      ["Close Tab", ["Ctrl", "W"]],
      ["Reopen Closed", ["Ctrl", "Shift", "T"]],
      ["Private Tab", ["Ctrl", "Shift", "N"]],
      ["Next / Prev Tab", ["Ctrl", "Tab"]],
      ["Jump to Tab 1–9", ["Ctrl", "1..9"]],
      ["Jump to Space 1–9", ["Alt", "1..9"]],
      ["Switch Spaces", ["Swipe Sidebar"]],
      ["Switch Sound Tab", ["Swipe Player"]]
    ]
  },
  {
    name: "Page Tools & PDF",
    items: [
      ["Open PDF Viewer", ["Ctrl", "O"]],
      ["Peek (Glance)", ["Shift", "Click"]],
      ["Split View", ["Alt", "S"]],
      ["Reading Mode", ["Alt", "R"]],
      ["Hide Anything", ["Ctrl", "Shift", "H"]],
      ["Capture Page", ["Ctrl", "Shift", "C"]],
      ["Picture-in-Picture", ["Ctrl", "Shift", "P"]],
      ["Per-Site Zoom", ["Ctrl", "+ / - / 0"]]
    ]
  },
  {
    name: "Layout & Developer",
    items: [
      ["Fold Sidebar", ["Ctrl", "B"]],
      ["Side / Top Tabs", ["Ctrl", "Shift", "S"]],
      ["Bookmark Page", ["Ctrl", "D"]],
      ["History / Downloads", ["Ctrl", "H / J"]],
      ["Print Page", ["Ctrl", "P"]],
      ["View Source", ["Ctrl", "U"]],
      ["Web Inspector", ["F12"]],
      ["Argon Settings", ["Ctrl", ","]]
    ]
  }
];

/* Full Settings Page */
const SETTINGS_SECTIONS = {
  "Appearance": [
    ["glass", "Sidebar appearance mode", "Liquid Glass (Apple-style glassmorphism), Clean Translucent, or Solid Color", "seg", [["liquid", "Liquid Glass"], ["translucent", "Clean Translucent"], ["solid", "Solid Color"]]],
    ["theme", "Theme", "Follow Windows system theme, or force Dark or Light", "seg", [["dark", "Dark"], ["light", "Light"], ["system", "System"]]],
    ["solidColor", "Solid Color tint (optional)", "Use clean Dark/Light solid by default, or pick a custom pastel shade", "pastelPicker", "solidColor"],
    ["accentShade", "Monochrome shade", "Distinct Pure, Graphite, Silver, or Warm monochrome palettes", "seg", [["pure", "Pure"], ["graphite", "Graphite"], ["silver", "Silver"], ["warm", "Warm"]]],
    ["newTabWall", "New tab wall", "Minimal, Gradient, Dot Grid, Pastel Solid Color, or Image / GIF", "seg", [["minimal", "Minimal"], ["gradient", "Gradient"], ["dots", "Dot Grid"], ["solid", "Pastel"], ["image", "Image"]]],
    ["newTabWallColor", "New tab pastel wall color", "Pick a pastel color or custom hue for the New Tab wall", "pastelPicker", "newTabWallColor"],
    ["wallPick", "Custom wall image or GIF", "Pick a PNG, JPG, WebP, or animated GIF wallpaper", "btn", "Choose Image / GIF", () => pickAndAnalyzeWallImage()],
    ["autoThemeFromWall", "Auto-pick theme from wall image", "Matches theme and readable search bar color from your wallpaper", "toggle"],
    ["searchBarColor", "New Tab search bar color", "Pick any color with the color wheel for the New Tab search bar", "colorWheel"],
    ["cornerRadius", "Corner radius", "Adjust page card and frame roundness", "seg", [[0, "0px"], [8, "8px"], [12, "12px"], [18, "18px"]]],
    ["cardPadding", "Page card padding", "Space around the floating page frame", "seg", [[0, "Edge"], [6, "Tight"], [8, "Default"], [14, "Wide"]]],
    ["fontFamily", "Interface font", "Typography used across Argon chrome (layout padding stays fixed)", "seg", [["system", "System"], ["sans", "Sans"], ["serif", "Serif"], ["mono", "Mono"]]],
    ["uiDensity", "UI density", "Compact, Default, or Comfortable spacing", "seg", [["compact", "Compact"], ["default", "Default"], ["comfortable", "Comfy"]]],
    ["customScrollbar", "Custom minimal scrollbar", "Sleek 6px monochrome scrollbars in Argon and on every webpage", "toggle"],
    ["pressGive", "Tactile spring press", "Crisp spring press feedback on tabs, pins, and buttons", "toggle"],
    ["reduceMotion", "Reduce animations", "Disables all UI transitions and liquid tab glide", "toggle"]
  ],
  "Layout": [
    ["layout", "Tab layout", "Vertical sidebar, Folded 54px icon rail (Ctrl+B), or Top tabs (Ctrl+Shift+S)", "seg", [["sidebar", "Sidebar"], ["icons", "Folded"], ["top", "Top Tabs"]]],
    ["presetGroup", "Quick layout presets", "Switch between Liquid Glass, Clean Translucent, Solid Color, or Top Tabs", "presets"],
    ["sidebarSide", "Sidebar position", "Dock the vertical sidebar on the left or right", "seg", [["left", "Left"], ["right", "Right"]]],
    ["sidebarAutoHide", "Hover auto-reveal when folded", "Smoothly expands folded rail on hover (debounced, zero jitter)", "toggle"],
    ["roundedCard", "Rounded page card", "Float web content inside a rounded card", "toggle"],
    ["tabDisplay", "Tabs and pins display", "Show site icon + title, icons only, or single-letter monograms", "seg", [["both", "Icon + title"], ["favicon", "Icons"], ["letter", "Letters"]]],
    ["bookmarksMode", "Bookmarks display", "Show bookmarks in Top Bar, directly in the Sidebar, or Hidden", "seg", [["off", "Hidden"], ["bar", "Top Bar"], ["sidebar", "Sidebar"]]],
    ["readProgress", "Reading progress fill", "Active tab subtly fills as you scroll down a page", "toggle"],
    ["tabNumbers", "Show tab numbers", "Numeric badges (1–9) for instant Ctrl+1..9 switching", "toggle"],
    ["mediaBar", "Player", "Show minimal swipeable Player card for audio/video tabs", "toggle"]
  ],
  "Performance & RAM": [
    ["ramLive", "Current browser RAM usage", "Total working set across Argon and open Chromium tabs", "ramStat"],
    ["lowRamMode", "Aggressive Low-RAM Mode", "Max 4 renderer processes, 192 MB V8 heap cap, and faster tab sleeping", "toggle"],
    ["killPageAnimations", "Kill webpage animations", "Disables CSS animations & transitions on webpages to save RAM/CPU", "toggle"],
    ["lazyLoadMedia", "Lazy-load webpage images & iframes", "Defers offscreen images and embeds on every page until scrolled", "toggle"],
    ["sleepMinutes", "Sleep idle tabs", "Unload unused background tabs to free memory", "seg", [[2, "2 min"], [5, "5 min"], [15, "15 min"], [30, "30 min"], [0, "Never"]]],
    ["dimSleep", "Dim sleeping tabs", "Visually soften unloaded tabs in the tab list", "toggle"],
    ["autoArchiveHours", "Auto-close idle tabs", "Automatically close untouched background tabs", "seg", [[0, "Never"], [12, "12h"], [24, "24h"], [168, "7d"]]],
    ["freeRamBtn", "Free RAM now", "Immediately sleep all inactive background tabs and clear HTTP cache", "btn", "Free RAM Now", () => window.argon.freeRamNow()]
  ],
  "Tabs & Spaces": [
    ["glanceTrigger", "Peek at a link (Glance)", "Open a link in a floating in-window panel over the page", "seg", [["shift", "Shift+Click"], ["alt", "Alt+Click"], ["off", "Off"]]],
    ["splitBtnSet", "Split View with any tab", "Pair any two tabs side-by-side with swap & draggable divider (Alt+S)", "btn", "Toggle Split View", () => window.argon.toggleSplit()],
    ["newSpaceBtn", "Create a new Space", "Add a custom Space with any color, emoji, and optional cookie isolation", "btn", "New Space", () => openSpaceDialog(null)],
    ["addPinFolderBtn", "Pin folders & Live folders", "Group pins into collapsible folders or subscribe to an RSS/Atom feed", "btn", "New Folder", () => openFolderDialog("pinFolder")],
    ["addTabGroupBtn", "Tab groups", "Create a named, collapsible tab group in the current Space", "btn", "New Group", () => openFolderDialog("tabGroup")]
  ],
  "Browsing & Page Tools": [
    ["searchEngine", "Default search engine", "Used by the New Tab bar and Ctrl+K / Ctrl+L Command Bar", "seg", [["duckduckgo", "DuckDuckGo"], ["google", "Google"], ["brave", "Brave"], ["bing", "Bing"], ["kagi", "Kagi"]]],
    ["customProviders", "Manage search providers and shortcuts", "Add, edit or remove search URL templates and choose a default", "btn", "Manage", () => openDrawer("searchConfig")],
    ["searchSuggestions", "Live search suggestions", "Show autocomplete suggestions while typing", "toggle"],
    ["darkenLightPages", "Darken pages that stay light", "Force dark appearance on light-only sites", "toggle"],
    ["translateLang", "Translate target language", "Language used when translating pages", "seg", [["en", "English"], ["hi", "Hindi"], ["es", "Spanish"], ["fr", "French"], ["de", "German"]]],
    ["toolPdf", "Built-in PDF Viewer & SAN AI Font", "Open any PDF, view/zoom/rotate/invert, or convert to SAN AI Font PDF (Ctrl+O)", "btn", "Open PDF", () => window.argon.openPdfDialog()],
    ["toolReader", "Reading Mode & Site Markdown", "Strip clutter or render formatted Markdown from your active web page (Alt+R)", "btn", "Open Reader", () => window.argon.toggleReader()],
    ["toolHide", "Hide anything on page", "Jump to your web page and click any element to hide permanently (Ctrl+Shift+H)", "btn", "Pick Element", () => window.argon.startHideElement()],
    ["toolUndoHide", "Undo hidden element", "Restore the last hidden element on your active web page", "btn", "Undo Hide", () => window.argon.undoHideElement()],
    ["toolCapture", "Capture page screenshot", "Save a PNG snapshot to Pictures/Argon Captures (Ctrl+Shift+C)", "btn", "Capture", () => window.argon.capturePage()],
    ["toolDevTools", "Web Inspector (DevTools)", "Inspect DOM, network, and console (F12)", "btn", "Inspect", () => window.argon.openDevTools()]
  ],
  "Privacy & Ad Blocker": [
    ["adBlock", "Ad, Pop-up & Tracker Blocker", "Blocks website ads, pop-unders, redirect ads, tracking pixels & video ads", "toggle"],
    ["blockThirdPartyPings", "Block cross-origin tracking pings", "Block background beacons sent to another origin. Pausing Shield for a site allows its pings.", "toggle"],
    ["cosmeticAdBlock", "Cosmetic ad hiding & YouTube ad skip", "Removes ad overlays, sponsored blocks, and skips YouTube ads smoothly", "toggle"],
    ["autoRejectCookies", "Auto-reject non-essential cookie popups", "Automatically declines tracking cookies on consent banners without accepting all", "toggle"],
    ["blockThirdPartyCookies", "Block third-party tracking cookies", "Prevents cross-site tracking cookies while keeping site logins working", "toggle"],
    ["customBlock", "Custom blocked domains", "Add any domain (e.g. ads.example.com) to block permanently", "customBlockInput"],
    ["installUboLite", "Optional: Install official uBlock Origin Lite", "Download & install uBlock Origin Lite (MV3) from Chrome Web Store", "btn", "Install uBO Lite", () => window.argon.installUBlock("lite")],
    ["privacyStrip", "Strip click tracking parameters", "Remove utm_*, fbclid, gclid, mc_cid, igshid from links", "toggle"],
    ["httpsFirst", "Try HTTPS first", "Automatically upgrade http:// addresses to https://", "toggle"],
    ["blockNotifications", "Block notification prompts", "Automatically deny website notification popups", "toggle"],
    ["clearData", "Clear browsing data", "Wipe cookies, HTTP cache, site storage, and local history across all Spaces", "btn", "Clear All Data", () => window.argon.clearBrowsingData()],
    ["codingAgents", "Let coding agents use Argon", "Enables Chromium Remote Debugging (port 9223) on next restart", "toggle"]
  ],
  "Extensions": [
    ["openCws", "Browse Chrome Web Store", "Open Chrome Web Store in Argon — an 'Add' button appears on any extension page", "btn", "Open Store", () => window.argon.openChromeWebStore()],
    ["cwsInstallInput", "Install by Chrome Web Store URL or ID", "Paste any Chrome Web Store link (or 32-char ID) to install directly", "cwsInstaller"],
    ["loadExt", "Load unpacked extension", "Load a local Chrome extension folder from your PC", "btn", "Load Unpacked", () => window.argon.loadExtension()]
  ],
  "Import & Sync": [
    ["impChrome", "Import from Chrome (All Profiles)", "Reads Default & Profile 1..N bookmarks from Google Chrome (read-only)", "btn", "Import", () => window.argon.importBrowser("chrome")],
    ["impEdge", "Import from Edge (All Profiles)", "Reads bookmarks from Microsoft Edge (read-only)", "btn", "Import", () => window.argon.importBrowser("edge")],
    ["impBrave", "Import from Brave (All Profiles)", "Reads bookmarks from Brave Browser (read-only)", "btn", "Import", () => window.argon.importBrowser("brave")],
    ["impArc", "Import from Arc", "Reads bookmarks from Arc for Windows (read-only)", "btn", "Import", () => window.argon.importBrowser("arc")],
    ["impVivaldi", "Import from Vivaldi", "Reads bookmarks from Vivaldi (read-only)", "btn", "Import", () => window.argon.importBrowser("vivaldi")],
    ["impOpera", "Import from Opera", "Reads bookmarks from Opera (read-only)", "btn", "Import", () => window.argon.importBrowser("opera")],
    ["impHtml", "Import HTML Bookmarks (Firefox / Zen / Any)", "Import a standard bookmarks.html export from any browser", "btn", "Import HTML", () => window.argon.importHtmlBookmarks()],
    ["expHtml", "Export Argon Bookmarks to HTML", "Save all your Argon bookmarks to a portable bookmarks.html file", "btn", "Export HTML", () => window.argon.exportHtmlBookmarks()],
    ["syncPick", "Live Folder Sync (Dropbox / OneDrive / iCloud)", "Watches argon-sync.json in real time to merge Spaces, Bookmarks, Folders & Settings", "btn", "Choose Folder", () => window.argon.pickSyncFolder()],
    ["syncNow", "Sync now", "Immediately merge and write argon-sync.json", "btn", "Sync Now", () => window.argon.syncNow()]
  ],
  "Shortcuts": [],
  "About": [
    ["updCheck", "Check for Updates", "Development build — check your fork for updates", "btn", "Check Updates", () => window.argon.checkForUpdates(false)],
    ["ghRepo", "GitHub Repository", "https://github.com/Jaimintrv21/ARGON_browser — Source code, releases & roadmap", "btn", "Open GitHub", () => window.argon.createTab("https://github.com/Jaimintrv21/ARGON_browser", { active: true })],
    ["ghRel", "Install a browser update", "Download the available update. Once ready, select this button again to restart and install.", "btn", "Download / install update", () => window.argon.downloadUpdate()],
    ["reOnboard", "First-run onboarding", "Run the Argon welcome and setup wizard again", "btn", "Run Onboarding", () => openOnboarding()],
    ["", "Argon Browser v0.6.2", "Standalone Chromium browser. Completely isolated from your other browsers — zero registry edits, zero telemetry. MIT License.", "info"]
  ]
};

function renderSettingsPage() {
  const S = ST.settings;
  const q = ($("sfilter").value || "").trim().toLowerCase();
  $("snavBtns").replaceChildren(...Object.keys(SETTINGS_SECTIONS).map(name => {
    const b = mk("button", (!q && name === activeSettingsSection) ? "active" : "", name);
    b.onclick = () => { activeSettingsSection = name; $("sfilter").value = ""; renderSettingsPage(); };
    return b;
  }));

  const frag = document.createDocumentFragment();
  for (const [secName, rows] of Object.entries(SETTINGS_SECTIONS)) {
    if (secName === "Shortcuts") {
      if (!q && activeSettingsSection !== "Shortcuts") continue;
      const sec = mk("section", "ssec");
      sec.append(mk("h3", "shead", "Keyboard Shortcuts & Gestures"));
      const grid = mk("div", "sc-grid");
      let anyMatch = false;
      for (const cat of SHORTCUT_CATEGORIES) {
        const list = cat.items.filter(([lbl, ks]) => !q || (lbl + " " + ks.join(" ") + " " + cat.name).toLowerCase().includes(q));
        if (!list.length) continue;
        anyMatch = true;
        const card = mk("div", "sc-card");
        card.append(mk("div", "sc-cat", cat.name));
        for (const [lbl, ks] of list) {
          const item = mk("div", "sc-item");
          const kbox = mk("div", "sc-keys");
          ks.forEach(k => kbox.append(mk("span", "keycap", k)));
          item.append(mk("span", "", lbl), kbox);
          card.append(item);
        }
        grid.append(card);
      }
      if (anyMatch) { sec.append(grid); frag.append(sec); }
      continue;
    }

    const matching = rows.filter(([, title, desc]) => !q || (title + " " + desc + " " + secName).toLowerCase().includes(q));
    if (!matching.length) continue;
    if (!q && secName !== activeSettingsSection) continue;

    const sec = mk("section", "ssec");
    sec.append(mk("h3", "shead", secName));
    const g = mk("div", "sgroup");
    for (const [key, title, desc, type, opts, fn] of matching) {
      const r = mk("div", "srow");
      const t = mk("div");
      let finalDesc = desc;
      if (key === "syncPick" && S.syncFolder) {
        const ts = S.lastSyncAt ? ` · Last synced ${new Date(S.lastSyncAt).toLocaleTimeString()}` : "";
        finalDesc = `Live Folder: ${S.syncFolder}${ts}`;
      }
      if (key === "updCheck") finalDesc = "Installed: " + ST.appVersion + ". Check published GitHub Releases.";
      if (key === "updCheck" && ST.updateInfo?.available) {
        finalDesc = `New version v${ST.updateInfo.latestVersion} is ready to download!`;
      }
      t.append(mk("div", "stitle", title), mk("div", "sdesc", finalDesc));
      r.append(t);

      if (type === "toggle") {
        const l = mk("label", "switch"), i = mk("input"); i.type = "checkbox"; i.checked = !!S[key];
        i.onchange = () => window.argon.saveSetting(key, i.checked);
        l.append(i, mk("span", "slider")); r.append(l);
      } else if (type === "seg") {
        const seg = mk("div", "seg");
        for (const [v, label] of opts) {
          const o = mk("button", String(S[key]) === String(v) ? "active" : "", label);
          o.onclick = () => window.argon.saveSetting(key, v);
          seg.append(o);
        }
        r.append(seg);
      } else if (type === "pastelPicker") {
        const targetKey = opts; // "solidColor" or "newTabWallColor"
        const wrap = mk("div", "pastel-grid");
        if (targetKey === "solidColor") {
          const defBtn = mk("button", "chip-btn" + (!S.solidColor ? " active" : ""), "Theme Default");
          defBtn.onclick = () => window.argon.saveSettingsBatch({ glass: "solid", solidColor: "" });
          wrap.append(defBtn);
        }
        PASTEL_COLORS.forEach(p => {
          const dot = mk("button", "pastel-dot" + ((S[targetKey] || "").toLowerCase() === p.hex ? " active" : ""));
          dot.style.background = p.hex;
          dot.title = p.name;
          dot.onclick = () => {
            if (targetKey === "solidColor") {
              const autoTheme = hexLuminance(p.hex) > 0.52 ? "light" : "dark";
              window.argon.saveSettingsBatch({ glass: "solid", solidColor: p.hex, theme: autoTheme });
            } else {
              window.argon.saveSettingsBatch({ newTabWall: "solid", newTabWallColor: p.hex });
            }
          };
          wrap.append(dot);
        });
        const wheel = mk("input", "color-wheel"); wheel.type = "color"; wheel.value = S[targetKey] || "#e8dff5";
        wheel.oninput = () => {
          if (targetKey === "solidColor") {
            const autoTheme = hexLuminance(wheel.value) > 0.52 ? "light" : "dark";
            window.argon.saveSettingsBatch({ glass: "solid", solidColor: wheel.value, theme: autoTheme });
          } else {
            window.argon.saveSettingsBatch({ newTabWall: "solid", newTabWallColor: wheel.value });
          }
        };
        wrap.append(wheel);
        r.append(wrap);
      } else if (type === "presets") {
        const wrap = mk("div", ""); wrap.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
        [["arc", "Liquid Glass"], ["clean", "Clean Translucent"], ["solid", "Solid Color"], ["top", "Top Tabs"]].forEach(([v, l]) => {
          const b = mk("button", "chip-btn", l); b.onclick = () => { window.argon.applyPreset(v); showToast(`Applied ${l}`); };
          wrap.append(b);
        });
        r.append(wrap);
      } else if (type === "colorWheel") {
        const wrap = mk("div", ""); wrap.style.cssText = "display:flex;align-items:center;gap:8px;";
        const wheel = mk("input", "color-wheel"); wheel.type = "color";
        wheel.value = S.searchBarColor || (S.theme === "light" ? "#e4e4e7" : "#242428");
        wheel.oninput = () => window.argon.saveSetting("searchBarColor", wheel.value);
        const reset = mk("button", "chip-btn", "Auto"); reset.onclick = () => window.argon.saveSetting("searchBarColor", "");
        wrap.append(wheel, reset); r.append(wrap);
      } else if (type === "customBlockInput") {
        const wrap = mk("div", ""); wrap.style.cssText = "display:flex;gap:6px;min-width:260px;";
        const inp = mk("input", "field"); inp.placeholder = "e.g. ads.example.com";
        const b = mk("button", "chip-btn active", "Block");
        b.onclick = () => { if (inp.value.trim()) { window.argon.addCustomBlockDomain(inp.value.trim()); inp.value = ""; } };
        wrap.append(inp, b); r.append(wrap);
      } else if (type === "btn") {
        const b = mk("button", "chip-btn active", opts); b.onclick = fn; r.append(b);
      } else if (type === "ramStat") {
        r.append(mk("span", "kbd", currentRamMB ? `${currentRamMB} MB` : "Measuring..."));
      } else if (type === "cwsInstaller") {
        const wrap = mk("div", ""); wrap.style.cssText = "display:flex;gap:6px;min-width:280px;";
        const inp = mk("input", "field"); inp.placeholder = "Paste Chrome Web Store URL or ID...";
        const b = mk("button", "chip-btn active", "Install");
        b.onclick = async () => { if (!inp.value.trim()) return; b.textContent = "Installing..."; await window.argon.installStoreExtension(inp.value.trim()); inp.value = ""; b.textContent = "Install"; };
        wrap.append(inp, b); r.append(wrap);
      }
      g.append(r);
    }

    if (secName === "Privacy & Ad Blocker" && ST.customBlockedDomains.length) {
      for (const dom of ST.customBlockedDomains) {
        const r = mk("div", "srow");
        const t = mk("div"); t.append(mk("div", "stitle", dom), mk("div", "sdesc", "Custom blocked domain"));
        const b = mk("button", "chip-btn", "Unblock"); b.onclick = () => window.argon.removeCustomBlockDomain(dom);
        r.append(t, b); g.append(r);
      }
    }

    if (secName === "Extensions" && ST.loadedExtensions.length) {
      for (const ext of ST.loadedExtensions) {
        const r = mk("div", "srow");
        const t = mk("div"); t.append(mk("div", "stitle", `${ext.name} (v${ext.version})`), mk("div", "sdesc", ext.path));
        const b = mk("button", "chip-btn", "Remove"); b.onclick = () => window.argon.removeExtension(ext.id);
        r.append(t, b); g.append(r);
      }
    }

    sec.append(g);
    frag.append(sec);
  }
  const prevScroll = $("smain").scrollTop;
  $("smain").replaceChildren(frag);
  $("smain").scrollTop = prevScroll;
}
$("sfilter").oninput = () => renderSettingsPage();

/* Five-step onboarding wizard */
let obBusy = false;
function openOnboarding() {
  if (!ST || $("onboardBack").classList.contains("open")) return;
  obStep = 0;
  openModal("onboardBack", renderOnboarding);
}
async function saveOnboardingSetting(key, value) {
  if (obBusy) return;
  obBusy = true;
  try {
    await window.argon.saveSetting(key, value);
    ST.settings[key] = value;
    if (key === "onboarded") closeModals();
    else if ($("onboardBack").classList.contains("open")) renderOnboarding();
  } catch (err) {
    showToast("Could not save setup preference. Please try again.");
  } finally {
    obBusy = false;
  }
}
function renderOnboarding() {
  const S = ST.settings;
  const box = $("obContent");
  $("obPrev").hidden = obStep === 0;
  $("obDots").textContent = `${obStep + 1} / 5`;
  $("obProgFill").style.width = `${(obStep + 1) * 20}%`;
  $("obNext").textContent = obStep === 4 ? "Start Browsing" : "Continue";

  if (obStep === 0) {
    box.innerHTML = `<h2>Welcome to Argon</h2><p>Choose your sidebar appearance mode and color theme. You can switch anytime in Settings.</p><div class="ob-grid cols3" id="obGlass"></div><div class="ob-grid cols3" id="obTheme"></div>`;
    [
      ["liquid", "Liquid Glass", "Apple-inspired glass with specular rims"],
      ["translucent", "Clean Translucent", "Minimal clear glass over wallpaper"],
      ["solid", "Solid Color", "Clean opaque dark or light surface"]
    ].forEach(([v, title, desc]) => {
      const b = mk("button", "ob-opt" + (S.glass === v ? " active" : ""));
      b.append(mk("strong", "", title), mk("span", "", desc));
      b.onclick = () => saveOnboardingSetting("glass", v);
      $("obGlass").append(b);
    });
    [
      ["dark", "Dark", "Deep neutral dark"],
      ["light", "Light", "Clean bright surface"],
      ["system", "System", "Match Windows"]
    ].forEach(([v, title, desc]) => {
      const b = mk("button", "ob-opt" + (S.theme === v ? " active" : ""));
      b.append(mk("strong", "", title), mk("span", "", desc));
      b.onclick = () => saveOnboardingSetting("theme", v);
      $("obTheme").append(b);
    });
  } else if (obStep === 1) {
    box.innerHTML = `<h2>Choose your workspace layout</h2><p>Pick a sidebar or top-tab layout—every mode keeps the same clean structure.</p><div class="ob-grid" id="obPre"></div>`;
    [
      ["arc", "Liquid Glass Sidebar", "Glassmorphism sidebar + rounded page card"],
      ["clean", "Clean Translucent", "Minimal translucent sidebar + page card"],
      ["solid", "Solid Color Sidebar", "Opaque dark or light sidebar + page card"],
      ["top", "Top Tabs", "Classic horizontal tab strip across the top"]
    ].forEach(([v, title, desc]) => {
      const b = mk("button", "ob-opt");
      b.append(mk("strong", "", title), mk("span", "", desc));
      b.onclick = async () => { await window.argon.applyPreset(v); showToast(`Applied ${title}`); };
      $("obPre").append(b);
    });
  } else if (obStep === 2) {
    box.innerHTML = `<h2>Default Ad Blocker &amp; Search</h2><p>Multi-layer Ad &amp; Tracker Blocking, webpage animation killer, and lazy-loading are active by default. Pick your search engine.</p><div class="ob-grid cols3" id="obEng"></div>`;
    [
      ["duckduckgo", "DuckDuckGo", "Private search"],
      ["google", "Google", "Fast web search"],
      ["brave", "Brave", "Independent index"]
    ].forEach(([v, title, desc]) => {
      const b = mk("button", "ob-opt" + (S.searchEngine === v ? " active" : ""));
      b.append(mk("strong", "", title), mk("span", "", desc));
      b.onclick = () => saveOnboardingSetting("searchEngine", v);
      $("obEng").append(b);
    });
  } else if (obStep === 3) {
    box.innerHTML = `<h2>Shortcuts &amp; Split View</h2><p>Everyday Chrome shortcuts work out of the box alongside Split View and the built-in PDF Viewer.</p><div class="ob-keys" id="obKeys"></div>`;
    [["New Tab", "Ctrl+N / T"], ["Command Bar", "Ctrl+K / L"], ["PDF Viewer", "Ctrl + O"], ["Fullscreen", "F11"], ["Split View", "Alt + S"], ["Peek (Glance)", "Shift + Click"], ["Fold Sidebar", "Ctrl + B"], ["Settings", "Ctrl + ,"]].forEach(([lbl, k]) => {
      const r = mk("div", "ob-krow"); r.append(mk("span", "", lbl), mk("span", "kbd", k)); $("obKeys").append(r);
    });
  } else {
    box.innerHTML = `<h2>Bring things over</h2><p>Import bookmarks from your existing browsers (read-only, never modifies other browsers).</p><div class="ob-grid cols3" id="obImp"></div>`;
    [["chrome", "Chrome", "All profiles"], ["edge", "Edge", "All profiles"], ["brave", "Brave", "All profiles"], ["arc", "Arc", "Bookmarks"], ["vivaldi", "Vivaldi", "Bookmarks"], ["opera", "Opera", "Bookmarks"]].forEach(([v, title, desc]) => {
      const b = mk("button", "ob-opt");
      b.append(mk("strong", "", title), mk("span", "", desc));
      b.onclick = () => window.argon.importBrowser(v);
      $("obImp").append(b);
    });
  }
}
$("obNext").onclick = async () => { if (obBusy) return; if (obStep < 4) { obStep++; renderOnboarding(); } else { await saveOnboardingSetting("onboarded", true); } };
$("obPrev").onclick = () => { if (!obBusy && obStep > 0) { obStep--; renderOnboarding(); } };
$("obSkip").onclick = () => saveOnboardingSetting("onboarded", true);

/* Drawer Panel */
function renderDownloads() {
  const body = $("panelBody");
  body.replaceChildren(...(ST.downloads.length ? ST.downloads.map(d => {
    const row=mk("div","prow"); const info=mk("div","");
    const pct=d.total>0?Math.round(100*d.received/d.total)+"%":"";
    const eta=d.speed>0&&d.total>d.received?Math.ceil((d.total-d.received)/d.speed)+"s remaining":"";
    info.append(mk("strong","",d.filename),mk("div","",d.state+" "+pct+" "+Math.round(d.received/1024)+" KB / "+Math.round(d.total/1024)+" KB "+Math.round((d.speed||0)/1024)+" KB/s "+eta));
    row.append(info);
    const actions=d.state==="completed"?["open","reveal"]:d.state==="paused"?["resume","cancel"]:d.state==="progressing"?["pause","cancel"]:["retry","resume","cancel"];
    for(const action of actions){const b=mk("button","chip-btn",action);b.onclick=()=>window.argon.downloadAction(d.id,action);row.append(b);}
    return row;
  }) : [mk("p","","No downloads yet")]));
}
function openDrawer(kind) {
  openModal("panelBack", () => {
    const body = $("panelBody"), act = $("panelAction"); act.hidden = true;
    if (kind === "bookmarks") {
      $("panelTitle").textContent = "Bookmarks"; act.hidden = false; act.textContent = "+ Bookmark Current";
      act.onclick = () => { window.argon.toggleBookmark(); openDrawer("bookmarks"); };
      body.replaceChildren(...(ST.bookmarks.length ? ST.bookmarks.map(b => {
        const r = mk("div", "prow"); r.append(mk("span", "", b.title || b.url), btn("close", "Remove", () => window.argon.removeBookmark(b.url)));
        r.onclick = () => { closeModals(); window.argon.createTab(b.url, { active: true }); }; return r;
      }) : [mk("div", "prow", "No bookmarks yet. Press Ctrl+D on any page.")]));
    } else if (kind === "history") {
      $("panelTitle").textContent = "History (Local Only)";
      const search = mk("input", "field"); search.placeholder = "Search titles or URLs";
      search.setAttribute("aria-label", "Search history");
      const controls = mk("div", "prow");
      const list = mk("div", "");
      for (const [label, since] of [["Last hour", Date.now()-3600000], ["Last day", Date.now()-86400000], ["All",0]]) {
        const b = mk("button","chip-btn","Clear "+label); b.onclick = async () => { if (confirm("Clear "+label+" of history?")) { await window.argon.clearHistory(since); ST = await window.argon.getState(); paint(); } }; controls.append(b);
      }
      function paint() {
        list.replaceChildren(); let date = "";
        for (const h of ST.history.filter(h => ((h.title||"")+" "+h.url).toLowerCase().includes(search.value.toLowerCase()))) {
          const day = new Date(h.visitedAt).toLocaleDateString();
          if (date !== day) { date = day; list.append(mk("h4","",day)); }
          const row = mk("div","prow"), open = mk("button","chip-btn",h.title||h.url);
          open.title=h.url; open.onclick=()=>{closeModals();window.argon.createTab(h.url,{active:true});};
          row.append(open,mk("span","",new Date(h.visitedAt).toLocaleTimeString()),btn("close","Remove history entry",async()=>{await window.argon.removeHistory(h.url); ST=await window.argon.getState();paint();})); list.append(row);
        }
        if (!list.children.length) list.append(mk("p","","No matching history"));
      }
      search.oninput=paint; body.replaceChildren(search,controls,list); paint();
    } else if (kind === "downloads") {
      $("panelTitle").textContent = "Downloads"; act.hidden=false; act.textContent="Clear finished";
      act.onclick=async()=>{await window.argon.clearDownloads();};
      renderDownloads();
    } else if (kind === "closed") {
      $("panelTitle").textContent="Recently closed"; act.hidden=false; act.textContent="Clear";
      act.onclick=async()=>{await window.argon.clearClosed();closeModals();};
      body.replaceChildren(...(ST.closedStack||[]).map((t,i)=>{const b=mk("button","chip-btn",t.title||t.url);b.title=t.url;b.onclick=()=>{closeModals();window.argon.reopenClosed(i);};return b;}));
    } else if (kind === "siteReport") {
      $("panelTitle").textContent = "Report a broken site";
      const tab = ST.tabs.find(t => t.id === ST.activeTabId);
      let host;
      try { host = new URL(tab?.url).hostname; } catch {}
      const shield = !ST.settings.adBlock ? "Off" : ST.adBlockPausedSites.includes(host) ? "Paused for site" : "On";
      const preview = mk("textarea", "site-css-editor");
      preview.setAttribute("aria-label", "Editable report preview");
      preview.value = ["Argon Dev " + ST.appVersion, "Layout: " + ST.settings.layout,
        "Sidebar: " + ST.settings.glass, "Zoom: " + Math.round((tab?.zoom || ST.settings.defaultZoom || 1) * 100) + "%",
        "Shield: " + shield, "What I did: ", "What happened: "].join("\n");
      const copy = mk("button", "chip-btn", "Copy report");
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(preview.value); showToast("Report copied"); }
        catch { preview.select(); showToast("Press Ctrl+C to copy the selected report"); }
      };
      body.replaceChildren(preview, copy);
    } else if (kind === "profiles") {
      $("panelTitle").textContent = "Browser profiles";
      body.replaceChildren(mk("p", "", "Each profile has its own history, cookies, extensions and settings."));
      for (const name of ST.profileNames) {
        const button = mk("button", "chip-btn", name === ST.activeProfile ? name + " (current)" : name);
        button.disabled = name === ST.activeProfile;
        button.onclick = () => {
          if (confirm("Close all tabs and restart in " + name + "? Save any unfinished work first.")) {
            window.argon.switchProfile(name).catch(() => showToast("Could not switch profiles"));
          }
        };
        body.append(button);
      }
    } else if (kind === "siteStyle") {
      $("panelTitle").textContent = "Custom CSS for this site";
      const tab = ST.tabs.find(t => t.id === ST.activeTabId);
      if (!tab || tab.isPrivate || !/^https?:/i.test(tab.url)) {
        body.replaceChildren(mk("p", "", "Open a website in a regular tab to edit its CSS."));
        return;
      }
      const editor = mk("textarea", "site-css-editor");
      editor.setAttribute("aria-label", "CSS for " + new URL(tab.url).origin);
      editor.maxLength = 32768;
      editor.spellcheck = false;
      editor.disabled = true;
      const save = mk("button", "chip-btn", "Save CSS");
      save.disabled = true;
      const status = mk("p", "");
      status.setAttribute("role", "status");
      body.replaceChildren(mk("p", "", new URL(tab.url).origin), editor, save, status);
      window.argon.siteStyle(tab.url).then(css => {
        if (css === null) return;
        editor.value = css;
        editor.disabled = save.disabled = false;
        editor.focus();
      });
      save.onclick = async () => {
        save.disabled = true;
        try {
          const result = await window.argon.siteStyle(tab.url, editor.value);
          status.textContent = result === null ? "Could not save CSS for this site." : "Saved. Clear the editor and save to remove the CSS.";
        } finally {
          save.disabled = false;
        }
      };
    } else if (kind === "zoom") {
      $("panelTitle").textContent="Website zoom";
      const row=mk("div","prow"); const active=ST.tabs.find(t=>t.id===ST.activeTabId); row.append(mk("span","","Current: "+Math.round((active?.zoom||ST.zoomFactors?.[(()=>{try{return new URL(active?.url).hostname}catch{return ""}})()]||1)*100)+"%")); for(const [label,delta] of [["−",-.1],["100%",0],["+",.1]]) {const b=mk("button","chip-btn",label);b.onclick=()=>window.argon.zoom(delta);row.append(b);}
      const defaultZoom = mk("select", "chip-btn");
      defaultZoom.setAttribute("aria-label", "Default website zoom");
      for (const percent of [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300]) {
        const option = mk("option", "", percent + "%");
        option.value = percent / 100;
        defaultZoom.append(option);
      }
      defaultZoom.value = ST.settings.defaultZoom;
      defaultZoom.onchange = () => window.argon.saveSetting("defaultZoom", Number(defaultZoom.value));
      const label = mk("label", "prow", "Default for newly loaded pages");
      label.append(defaultZoom);
      body.replaceChildren(row, label, ...Object.entries(ST.zoomFactors||{}).map(([host,factor])=>{const r=mk("div","prow");r.append(mk("span","",host+" "+Math.round(factor*100)+"%"),btn("close","Reset",async()=>{await window.argon.resetSiteZoom(host);ST=await window.argon.getState();openDrawer("zoom");}));return r;}));
    } else if (kind === "searchConfig") {
      $("panelTitle").textContent="Search engines and shortcuts";
      const providers=structuredClone(ST.settings.customProviders||[]), shortcuts=structuredClone(ST.siteShortcuts||[]);
      const select=mk("select","field");
      const paint=()=>{
        select.replaceChildren(...[["duckduckgo","DuckDuckGo"],["google","Google"],["bing","Bing"],["brave","Brave"],["kagi","Kagi"],...providers.map(x=>["custom:"+x.kw,x.name])].map(([id,name])=>{const o=mk("option","",name);o.value=id;return o;}));select.value=ST.settings.searchEngine;
        body.replaceChildren(mk("label","","Default provider"),select);
        for (const [label,arr] of [["Custom providers",providers],["Site shortcuts",shortcuts]]) {
          body.append(mk("h3","",label));
          for (const item of arr) {
            const row=mk("div","prow"); for (const key of ["name","kw","url"]) {const field=mk("input","field");field.value=item[key];field.setAttribute("aria-label",key);field.oninput=()=>item[key]=field.value;row.append(field);}
            row.append(btn("close","Remove",()=>{arr.splice(arr.indexOf(item),1);paint();}));body.append(row);
          }
          const add=mk("button","chip-btn","Add "+label);add.onclick=()=>{arr.push({name:"",kw:"",url:"https://example.com/?q=%s"});paint();};body.append(add);
        }
        const save=mk("button","chip-btn","Save search configuration");save.onclick=async()=>{if(await window.argon.saveSearchConfig({providers,shortcuts})){await window.argon.saveSetting("searchEngine",select.value||"duckduckgo");closeModals();}else showToast("Enter unique keywords, names and HTTPS templates containing %s");};body.append(save);
      };paint();
    }
  });
}

function openFolderDialog(mode) {
  folderDialogMode = mode;
  $("folderDialogTitle").textContent = mode === "tabGroup" ? "New Tab Group" : "New Pin Folder / Live Folder";
  $("folderName").value = ""; $("folderFeed").value = ""; $("folderFeed").hidden = mode === "tabGroup";
  openModal("folderBack", () => $("folderName").focus());
}
$("folderOk").onclick = () => {
  const name = $("folderName").value.trim() || (folderDialogMode === "tabGroup" ? "Group" : "Folder");
  if (folderDialogMode === "tabGroup") window.argon.addTabGroup(name, QUICK_COLORS[ST.tabGroups.length % QUICK_COLORS.length], ST.activeTabId ? [ST.activeTabId] : []);
  else window.argon.addPinFolder(name, $("folderFeed").value.trim());
  closeModals();
};

function openSpaceDialog(existingSpace) {
  editingSpaceId = existingSpace ? existingSpace.id : null;
  $("spaceDialogTitle").textContent = existingSpace ? "Edit Space" : "New Space";
  $("spaceOk").textContent = existingSpace ? "Save Changes" : "Create Space";
  $("spaceName").value = existingSpace ? existingSpace.name : "";
  $("spaceEmoji").value = existingSpace ? (existingSpace.emoji || "") : "⚡";
  chosenColor = existingSpace ? (existingSpace.color || "#3b82f6") : "#3b82f6";
  $("spaceColorWheel").value = chosenColor;
  isolated = existingSpace ? !!existingSpace.isolated : false;
  $("spaceSeg").querySelectorAll("button").forEach(b => b.classList.toggle("active", (b.dataset.v === "1") === isolated));
  buildSpaceControls();
  openModal("spaceBack", () => $("spaceName").focus());
}

function openFindBar() { $("findBar").hidden = false; $("findInput").focus(); $("findInput").select(); }
function closeFindBar() { $("findBar").hidden = true; $("findCount").textContent = ""; window.argon.stopFind(); }
$("findInput").oninput = () => { const q = $("findInput").value; if (q) window.argon.findInPage(q, { forward: true, findNext: false }); else { $("findCount").textContent = ""; window.argon.stopFind(); } };
$("findInput").onkeydown = e => { if (e.key === "Enter") window.argon.findInPage($("findInput").value, { forward: !e.shiftKey, findNext: true }); else if (e.key === "Escape") closeFindBar(); };
$("findNext").onclick = () => window.argon.findInPage($("findInput").value, { forward: true, findNext: true });
$("findPrev").onclick = () => window.argon.findInPage($("findInput").value, { forward: false, findNext: true });
$("findClose").onclick = closeFindBar;

function syncOverlayVisibility() {
  window.argon.setOverlayOpen(!$("ctxMenu").hidden || !!document.querySelector(".backdrop.open"));
}

function openModal(id, after) { closeModals(); $(id).classList.add("open"); syncOverlayVisibility(); if (after) after(); }
function closeModals() { ["paletteBack", "spaceBack", "panelBack", "readerBack", "folderBack", "onboardBack", "shieldBack"].forEach(id => $(id).classList.remove("open")); syncOverlayVisibility(); }

/* Command Bar */
function openPalette() { openModal("paletteBack", () => { $("pin").value = ""; $("pin").focus(); renderPalette(""); }); }
let palTimer = 0;
async function renderPalette(q) {
  const ql = q.trim().toLowerCase(); items = [];
  const tabsOnly = /^@tabs(?:\s|$)/.test(ql);
  const tabQuery = tabsOnly ? ql.slice(5).trim() : ql;
  if (ql && !tabsOnly && !ql.startsWith(">")) {
    const url = resolveUrl(q);
    items.push({ l: `Go / Search: ${q.trim()}`, h: "Enter", run: () => window.argon.createTab(url, { active: true }) });
  }
  const privateSearch = !!ST.tabs.find(tab => tab.id === ST.activeTabId)?.isPrivate;
  for (const t of ST.tabs) {
    if (!!t.isPrivate !== privateSearch) continue;
    if (!tabQuery || (t.title || "").toLowerCase().includes(tabQuery) || (t.url || "").toLowerCase().includes(tabQuery)) {
      const spName = ST.spaces.find(s => s.id === t.spaceId)?.name || "";
      items.push({ l: t.title || t.url, h: spName ? `${spName} \u00b7 Tab` : "Tab", run: () => window.argon.activateTab(t.id) });
    }
  }
  if (tabsOnly) { clearTimeout(palTimer); sel = 0; paintPalette(); return; }
  const cmds = [
    { l: "Search open tabs", h: "@tabs", run: () => { openPalette(); $("pin").value = "@tabs "; renderPalette("@tabs "); } },
    { l: "New Tab", h: "Ctrl+N / Ctrl+T", run: () => window.argon.createTab("argon://newtab", { active: true }) },
    { l: "Open PDF Viewer (SAN AI Font)", h: "Ctrl+O", run: () => window.argon.openPdfDialog() },
    { l: "New Private Tab", h: "Ctrl+Shift+N", run: () => window.argon.createTab("argon://newtab", { active: true, isPrivate: true }) },
    { l: "Toggle Split View", h: "Alt+S", run: () => window.argon.toggleSplit() },
    { l: "Reading Mode & Markdown", h: "Alt+R", run: () => window.argon.toggleReader() },
    { l: "Hide Anything on Page", h: "Ctrl+Shift+H", run: () => window.argon.startHideElement() },
    { l: "Free RAM Now", h: "Sleep Tabs", run: () => window.argon.freeRamNow() },
    { l: "Check for Updates", h: "GitHub", run: () => window.argon.checkForUpdates(false) },
    { l: "Open Chrome Web Store", h: "Extensions", run: () => window.argon.openChromeWebStore() },
    { l: "Capture Page Screenshot", h: "Ctrl+Shift+C", run: () => window.argon.capturePage() },
    { l: "Darken Light Page", h: "Dark Mode", run: () => window.argon.toggleDarkenPage() },
    { l: "Translate Page", h: "Translate", run: () => window.argon.translatePage(false) },
    { l: "Picture-in-Picture", h: "Ctrl+Shift+P", run: () => window.argon.togglePiP() },
    { l: "Reopen Closed Tab", h: "Ctrl+Shift+T", run: () => window.argon.reopenClosed() },
    { l: "Open Settings", h: "Ctrl+,", run: () => window.argon.createTab("argon://settings", { active: true }) }
  ];
  for (const c of cmds) if (!ql || c.l.toLowerCase().includes(ql.replace(/^>/, ""))) items.push(c);
  sel = 0; paintPalette();
  if (ql.length >= 2) {
    clearTimeout(palTimer);
    palTimer = setTimeout(async () => {
      const sugg = await window.argon.suggest(q);
      if ($("pin").value.trim().toLowerCase() !== ql) return;
      sugg.forEach(s => items.push({ l: s.label, h: s.sub || "Suggestion", run: () => s.kind === "cmd" ? runBarCommand(s.id) : window.argon.createTab(s.url || resolveUrl(s.query || s.label), { active: true }) }));
      paintPalette();
    }, 150);
  }
}
const PALETTE_RESULT_LIMIT = 36;
function paintPalette() {
  $("plist").replaceChildren(...items.slice(0, PALETTE_RESULT_LIMIT).map((it, i) => {
    const r = mk("div", "prow" + (i === sel ? " sel" : ""));
    r.append(mk("span", "", it.l), mk("span", "", it.h));
    r.onclick = () => { closeModals(); it.run(); }; return r;
  }));
}
$("pin").oninput = e => renderPalette(e.target.value);
$("pin").onkeydown = e => {
  if (e.key === "ArrowDown") { sel = Math.max(0, Math.min(sel + 1, items.length - 1, PALETTE_RESULT_LIMIT - 1)); paintPalette(); e.preventDefault(); }
  else if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); paintPalette(); e.preventDefault(); }
  else if (e.key === "Enter" && items[sel]) { const it = items[sel]; closeModals(); it.run(); }
  else if (e.key === "Escape") closeModals();
};

function buildSpaceControls() {
  $("spaceColors").replaceChildren(...QUICK_COLORS.map(c => {
    const b = mk("button", "color-swatch" + (c.toLowerCase() === chosenColor.toLowerCase() ? " active" : ""));
    b.style.background = c; b.onclick = () => { chosenColor = c; $("spaceColorWheel").value = c; buildSpaceControls(); }; return b;
  }));
  $("spaceEmojiQuick").replaceChildren(...QUICK_EMOJIS.map(em => {
    const b = mk("button", "emoji-btn", em); b.type = "button"; b.onclick = () => { $("spaceEmoji").value = em; }; return b;
  }));
}
buildSpaceControls();
$("spaceColorWheel").oninput = e => { chosenColor = e.target.value; buildSpaceControls(); };
$("spaceSeg").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  $("spaceSeg").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
  isolated = b.dataset.v === "1";
};
$("spaceOk").onclick = () => {
  const name = $("spaceName").value.trim() || "Space";
  const emoji = $("spaceEmoji").value.trim();
  if (editingSpaceId) window.argon.updateSpace(editingSpaceId, { name, color: chosenColor, emoji, isolated });
  else window.argon.addSpace(name, chosenColor, emoji, isolated);
  closeModals();
};

function renderMarkdownInto(container, md) {
  const frag = document.createDocumentFragment();
  const lines = String(md || "").split(/\r?\n/);
  let inCode = false, codeBuf = [], listEl = null;
  const flushList = () => { if (listEl) { frag.append(listEl); listEl = null; } };
  for (const line of lines) {
    if (/^```/.test(line)) {
      flushList();
      if (!inCode) { inCode = true; codeBuf = []; }
      else { frag.append(mk("pre", "", codeBuf.join("\n"))); inCode = false; }
      continue;
    }
    if (inCode) { codeBuf.push(line); continue; }
    if (!line.trim()) { flushList(); continue; }
    const hm = line.match(/^(#{1,4})\s+(.*)$/);
    if (hm) { flushList(); frag.append(mk("h" + hm[1].length, "", hm[2])); continue; }
    if (/^>\s+/.test(line)) { flushList(); frag.append(mk("blockquote", "", line.replace(/^>\s+/, ""))); continue; }
    if (/^[-*+]\s+/.test(line)) {
      if (!listEl) listEl = mk("ul", "");
      listEl.append(mk("li", "", line.replace(/^[-*+]\s+/, "")));
      continue;
    }
    flushList();
    frag.append(mk("p", "", line));
  }
  flushList();
  container.replaceChildren(frag);
}

/* Wire Buttons */
[["back", "back", () => window.argon.nav("back")],
 ["fwd", "forward", () => window.argon.nav("forward")],
 ["reload", "reload", () => window.argon.nav("reload")],
 ["foldBtn", "sidebar", () => { delete document.body.dataset.hoverExpanded; window.argon.saveSetting("layout", ST.settings.layout === "icons" ? "sidebar" : "icons"); }],
 ["unfoldBtn", "unfold", () => { delete document.body.dataset.hoverExpanded; window.argon.saveSetting("layout", "sidebar"); }],
 ["tBack", "back", () => window.argon.nav("back")],
 ["tFwd", "forward", () => window.argon.nav("forward")],
 ["tReload", "reload", () => window.argon.nav("reload")],
 ["tSplit", "split", () => window.argon.toggleSplit()],
 ["tCmd", "search", openPalette],
 ["tCog", "settings", () => window.argon.createTab("argon://settings", { active: true })],
 ["ramBtn", "bolt", () => window.argon.freeRamNow()],
 ["pdfBtn", "pdf", () => window.argon.openPdfDialog()],
 ["toolsBtn", "tools", () => {}],
 ["splitBtn", "split", () => window.argon.toggleSplit()],
 ["splitSwapBtn", "swap", () => window.argon.swapSplitTabs()],
 ["pill", "search", openPalette],
 ["cog", "settings", () => window.argon.createTab("argon://settings", { active: true })],
 ["gBack", "back", () => window.argon.glanceNav("back")],
 ["gFwd", "forward", () => window.argon.glanceNav("forward")],
 ["gReload", "reload", () => window.argon.glanceNav("reload")],
 ["mediaPrev", "prev", () => cycleMediaTab(-1)],
 ["mediaNext", "next", () => cycleMediaTab(1)],
 ["pdfRotate", "rotate", () => { pdfRot = (pdfRot + 90) % 360; renderPdfViewer(); }],
 ["pdfDark", "dark", () => { pdfInverted = !pdfInverted; renderPdfViewer(); }],
 ["pdfPrintBtn", "print", () => window.print()]
].forEach(([id, ic, fn]) => { $(id).replaceChildren(icon(ic)); if (id !== "toolsBtn") $(id).onclick = fn; });

$("shieldIcon").replaceChildren(icon("shield"));
$("shieldBtn").onclick = openShieldModal;
$("shieldClose").onclick = closeModals;
$("sbBmAdd").onclick = () => window.argon.toggleBookmark();
$("cwsInstallBtn").onclick = () => { if (detectedCwsId) window.argon.installStoreExtension(detectedCwsId); };
$("gPromote").onclick = () => window.argon.promoteGlance();
$("gClose").onclick = () => window.argon.closeGlance();
$("glanceBack").onclick = e => { if (e.target === $("glanceBack")) window.argon.closeGlance(); };
$("newTabRow").onclick = () => window.argon.createTab("argon://newtab", { active: true });
$("tNew").onclick = () => window.argon.createTab("argon://newtab", { active: true });
["wMin", "twMin"].forEach(id => { $(id).onclick = () => window.argon.winControl("min"); });
["wMax", "twMax"].forEach(id => { $(id).onclick = () => window.argon.winControl("max"); });
["wClose", "twClose"].forEach(id => { $(id).onclick = () => window.argon.winControl("close"); });
$("panelClose").onclick = closeModals;
$("readerClose").onclick = closeModals;

["paletteBack", "spaceBack", "panelBack", "readerBack", "folderBack", "shieldBack"].forEach(id => {
  $(id).onclick = e => { if (e.target === $(id)) closeModals(); };
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { if (ST?.glance?.open) window.argon.closeGlance(); closeModals(); closeFindBar(); hideCtxMenu(); }
});

setInterval(async () => {
  const cur = ST?.tabs?.find(t => t.id === ST.activeTabId);
  if (cur && cur.url === "argon://settings" && activeSettingsSection === "Performance & RAM") {
    currentRamMB = await window.argon.getRamUsage();
    renderSettingsPage();
  }
}, 4000);

window.argon.onState(s => { ST = s; if ($("panelBack").classList.contains("open") && $("panelTitle").textContent === "Downloads") renderDownloads(); scheduleRender(); });
document.addEventListener("focusin",e=>window.argon.chromeEditing(!!e.target.closest("input,textarea,[contenteditable=true]")));
document.addEventListener("focusout",()=>window.argon.chromeEditing(false));
window.argon.onCommand((cmd, payload) => {
  if (cmd === "palette") openPalette();
  else if (cmd === "find") openFindBar();
  else if (cmd === "panel") openDrawer(payload);
  else if (cmd === "onboarding") openOnboarding();
});
window.argon.onProgress(({ id, pct }) => {
  const f = document.querySelector(`.tab-item[data-id="${id}"] .progress`);
  if (f) f.style.width = pct + "%";
});
window.argon.onToast(showToast);
window.argon.onFindResult(res => { if (res) $("findCount").textContent = `${res.activeMatchOrdinal || 0}/${res.matches || 0}`; });
window.argon.onReaderData(data => {
  $("readerTitle").textContent = data.title || "Reading Mode";
  const body = $("readerBody");
  if (data.isMarkdown) renderMarkdownInto(body, data.text || "");
  else body.replaceChildren(mk("h1", "", data.title || ""), ...(data.blocks || []).map(b => mk(b.tag, "", b.text)));
  $("readerBack").classList.add("open");
});
window.argon.onPdfData(data => { if (ST) ST.pdfTab = data; renderPdfViewer(); });
window.argon.onUpdateProgress(pct => {
  if (ST?.updateInfo) {
    ST.updateInfo.progress = pct;
    $("updTitle").textContent = `Downloading v${ST.updateInfo.latestVersion}... ${pct}%`;
    $("updDownloadBtn").textContent = `${pct}%`;
  }
});

window.argon.getState().then(async s => {
  ST = s;
  currentRamMB = await window.argon.getRamUsage().catch(() => 0);
  render();
});
