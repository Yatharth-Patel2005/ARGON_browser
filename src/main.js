const { app, BrowserWindow, WebContentsView, ipcMain, session, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const https = require("https");
const http = require("http");
const zlib = require("zlib");

const APP_VERSION = require("../package.json").version || "0.6.1";
const GITHUB_REPO = "Yatharth-Patel2005/ARGON_browser";
// Set identity before reading any state or initializing a Chromium session.
app.setName("Argon Dev");
if (process.platform === "win32") app.setAppUserModelId("com.yatharth.argon.dev");
const profileRoot = path.join(app.getPath("appData"), "Argon Dev");
const profileNames = ["Personal", "Work", "School"];
const profileArg = process.argv.find(arg => arg.startsWith("--argon-profile="));
const requestedProfile = profileArg?.slice("--argon-profile=".length);
const activeProfile = profileNames.includes(requestedProfile) ? requestedProfile : "Personal";
const USER_DATA = activeProfile === "Personal" ? profileRoot : path.join(profileRoot, "profiles", activeProfile);
const SESSION_DATA = path.join(USER_DATA, "sessions");
fs.mkdirSync(SESSION_DATA, { recursive: true });
app.setPath("userData", USER_DATA);
app.setPath("sessionData", SESSION_DATA);
const DATA_FILE = path.join(USER_DATA, "argon-state.json");
const SESSION_FILE = path.join(USER_DATA, "last-session.json");
const EXT_DIR = path.join(USER_DATA, "extensions");

// --- Ultra-Low-RAM Chromium Engine Flags ---
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=192");
app.commandLine.appendSwitch("process-per-site");
app.commandLine.appendSwitch("renderer-process-limit", "4");
app.commandLine.appendSwitch("disk-cache-size", String(64 * 1024 * 1024));
app.commandLine.appendSwitch("enable-features", "BackForwardCache,LazyImageLoading,LazyFrameLoading");
app.commandLine.appendSwitch("force-webrtc-ip-handling-policy", "disable_non_proxied_udp");

try {
  if (fs.existsSync(DATA_FILE)) {
    const pre = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    if (pre?.settings?.codingAgents) app.commandLine.appendSwitch("remote-debugging-port", "9223");
  }
} catch (e) {}

const DEFAULT_SPACES = [
  { id: "personal", name: "Personal", emoji: "🏠", color: "#ffffff", isolated: false },
  { id: "work", name: "Work", emoji: "💼", color: "#a1a1aa", isolated: true },
  { id: "research", name: "Research", emoji: "🔬", color: "#52525b", isolated: false }
];

const DEFAULT_SHORTCUTS = [
  { kw: "yt", name: "YouTube", url: "https://www.youtube.com/results?search_query=%s" },
  { kw: "gh", name: "GitHub", url: "https://github.com/search?q=%s" },
  { kw: "w", name: "Wikipedia", url: "https://en.wikipedia.org/w/index.php?search=%s" },
  { kw: "rd", name: "Reddit", url: "https://www.reddit.com/search/?q=%s" },
  { kw: "amz", name: "Amazon", url: "https://www.amazon.com/s?k=%s" }
];

const DEFAULT_SETTINGS = {
  onboarded: false,
  theme: "dark",            // "dark" | "light" | "system"
  defaultZoom: 1,
  glass: "liquid",          // "liquid" | "translucent" | "solid"
  solidColor: "",           // Optional custom solid color (empty = clean dark/light solid)
  accentShade: "pure",      // "pure" | "graphite" | "silver" | "warm"
  cornerRadius: 12,
  cardPadding: 8,
  fontFamily: "system",
  uiDensity: "default",
  customScrollbar: true,
  layout: "sidebar",        // "sidebar" | "icons" | "top"
  sidebarSide: "left",
  sidebarWidth: 244,
  sidebarAutoHide: false,
  roundedCard: true,
  tabDisplay: "both",
  roomy: false,
  readProgress: true,
  pressGive: true,
  tabNumbers: false,
  dimSleep: true,
  lowRamMode: true,
  killPageAnimations: true,
  lazyLoadMedia: true,
  sleepMinutes: 5,
  autoArchiveHours: 0,
  glanceTrigger: "shift",
  mediaBar: true,
  bookmarksMode: "off",     // "off" | "bar" | "sidebar"
  reduceMotion: false,
  searchEngine: "duckduckgo",
  customSearchUrl: "",
  searchSuggestions: true,
  newTabWall: "minimal",    // "minimal" | "gradient" | "dots" | "solid" | "image"
  newTabWallColor: "#e8dff5",
  newTabWallImage: "",
  searchBarColor: "",
  autoThemeFromWall: true,
  darkenLightPages: false,
  translateLang: "en",
  adBlock: true,
  blockThirdPartyPings: false,
  cosmeticAdBlock: true,
  autoRejectCookies: true,
  blockThirdPartyCookies: true,
  privacyStrip: true,
  blockNotifications: true,
  httpsFirst: true,
  syncFolder: "",
  lastSyncAt: 0,
  codingAgents: false
};

const STRIP_PARAMS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
  "fbclid", "gclid", "dclid", "gbraid", "wbraid", "msclkid", "yclid",
  "mc_cid", "mc_eid", "igshid", "si", "ref_src", "_hsenc", "_hsmi", "spm", "vero_id"
]);

const AD_TRACKER_HOSTS = new Set([
  "doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com",
  "google-analytics.com", "googletagmanager.com", "googletagservices.com", "fundingchoicesmessages.google.com",
  "connect.facebook.net", "pixel.facebook.com", "an.facebook.com",
  "ads-twitter.com", "analytics.twitter.com", "bat.bing.com", "c.bing.com", "r.bing.com", "c.msn.com",
  "ads.linkedin.com", "px.ads.linkedin.com", "analytics.tiktok.com", "ads.tiktok.com",
  "tr.snapchat.com", "sc-static.net", "ads.pinterest.com", "ct.pinterest.com",
  "alb.reddit.com", "events.redditmedia.com", "pixel.redditmedia.com", "events.reddit.com",
  "amazon-adsystem.com", "amazon-adsystem.eu", "fls-na.amazon.com",
  "taboola.com", "outbrain.com", "criteo.com", "criteo.net", "pubmatic.com",
  "rubiconproject.com", "adnxs.com", "openx.net", "casalemedia.com", "indexww.com",
  "adsrvr.org", "rlcdn.com", "demdex.net", "krxd.net", "bluekai.com", "exelator.com",
  "tapad.com", "liveramp.com", "scorecardresearch.com", "quantserve.com", "chartbeat.com",
  "chartbeat.net", "hotjar.com", "clarity.ms", "fullstory.com", "mixpanel.com", "mxpnl.com",
  "segment.io", "segment.com", "amplitude.com", "heapanalytics.com", "kissmetrics.com",
  "omtrdc.net", "2o7.net", "newrelic.com", "nr-data.net", "bugsnag.com", "sentry.io",
  "sentry-cdn.com", "logrocket.com", "mediavine.com", "adthrive.com", "ezoic.net",
  "mgid.com", "revcontent.com", "propellerads.com", "popads.net", "popcash.net",
  "adsterra.com", "exoclick.com", "juicyads.com", "trafficjunky.net", "bidvertiser.com",
  "infolinks.com", "sharethrough.com", "triplelift.com", "33across.com", "smartadserver.com",
  "teads.tv", "spotxchange.com", "moatads.com", "doubleverify.com", "iasds01.com",
  "adsafeprotected.com", "zedo.com", "yieldmo.com", "gumgum.com", "sovrn.com", "lijit.com",
  "contextweb.com", "adform.net", "adroll.com", "branch.io", "app.link", "adjust.com",
  "appsflyer.com", "kochava.com", "onesignal.com", "pushengage.com", "intercom.io",
  "coinhive.com", "coin-hive.com", "cryptoloot.pro", "authedmine.com",
  "imrworldwide.com", "serving-sys.com", "flashtalking.com", "innovid.com",
  "adcolony.com", "vungle.com", "applovin.com", "unityads.unity3d.com", "chartboost.com",
  "mopub.com", "inmobi.com", "tapjoy.com", "smaato.net", "bidswitch.net", "ipredictive.com",
  "turn.com", "mathtag.com", "eyeota.net", "ads.yahoo.com", "gemini.yahoo.com",
  "advertising.com", "adtechus.com", "aolcloud.net", "ads.spotify.com",
  "adeventtracker.spotify.com", "ads.twitch.tv", "spade.twitch.tv", "countess.twitch.tv",
  "adtrafficquality.google", "ep1.adtrafficquality.google", "ep2.adtrafficquality.google",
  "jnn-pa.googleapis.com", "imasdk.googleapis.com",
  "hilltopads.net", "onclickalgo.com", "trafficstars.com", "adcash.com",
  "adsco.re", "tsyndicate.com", "realsrv.com", "a-ads.com", "adnium.com",
  "clickadu.com", "pushub.net", "richpush.co", "evadav.com", "galaksion.com",
  "admaven.com", "bidvertiser.com", "chitika.net", "vibrantmedia.com",
  "undertone.com", "conversantmedia.com", "mediaplex.com", "atdmt.com",
  "2mdn.net", "invitemedia.com", "admeld.com", "teracent.net", "legolas-media.com"
]);

const AD_SUBDOMAIN_PREFIXES = [
  "ads.", "ad.", "adserver.", "adservice.", "adtrack.", "analytics.", "telemetry.",
  "metrics.", "pixel.", "tracker.", "tracking.", "beacon.", "pagead.", "pagead2.",
  "securepubads.", "pubads.", "partnerads.", "doubleclick.", "stats."
];

const AD_URL_PATTERNS = [
  /\/pagead\/(js|ads|lvz|aclk|interaction)/i,
  /\/adserver\//i,
  /\/ads\/(banner|pixel|track|loader|prebid|vast|vpaid)/i,
  /\/(tracker|telemetry|beacon|collect|pixel|fbevents|gtm|gtag|analytics|prebid)\.(js|php|gif)/i,
  /googleads\.g\.doubleclick\.net/i,
  /youtube\.com\/(api\/stats\/ads|pagead\/|ptracking|get_midroll_info|youtubei\/v1\/player\/ad_break)/i,
  /googlevideo\.com\/videoplayback\?.*(&|\?)ctier=L/i,
  /\/gpt\.js(\?|$)/i,
  /\/adsbygoogle\.js/i,
  /\/popunder/i,
  /\/1x1\.(gif|png)/i,
  /[?&](ad_type|adurl|ad_id|adslot|campaign_id|clickid)=/i
];

const PAGE_SCROLLBAR_CSS = `
  html, body { scrollbar-width: thin !important; scrollbar-color: rgba(128,128,136,0.42) transparent !important; }
  ::-webkit-scrollbar { width: 7px !important; height: 7px !important; }
  ::-webkit-scrollbar-track { background: transparent !important; }
  ::-webkit-scrollbar-thumb { background: rgba(128,128,136,0.42) !important; border-radius: 999px !important; }
  ::-webkit-scrollbar-thumb:hover { background: rgba(128,128,136,0.72) !important; }
`;

let mainWin = null;
let glanceView = null;
let glanceAttached = false;
let glanceUrl = "";
let glanceTitle = "";
let overlayOpen = false;
let hoverExpanded = false;
let isFullscreen = false;
let lastWebTabId = null;
let nextTabId = 1;
let broadcastTimer = null;
let syncWatcher = null;
let syncWriteLock = 0;

let state = {
  spaces: structuredClone(DEFAULT_SPACES),
  currentSpace: "personal",
  settings: { ...DEFAULT_SETTINGS },
  tabs: [],
  activeTabId: null,
  splitTabId: null,
  splitRatios: {},
  closedStack: [],
  pinFolders: [],
  tabGroups: [],
  bookmarks: [],
  history: [],
  downloads: [],
  zoomFactors: {},
  hiddenSelectors: {},
  darkenSites: {},
  alwaysTranslate: {},
  keepAwakeDomains: [],
  adBlockPausedSites: [],
  customBlockedDomains: [],
  totalBlocked: 0,
  siteShortcuts: structuredClone(DEFAULT_SHORTCUTS),
  extensionPaths: [],
  loadedExtensions: [],
  pdfTab: null,
  updateInfo: {
    currentVersion: APP_VERSION,
    available: false,
    dismissed: false,
    latestVersion: "",
    title: "",
    notes: "",
    downloadUrl: "",
    htmlUrl: `https://github.com/${GITHUB_REPO}/releases`,
    downloading: false,
    progress: 0,
    downloadedPath: "",
    checkedAt: 0
  }
};

const views = new Map();
const attachedSet = new Set();
const configuredSessions = new WeakSet();
const downloadItems = new Map();
let privatePartition = null;
let privateGeneration = 0;
const siteStyles = new Map();
const tabsByContentsId = new Map();
const viewStyleUpdates = new WeakMap();
const insertedScrollbarKeys = new Map(); // tabId -> cssKey

function loadPersisted() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      if (Array.isArray(raw.spaces) && raw.spaces.length) state.spaces = raw.spaces;
      if (raw.currentSpace && state.spaces.some(s => s.id === raw.currentSpace)) state.currentSpace = raw.currentSpace;
      if (raw.settings) {
        state.settings = { ...DEFAULT_SETTINGS, ...raw.settings };
        if (state.settings.theme === "vscode") state.settings.theme = "dark";
      }
      if (raw.splitRatios) state.splitRatios = raw.splitRatios;
      if (Array.isArray(raw.pinFolders)) state.pinFolders = raw.pinFolders;
      if (Array.isArray(raw.tabGroups)) state.tabGroups = raw.tabGroups;
      if (Array.isArray(raw.bookmarks)) state.bookmarks = raw.bookmarks;
      if (Array.isArray(raw.downloads)) state.downloads = raw.downloads.filter(d => !d.private && d.state !== "progressing" && d.state !== "paused").slice(0,100);
      if (Array.isArray(raw.history)) state.history = raw.history.slice(0, 600);
      for (const [origin, css] of Object.entries(raw.siteStyles || {})) {
        if (styleOrigin(origin) === origin && typeof css === "string" && css.length <= 32768) {
          siteStyles.set(origin, css);
        }
      }
      if (raw.zoomFactors) state.zoomFactors = raw.zoomFactors;
      if (raw.hiddenSelectors) state.hiddenSelectors = raw.hiddenSelectors;
      if (raw.darkenSites) state.darkenSites = raw.darkenSites;
      if (raw.alwaysTranslate) state.alwaysTranslate = raw.alwaysTranslate;
      if (Array.isArray(raw.keepAwakeDomains)) state.keepAwakeDomains = raw.keepAwakeDomains;
      if (Array.isArray(raw.adBlockPausedSites)) state.adBlockPausedSites = raw.adBlockPausedSites;
      if (Array.isArray(raw.customBlockedDomains)) state.customBlockedDomains = raw.customBlockedDomains;
      if (typeof raw.totalBlocked === "number") state.totalBlocked = raw.totalBlocked;
      if (Array.isArray(raw.siteShortcuts)) state.siteShortcuts = raw.siteShortcuts;
      if (Array.isArray(raw.extensionPaths)) state.extensionPaths = raw.extensionPaths;
    }
  } catch (e) {}
}

function buildPersistPayload() {
  return {
    spaces: state.spaces,
    currentSpace: state.currentSpace,
    settings: state.settings,
    splitRatios: state.splitRatios,
    pinFolders: state.pinFolders,
    tabGroups: state.tabGroups,
    bookmarks: state.bookmarks,
    history: state.history.slice(0, 600),
    downloads: state.downloads.filter(d => !d.private && !downloadItems.has(d.id)).slice(0,100),
    siteStyles: Object.fromEntries(siteStyles),
    zoomFactors: state.zoomFactors,
    hiddenSelectors: state.hiddenSelectors,
    darkenSites: state.darkenSites,
    alwaysTranslate: state.alwaysTranslate,
    keepAwakeDomains: state.keepAwakeDomains,
    adBlockPausedSites: state.adBlockPausedSites,
    customBlockedDomains: state.customBlockedDomains,
    totalBlocked: state.totalBlocked,
    siteShortcuts: state.siteShortcuts,
    extensionPaths: state.extensionPaths
  };
}

function savePersisted(skipSyncWrite = false) {
  try {
    const payload = buildPersistPayload();
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2));
  } catch (e) { return false; }
  try {
    const payload = buildPersistPayload();
    if (!skipSyncWrite && state.settings.syncFolder && fs.existsSync(state.settings.syncFolder)) {
      syncWriteLock = Date.now() + 1500;
      const syncPayload = { ...payload, history: undefined, downloads: undefined, siteStyles: undefined, updatedAt: Date.now() };
      fs.writeFileSync(path.join(state.settings.syncFolder, "argon-sync.json"), JSON.stringify(syncPayload, null, 2));
      state.settings.lastSyncAt = syncPayload.updatedAt;
    }
  } catch (e) {}
  return true;
}

function mergeFromSyncFolder(silent = false) {
  const f = state.settings.syncFolder;
  if (!f || !fs.existsSync(f)) return false;
  const p = path.join(f, "argon-sync.json");
  if (!fs.existsSync(p)) { savePersisted(false); return true; }
  try {
    const inc = JSON.parse(fs.readFileSync(p, "utf8"));
    if (Array.isArray(inc.bookmarks)) inc.bookmarks.forEach(b => { if (b?.url && !state.bookmarks.some(x => x.url === b.url)) state.bookmarks.push(b); });
    if (Array.isArray(inc.spaces)) inc.spaces.forEach(sp => { if (sp?.id && !state.spaces.some(x => x.id === sp.id)) state.spaces.push(sp); });
    if (Array.isArray(inc.pinFolders)) inc.pinFolders.forEach(pf => { if (pf?.id && !state.pinFolders.some(x => x.id === pf.id)) state.pinFolders.push(pf); });
    if (Array.isArray(inc.tabGroups)) inc.tabGroups.forEach(tg => { if (tg?.id && !state.tabGroups.some(x => x.id === tg.id)) state.tabGroups.push(tg); });
    if (Array.isArray(inc.keepAwakeDomains)) inc.keepAwakeDomains.forEach(d => { if (!state.keepAwakeDomains.includes(d)) state.keepAwakeDomains.push(d); });
    if (Array.isArray(inc.customBlockedDomains)) inc.customBlockedDomains.forEach(d => { if (!state.customBlockedDomains.includes(d)) state.customBlockedDomains.push(d); });
    state.settings.lastSyncAt = Date.now();
    savePersisted(false); broadcastState(true);
    if (!silent) toast("Synced with folder");
    return true;
  } catch (e) { return false; }
}

function startSyncWatcher() {
  if (syncWatcher) { try { syncWatcher.close(); } catch (e) {} syncWatcher = null; }
  const f = state.settings.syncFolder;
  if (!f || !fs.existsSync(f)) return;
  try {
    syncWatcher = fs.watch(f, (ev, filename) => {
      if (filename === "argon-sync.json" && Date.now() > syncWriteLock) setTimeout(() => mergeFromSyncFolder(true), 300);
    });
  } catch (e) {}
}

function toast(msg) {
  if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("argon:toast", msg);
}

// Surface material compositor:
// - liquid: Apple-inspired Liquid Glass (Windows Acrylic + specular glassmorphism)
// - translucent: Clean Translucent (Windows Acrylic + neutral minimal glass)
// - solid: Fully opaque dark/light or custom solid surface
function applyWindowMaterial() {
  if (!mainWin || mainWin.isDestroyed()) return;
  try {
    const g = state.settings.glass;
    if (g === "solid") {
      if (typeof mainWin.setBackgroundMaterial === "function") mainWin.setBackgroundMaterial("none");
      const defaultSolid = state.settings.theme === "light" ? "#f4f4f6" : "#111113";
      mainWin.setBackgroundColor(state.settings.solidColor || defaultSolid);
    } else {
      mainWin.setBackgroundColor("#00000000");
      if (typeof mainWin.setBackgroundMaterial === "function") {
        mainWin.setBackgroundMaterial("acrylic");
      }
    }
  } catch (e) {}
}

function httpGetBuffer(url, timeoutMs = 15000, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) return reject(new Error("Too many redirects"));
    try {
      const mod = url.startsWith("https:") ? https : http;
      const req = mod.get(url, {
        headers: { "User-Agent": `ArgonBrowser/${APP_VERSION}` },
        timeout: timeoutMs
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return httpGetBuffer(new URL(res.headers.location, url).toString(), timeoutMs, redirects + 1).then(resolve, reject);
        }
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
        const chunks = [];
        res.on("data", c => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
      });
      req.on("error", reject);
      req.on("timeout", () => { req.destroy(); reject(new Error("Timeout")); });
    } catch (e) { reject(e); }
  });
}

async function httpGetText(url, timeoutMs = 4000) {
  try { return (await httpGetBuffer(url, timeoutMs)).toString("utf8"); }
  catch (e) { return ""; }
}

/* GitHub Releases Auto-Update Checker & Installer Downloader */
let windowsUpdater;
function getWindowsUpdater() {
  if (process.platform !== "win32" || !app.isPackaged) return null;
  if (windowsUpdater) return windowsUpdater;
  const { autoUpdater } = require("electron-updater");
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = true;
  autoUpdater.channel = "dev";
  autoUpdater.allowDowngrade = false;
  autoUpdater.on("update-available", info => {
    Object.assign(state.updateInfo, { available: true, latestVersion: info.version, dismissed: false });
    broadcastState(true);
  });
  autoUpdater.on("download-progress", progress => {
    state.updateInfo.progress = Math.round(progress.percent);
    broadcastState();
  });
  autoUpdater.on("update-downloaded", () => {
    Object.assign(state.updateInfo, { ready: true, downloading: false });
    broadcastState(true);
  });
  autoUpdater.on("error", () => {
    state.updateInfo.downloading = false;
    broadcastState(true);
  });
  windowsUpdater = autoUpdater;
  return autoUpdater;
}

async function checkForUpdates(silent = true) {
  const updater = getWindowsUpdater();
  if (!updater) { if (!silent) toast("Updates require the installed Windows app"); return; }
  try {
    const result = await updater.checkForUpdates();
    if (!silent) toast(result?.isUpdateAvailable ? "A new Argon Dev update is available" : "You have the latest published Argon Dev version");
  } catch { if (!silent) toast("Update check failed. Try again later."); }
}

async function downloadUpdateExe() {
  const updater = getWindowsUpdater();
  if (!updater || state.updateInfo.downloading) return;
  if (state.updateInfo.ready) {
    const answer = await dialog.showMessageBox(mainWin, { type: "question", buttons: ["Later", "Restart and install"],
      defaultId: 0, cancelId: 0, message: "Restart Argon Dev to install the update?", detail: "Save any unfinished work before restarting." });
    if (answer.response === 1) updater.quitAndInstall(false, true);
    return;
  }
  if (!state.updateInfo.available) await checkForUpdates(false);
  if (!state.updateInfo.available || state.updateInfo.downloading) return;
  state.updateInfo.downloading = true;
  broadcastState(true);
  try { await updater.downloadUpdate(); }
  catch { state.updateInfo.downloading = false; broadcastState(true); toast("Update download failed. You can retry."); }
}

function extractCrxOrZip(buf, destDir) {
  const zipStart = buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (zipStart === -1) throw new Error("Invalid CRX/ZIP archive");
  const z = buf.subarray(zipStart);
  let eocd = -1;
  for (let i = z.length - 22; i >= Math.max(0, z.length - 65558); i--) {
    if (z[i] === 0x50 && z[i + 1] === 0x4b && z[i + 2] === 0x05 && z[i + 3] === 0x06) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error("Corrupt ZIP");
  const totalEntries = z.readUInt16LE(eocd + 10);
  let cdOffset = z.readUInt32LE(eocd + 16);
  fs.mkdirSync(destDir, { recursive: true });
  for (let i = 0; i < totalEntries; i++) {
    if (z.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const method = z.readUInt16LE(cdOffset + 10);
    const compSize = z.readUInt32LE(cdOffset + 20);
    const nameLen = z.readUInt16LE(cdOffset + 28);
    const extraLen = z.readUInt16LE(cdOffset + 30);
    const commentLen = z.readUInt16LE(cdOffset + 32);
    const localOffset = z.readUInt32LE(cdOffset + 42);
    const name = z.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString("utf8");
    cdOffset += 46 + nameLen + extraLen + commentLen;
    const safeName = name.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!safeName || safeName.includes("..")) continue;
    const targetPath = path.join(destDir, safeName);
    if (safeName.endsWith("/")) { fs.mkdirSync(targetPath, { recursive: true }); continue; }
    const lNameLen = z.readUInt16LE(localOffset + 26);
    const lExtraLen = z.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compData = z.subarray(dataStart, dataStart + compSize);
    let outData;
    if (method === 0) outData = compData;
    else if (method === 8) outData = zlib.inflateRawSync(compData);
    else continue;
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, outData);
  }
}

function parseChromeExtensionId(input) {
  const s = String(input || "").trim();
  if (/^[a-p]{32}$/i.test(s)) return s.toLowerCase();
  const m = s.match(/\/([a-p]{32})(?:[/?#]|$)/i);
  return m ? m[1].toLowerCase() : null;
}

function extractPdfText(buf) {
  const raw = buf.toString("latin1");
  const pages = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  const decodePdfTextChunk = (chunk) => {
    const out = [];
    const tjRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
    let tm;
    while ((tm = tjRe.exec(chunk))) {
      if (tm[1] != null) out.push(tm[1].replace(/\\([()\\])/g, "$1").replace(/\\n/g, "\n"));
      else if (tm[2] != null) {
        const inner = [];
        const pRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
        let pm;
        while ((pm = pRe.exec(tm[2]))) inner.push(pm[1].replace(/\\([()\\])/g, "$1"));
        if (inner.length) out.push(inner.join(""));
      }
    }
    return out.join(" ").replace(/\s{2,}/g, " ").trim();
  };
  while ((m = streamRe.exec(raw))) {
    const sBuf = Buffer.from(m[1], "latin1");
    let text = "";
    try { text = decodePdfTextChunk(zlib.inflateSync(sBuf).toString("latin1")); }
    catch (e) { text = decodePdfTextChunk(m[1]); }
    if (text && text.length > 6) pages.push(text);
  }
  return pages.length ? pages : ["This PDF uses scanned images or custom font encoding. Use Native PDF mode above to view or print."];
}

function isAdOrTracker(urlStr) {
  try {
    const u = new URL(urlStr);
    const h = u.hostname.toLowerCase();
    const parts = h.split(".");
    for (let i = 0; i < parts.length - 1; i++) {
      const cand = parts.slice(i).join(".");
      if (AD_TRACKER_HOSTS.has(cand)) return true;
      if (state.customBlockedDomains.includes(cand)) return true;
    }
    for (const pref of AD_SUBDOMAIN_PREFIXES) {
      if (h.startsWith(pref)) return true;
    }
    for (const re of AD_URL_PATTERNS) {
      if (re.test(urlStr)) return true;
    }
  } catch (e) {}
  return false;
}

function tabForWebContentsId(wcId) {
  return tabsByContentsId.get(wcId) || null;
}

function isAdBlockPaused(tab) {
  if (!tab) return false;
  try {
    return state.adBlockPausedSites.includes(new URL(tab.url).hostname);
  } catch {
    return false;
  }
}

function configureSession(ses, isPrivate = false) {
  if (configuredSessions.has(ses)) return;
  configuredSessions.add(ses);

  ses.setPermissionRequestHandler((wc, perm, cb) => {
    if (perm === "notifications" && state.settings.blockNotifications) return cb(false);
    cb(true);
  });

  ses.webRequest.onBeforeSendHeaders({ urls: ["http://*/*", "https://*/*"] }, (details, cb) => {
    details.requestHeaders["Sec-GPC"] = "1";
    details.requestHeaders["DNT"] = "1";
    if (state.settings.blockThirdPartyCookies && details.resourceType !== "mainFrame" && isAdOrTracker(details.url)) {
      delete details.requestHeaders["Cookie"];
    }
    cb({ requestHeaders: details.requestHeaders });
  });

  ses.webRequest.onHeadersReceived({ urls: ["http://*/*", "https://*/*"] }, (details, cb) => {
    if (state.settings.blockThirdPartyCookies && details.resourceType !== "mainFrame" && isAdOrTracker(details.url)) {
      const headers = details.responseHeaders || {};
      delete headers["set-cookie"];
      delete headers["Set-Cookie"];
      return cb({ responseHeaders: headers });
    }
    cb({});
  });

  ses.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, cb) => {
    if (state.settings.blockThirdPartyPings && details.resourceType === "ping") {
      const tab = tabForWebContentsId(details.webContentsId);
      const pageOrigin = styleOrigin(tab?.url);
      if (pageOrigin && !isAdBlockPaused(tab) && pageOrigin !== styleOrigin(details.url)) {
        return cb({ cancel: true });
      }
    }
    if (state.settings.adBlock && details.resourceType !== "mainFrame") {
      const tab = details.webContentsId ? tabForWebContentsId(details.webContentsId) : null;
      if (!isAdBlockPaused(tab) && isAdOrTracker(details.url)) {
        if (!isPrivate) state.totalBlocked++;
        if (tab) { tab.blockedCount = (tab.blockedCount || 0) + 1; broadcastState(); }
        return cb({ cancel: true });
      }
    }

    if (details.resourceType !== "mainFrame") return cb({});
    try {
      const u = new URL(details.url);
      let changed = false;
      if (state.settings.httpsFirst && u.protocol === "http:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") {
        u.protocol = "https:"; changed = true;
      }
      if (state.settings.privacyStrip) {
        for (const p of [...u.searchParams.keys()]) {
          if (STRIP_PARAMS.has(p.toLowerCase())) { u.searchParams.delete(p); changed = true; }
        }
      }
      if (changed) return cb({ redirectURL: u.toString() });
    } catch (e) {}
    cb({});
  });

  ses.on("will-download", (_, item) => {
    const dl = {
      id: "dl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      filename: item.getFilename(),
      private: isPrivate,
      startedAt: Date.now(),
      speed: 0,
      url: item.getURL(),
      savePath: "",
      state: "progressing",
      received: 0,
      total: item.getTotalBytes()
    };
    state.downloads.unshift(dl);
    downloadItems.set(dl.id, item);
    broadcastState(true);
    item.on("updated", (_, status) => {
      dl.received = item.getReceivedBytes(); dl.total = item.getTotalBytes(); dl.savePath = item.getSavePath();
      dl.state = item.isPaused() ? "paused" : status;
      dl.speed = Math.round(dl.received / Math.max(1,(Date.now()-dl.startedAt)/1000)); broadcastState();
    });
    item.once("done", (_, st) => {
      downloadItems.delete(dl.id); dl.state = st; dl.savePath = item.getSavePath(); if (!isPrivate) savePersisted(true); broadcastState(true);
      if (st === "completed" && !isPrivate) toast(`Downloaded ${dl.filename}`);
    });
  });
}

function getPartition(spaceId, isPrivate = false, tabId = 0) {
  if (isPrivate) {
    const part = privatePartition ||= `argon-private-${++privateGeneration}`;
    configureSession(session.fromPartition(part), true);
    return part;
  }
  const sp = state.spaces.find(s => s.id === spaceId);
  const part = sp && sp.isolated ? `persist:argon-space-${sp.id}` : "persist:argon-shared";
  configureSession(session.fromPartition(part), false);
  return part;
}

function extractUnreadCount(title) {
  const m = String(title || "").match(/^\s*[\(\[](\d{1,3}\+?)[\)\]]/);
  return m ? m[1] : "";
}

function publicState() {
  return {
    activeProfile, profileNames, appVersion: APP_VERSION,
    spaces: state.spaces,
    currentSpace: state.currentSpace,
    settings: state.settings,
    tabs: state.tabs,
    activeTabId: state.activeTabId,
    splitTabId: state.splitTabId,
    splitRatio: state.splitRatios[state.currentSpace] || 0.5,
    pinFolders: state.pinFolders,
    tabGroups: state.tabGroups,
    bookmarks: state.bookmarks,
    history: state.history.slice(0, 600),
    closedStack: state.closedStack.slice().reverse(),
    zoomFactors: state.zoomFactors,
    downloads: state.downloads.filter(d => !!d.private === !!state.tabs.find(t => t.id === state.activeTabId)?.isPrivate),
    keepAwakeDomains: state.keepAwakeDomains,
    adBlockPausedSites: state.adBlockPausedSites,
    customBlockedDomains: state.customBlockedDomains,
    totalBlocked: state.totalBlocked,
    siteShortcuts: state.siteShortcuts,
    loadedExtensions: state.loadedExtensions,
    isFullscreen,
    pdfTab: state.pdfTab,
    updateInfo: state.updateInfo,
    glance: glanceView ? { open: true, url: glanceUrl, title: glanceTitle } : { open: false, url: "", title: "" }
  };
}

function broadcastState(immediate = false) {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (immediate) {
    clearTimeout(broadcastTimer); broadcastTimer = null;
    mainWin.webContents.send("argon:state", publicState());
    return;
  }
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("argon:state", publicState());
  }, 40);
}

function isInternalUrl(url) { return !url || url.startsWith("argon://"); }

function getTargetWebTab() {
  const act = state.tabs.find(t => t.id === state.activeTabId);
  if (act && !isInternalUrl(act.url) && views.has(act.id)) return act;
  const matchesMode = tab => !!tab.isPrivate === !!act?.isPrivate;
  if (lastWebTabId) {
    const prev = state.tabs.find(t => t.id === lastWebTabId);
    if (prev && matchesMode(prev) && !isInternalUrl(prev.url) && views.has(prev.id)) return prev;
  }
  return state.tabs.find(t => matchesMode(t) && !isInternalUrl(t.url) && views.has(t.id)) || null;
}

// Enhanced Split View layout: supports ANY combination of web tabs AND internal tabs (New Tab / PDF / Settings)
function layoutViews() {
  if (!mainWin || mainWin.isDestroyed()) return;
  const [winW, winH] = mainWin.getContentSize();
  const S = state.settings;
  const isTop = S.layout === "top";
  const isFolded = S.layout === "icons" && !hoverExpanded;
  const sidebarW = isFullscreen || isTop ? 0 : (isFolded ? 54 : Math.max(180, Math.min(420, Number(S.sidebarWidth) || 244)));
  const topBarH = isFullscreen ? 0 : (isTop ? 44 : 0);
  const bmBarH = isFullscreen ? 0 : (S.bookmarksMode === "bar" ? 30 : 0);
  const pad = isFullscreen ? 0 : (S.roundedCard ? (Number(S.cardPadding) ?? 8) : 0);

  const active = state.tabs.find(t => t.id === state.activeTabId);
  const split = (!isFullscreen && state.splitTabId) ? state.tabs.find(t => t.id === state.splitTabId) : null;
  const hasSplit = !!(split && active && split.id !== active.id);
  const splitBarH = hasSplit ? 34 : 0;

  const leftWeb = (!overlayOpen && S.onboarded && !glanceView && active && !isInternalUrl(active.url) && views.has(active.id)) ? active.id : null;
  const rightWeb = (!overlayOpen && S.onboarded && !glanceView && hasSplit && !isInternalUrl(split.url) && views.has(split.id)) ? split.id : null;

  const desired = [leftWeb, rightWeb].filter(Boolean);

  for (const id of [...attachedSet]) {
    if (!desired.includes(id)) {
      const v = views.get(id);
      if (v) { try { mainWin.contentView.removeChildView(v); } catch (e) {} }
      attachedSet.delete(id);
    }
  }
  for (const id of desired) {
    if (!attachedSet.has(id)) {
      const v = views.get(id);
      if (v) { mainWin.contentView.addChildView(v); attachedSet.add(id); }
    }
  }

  if (glanceView) {
    if (overlayOpen && glanceAttached) {
      mainWin.contentView.removeChildView(glanceView);
      glanceAttached = false;
    }
    if (!overlayOpen) {
      const gw = Math.min(1060, Math.max(480, Math.round(winW * 0.80)));
      const gh = Math.min(780, Math.max(380, Math.round(winH * 0.80)));
      const gx = Math.round((winW - gw) / 2);
      const gy = Math.round((winH - gh) / 2) + 22;
      if (!glanceAttached) { mainWin.contentView.addChildView(glanceView); glanceAttached = true; }
      glanceView.setBounds({ x: gx, y: gy, width: gw, height: gh - 44 });
    }
  }

  if (!desired.length) return;

  if (isFullscreen) {
    views.get(desired[0]).setBounds({ x: 0, y: 0, width: winW, height: winH });
    return;
  }

  const isRight = !isTop && S.sidebarSide === "right";
  const resizerW = isTop || isFolded ? 0 : 6;
  const areaX = isRight ? pad : sidebarW + resizerW + pad;
  const areaY = topBarH + bmBarH + pad + splitBarH;
  const areaW = Math.max(200, winW - sidebarW - resizerW - pad * 2);
  const areaH = Math.max(180, winH - topBarH - bmBarH - pad * 2 - splitBarH);

  if (hasSplit) {
    const gap = 8;
    const ratio = Math.max(0.22, Math.min(0.78, state.splitRatios[state.currentSpace] || 0.5));
    const w1 = Math.floor((areaW - gap) * ratio);
    const w2 = areaW - gap - w1;
    if (leftWeb) views.get(leftWeb).setBounds({ x: areaX, y: areaY, width: w1, height: areaH });
    if (rightWeb) views.get(rightWeb).setBounds({ x: areaX + w1 + gap, y: areaY, width: w2, height: areaH });
  } else if (leftWeb) {
    views.get(leftWeb).setBounds({ x: areaX, y: areaY, width: areaW, height: areaH });
  }
}

function cycleSpaceTab(delta) {
  const list = state.tabs.filter(t => !t.pinned && t.spaceId === state.currentSpace);
  if (list.length <= 1) return;
  const idx = list.findIndex(t => t.id === state.activeTabId);
  const next = list[(idx + delta + list.length) % list.length];
  if (next) activateTab(next.id);
}

let chromeEditing = false;
function attachShortcuts(wc) {
  wc.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    const mod = input.control || input.meta;
    const k = input.key.toLowerCase();

    if (k === "escape" && glanceView) { event.preventDefault(); closeGlance(); return; }
    if (k === "f11") { event.preventDefault(); mainWin.setFullScreen(!mainWin.isFullScreen()); return; }
    if (k === "f5") {
      event.preventDefault();
      const v = views.get(state.activeTabId);
      if (v) { if (mod) v.webContents.reloadIgnoringCache(); else v.webContents.reload(); }
      return;
    }
    if (input.alt && k === "arrowleft") { event.preventDefault(); const v = views.get(state.activeTabId); if (v && v.webContents.navigationHistory.canGoBack()) v.webContents.navigationHistory.goBack(); return; }
    if (input.alt && k === "arrowright") { event.preventDefault(); const v = views.get(state.activeTabId); if (v && v.webContents.navigationHistory.canGoForward()) v.webContents.navigationHistory.goForward(); return; }
    if ((mod && (k === "k" || k === "l")) || (input.alt && k === "d")) { event.preventDefault(); mainWin.webContents.send("argon:command", "palette"); return; }
    if (mod && !input.shift && (k === "t" || k === "n")) { event.preventDefault(); createTabFromActive("argon://newtab", { active: true }); return; }
    if (mod && !input.shift && k === "o") { event.preventDefault(); openPdfFileDialog(); return; }
    if (mod && input.shift && k === "n") { event.preventDefault(); createTab("argon://newtab", { active: true, isPrivate: true }); return; }
    if ((mod && input.shift && k === "t") || (mod && !input.shift && k === "z" && wc === mainWin.webContents && !input.isAutoRepeat && !chromeEditing)) { event.preventDefault(); reopenClosedTab(); return; }
    if (mod && (k === "w" || k === "f4")) { event.preventDefault(); if (state.activeTabId) closeTab(state.activeTabId); return; }
    if (mod && k === "r") {
      event.preventDefault();
      const v = views.get(state.activeTabId);
      if (v) { if (input.shift) v.webContents.reloadIgnoringCache(); else v.webContents.reload(); }
      return;
    }
    if (mod && (k === "tab" || k === "pagedown" || k === "pageup")) {
      event.preventDefault();
      cycleSpaceTab((k === "pageup" || (k === "tab" && input.shift)) ? -1 : 1);
      return;
    }
    if (mod && !input.shift && k === "b") {
      event.preventDefault();
      hoverExpanded = false;
      state.settings.layout = state.settings.layout === "icons" ? "sidebar" : "icons";
      savePersisted(); layoutViews(); broadcastState(true); return;
    }
    if (mod && input.shift && k === "s") {
      event.preventDefault();
      state.settings.layout = state.settings.layout === "top" ? "sidebar" : "top";
      savePersisted(); layoutViews(); broadcastState(true); return;
    }
    if ((input.alt && k === "s") || (mod && input.alt && k === "n")) { event.preventDefault(); toggleSplit(); return; }
    if (input.alt && k === "r") { event.preventDefault(); runReaderMode(); return; }
    if (mod && k === ",") { event.preventDefault(); openInternalTab("argon://settings"); return; }
    if (mod && k === "f") { event.preventDefault(); mainWin.webContents.send("argon:command", "find"); return; }
    if (mod && !input.shift && k === "d") { event.preventDefault(); toggleBookmarkForActive(); return; }
    if (mod && !input.shift && k === "h") { event.preventDefault(); mainWin.webContents.send("argon:command", "panel", "history"); return; }
    if (mod && k === "j") { event.preventDefault(); mainWin.webContents.send("argon:command", "panel", "downloads"); return; }
    if (mod && k === "u") { event.preventDefault(); const t = getTargetWebTab(); if (t) createTab("view-source:" + t.url, { active: true, isPrivate: t.isPrivate }); return; }
    if (mod && !input.shift && k === "p") { event.preventDefault(); const v = views.get(state.activeTabId); if (v) v.webContents.print(); return; }
    if (mod && input.shift && k === "h") { event.preventDefault(); startHideElement(); return; }
    if (mod && input.shift && k === "p") { event.preventDefault(); togglePiP(); return; }
    if (mod && input.shift && k === "c") { event.preventDefault(); captureActivePage(); return; }
    if (k === "f12" || (mod && input.shift && k === "i")) { event.preventDefault(); openDevTools(); return; }
    if (mod && (k === "=" || k === "+")) { event.preventDefault(); adjustZoom(0.1); return; }
    if (mod && k === "-") { event.preventDefault(); adjustZoom(-0.1); return; }
    if (mod && k === "0") { event.preventDefault(); adjustZoom(0); return; }
    if (input.alt && /^[1-9]$/.test(k)) { const sp = state.spaces[Number(k) - 1]; if (sp) { event.preventDefault(); switchSpace(sp.id); } return; }
    // Fast Ctrl+1..9 tab switching
    if (mod && /^[1-9]$/.test(k)) {
      const list = state.tabs.filter(t => !t.pinned && t.spaceId === state.currentSpace);
      const n = Number(k);
      const target = n === 9 ? list[list.length - 1] : list[n - 1];
      if (target) { event.preventDefault(); activateTab(target.id); }
    }
  });
}

let historySaveTimer;
app.on("before-quit", () => { clearTimeout(historySaveTimer); savePersisted(true); });
function recordHistory(tab) {
  if (!tab || tab.isPrivate || !/^https?:\/\//i.test(tab.url)) return;
  const idx = state.history.findIndex(h => h.url === tab.url);
  if (idx !== -1) state.history.splice(idx, 1);
  state.history.unshift({ title: tab.title || tab.url, url: tab.url, visitedAt: Date.now() });
  if (state.history.length > 600) state.history.pop();
  clearTimeout(historySaveTimer); historySaveTimer = setTimeout(() => savePersisted(true), 400);
}

async function syncScrollbarCssForView(tabId, wc) {
  try {
    const prevKey = insertedScrollbarKeys.get(tabId);
    if (prevKey) { await wc.removeInsertedCSS(prevKey).catch(() => {}); insertedScrollbarKeys.delete(tabId); }
    if (state.settings.customScrollbar) {
      const key = await wc.insertCSS(PAGE_SCROLLBAR_CSS);
      insertedScrollbarKeys.set(tabId, key);
    }
  } catch (e) {}
}

function styleOrigin(url) {
  try {
    const parsed = new URL(url);
    if (["http:", "https:"].includes(parsed.protocol)) return parsed.origin;
  } catch {}
  return null;
}

function syncSiteStyle(tab, wc) {
  const previous = viewStyleUpdates.get(wc) || Promise.resolve();
  const update = previous.then(async () => {
    if (wc.isDestroyed()) return;
    const key = wc.siteStyleKey;
    wc.siteStyleKey = null;
    if (key) await wc.removeInsertedCSS(key).catch(() => {});
    if (wc.isDestroyed()) return;
    const css = !tab.isPrivate && siteStyles.get(styleOrigin(wc.getURL()));
    if (css) wc.siteStyleKey = await wc.insertCSS(css);
  }).catch(() => {});
  viewStyleUpdates.set(wc, update);
  return update;
}

function createViewForTab(tab) {
  if (isInternalUrl(tab.url)) return null;
  const v = new WebContentsView({
    webPreferences: {
      partition: getPartition(tab.spaceId, tab.isPrivate, tab.id),
      preload: path.join(__dirname, "preload-page.js"),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: true
    }
  });

  const wc = v.webContents;
  tabsByContentsId.set(wc.id, tab);
  v.contentsId = wc.id;
  wc.setBackgroundThrottling(true);
  attachShortcuts(wc);

  wc.setWindowOpenHandler(({ url }) => {
    if (state.settings.adBlock && !isAdBlockPaused(tab) && isAdOrTracker(url)) {
      if (!tab.isPrivate) state.totalBlocked++;
      tab.blockedCount = (tab.blockedCount || 0) + 1;
      broadcastState();
      return { action: "deny" };
    }
    if (/^https?:/i.test(url)) createTab(url, { active: true, isPrivate: tab.isPrivate, spawnedFromLink: true });
    return { action: "deny" };
  });

  wc.on("render-process-gone", () => {
    if (views.get(tab.id) !== v) return;
    disposeTabView(tab.id);
    tab.audible = false;
    tab.sleeping = true;
    layoutViews();
    broadcastState(true);
    if (state.activeTabId === tab.id) toast("This tab crashed. Select it to reopen the page.");
  });

  wc.on("dom-ready", () => {
    syncScrollbarCssForView(tab.id, wc);
    syncSiteStyle(tab, wc);
  });
  wc.on("did-fail-load", (_, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    tab.connection = "failed"; tab.loadError = /^https:/i.test(url) ? "Secure connection failed: " + description + ". Check the address/certificate; HTTP-only sites require disabling HTTPS-first and explicitly entering http://." : "Navigation failed: " + description;
    toast(tab.loadError); broadcastState(true);
  });
  wc.on("enter-html-full-screen", () => { isFullscreen = true; layoutViews(); broadcastState(true); });
  wc.on("leave-html-full-screen", () => { isFullscreen = mainWin ? mainWin.isFullScreen() : false; layoutViews(); broadcastState(true); });
  wc.on("page-title-updated", (_, title) => { tab.title = title; tab.unreadCount = extractUnreadCount(title); recordHistory(tab); broadcastState(); });
  wc.on("page-favicon-updated", (_, favicons) => { if (favicons && favicons.length) { tab.favicon = favicons[0]; broadcastState(); } });
  wc.on("did-navigate", (_, url) => {
    tab.edited = false;
    tab.url = url; tab.loadError = ""; tab.connection = /^https:/i.test(url) ? "HTTPS" : /^http:/i.test(url) ? "HTTP (not encrypted)" : ""; tab.progress = 0; tab.blockedCount = 0;
    try {
      const siteZoom = tab.isPrivate ? undefined : state.zoomFactors[new URL(url).hostname];
      tab.zoom = siteZoom ?? state.settings.defaultZoom;
      wc.setZoomFactor(tab.zoom);
    } catch (e) {}
    recordHistory(tab);
    try {
      const host = new URL(url).hostname;
      if (!tab.isPrivate && state.alwaysTranslate[host] && !url.includes("translate.goog")) {
        const tl = state.settings.translateLang || "en";
        wc.loadURL(`https://translate.google.com/translate?sl=auto&tl=${encodeURIComponent(tl)}&u=${encodeURIComponent(url)}`).catch(() => {});
      }
    } catch (e) {}
    broadcastState();
  });
  wc.on("did-navigate-in-page", (_, url, isMainFrame) => { if (isMainFrame) { tab.url = url; recordHistory(tab); broadcastState(); } });
  wc.on("media-started-playing", () => { tab.audible = true; tab.hadMedia = true; broadcastState(true); });
  wc.on("media-paused", () => { tab.audible = false; broadcastState(true); });
  wc.on("found-in-page", (_, result) => { if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("argon:findResult", result); });

  wc.loadURL(tab.url).catch(() => {});
  views.set(tab.id, v);
  tab.sleeping = false;
  return v;
}

function createTabFromActive(url, opts = {}) {
  const active = state.tabs.find(tab => tab.id === state.activeTabId);
  return createTab(url, { ...opts, isPrivate: opts.isPrivate ?? !!active?.isPrivate });
}

function createTab(url = "argon://newtab", opts = {}) {
  // Single-instance Settings tab guarantee across the entire browser!
  if (url === "argon://settings") {
    return openInternalTab("argon://settings");
  }
  const id = nextTabId++;
  const isNew = url === "argon://newtab";
  const isPdf = url === "argon://pdf";
  const tab = {
    id,
    spaceId: opts.spaceId || state.currentSpace,
    url,
    title: opts.title || (isNew ? (opts.isPrivate ? "Private Tab" : "New Tab") : (isPdf ? "PDF Viewer" : url.replace(/^https?:\/\//, "").split("/")[0])),
    favicon: "",
    pinned: !!opts.pinned,
    pinScope: opts.pinScope || "space",
    pinFolderId: opts.pinFolderId || null,
    groupId: opts.groupId || null,
    isPrivate: !!opts.isPrivate,
    spawnedFromLink: !!opts.spawnedFromLink,
    unreadCount: "",
    blockedCount: 0,
    muted: false,
    audible: false,
    hadMedia: false,
    sleeping: false,
    lastAccessed: Date.now(),
    progress: 0
  };
  state.tabs.push(tab);
  if (!isInternalUrl(url) && opts.active !== false) { createViewForTab(tab); lastWebTabId = id; }
  else if (!isInternalUrl(url)) tab.sleeping = true;
  if (opts.active !== false) state.activeTabId = id;
  layoutViews(); broadcastState(true);
  return tab;
}

function navigateTab(id, url) {
  const tab = state.tabs.find(t => t.id === id);
  if (!tab) return;
  if (url === "argon://settings") {
    const existing = state.tabs.find(t => t.url === "argon://settings" && t.id !== id);
    if (existing) { closeTab(id); activateTab(existing.id); return; }
  }
  if (/\.pdf(\?.*)?$/i.test(url)) { loadPdfIntoViewer(url); return; }
  tab.url = url; tab.loadError = ""; tab.connection = "loading"; tab.blockedCount = 0; tab.lastAccessed = Date.now();
  if (isInternalUrl(url)) {
    disposeTabView(tab.id);
    tab.audible = false; tab.hadMedia = false; tab.sleeping = false;
    tab.title = url === "argon://settings" ? "Settings" : (url === "argon://pdf" ? "PDF Viewer" : (tab.isPrivate ? "Private Tab" : "New Tab"));
    tab.favicon = ""; layoutViews(); broadcastState(true); return;
  }
  lastWebTabId = tab.id;
  tab.title = url.replace(/^https?:\/\//, "").split("/")[0];
  if (views.has(tab.id)) views.get(tab.id).webContents.loadURL(url).catch(() => {});
  else createViewForTab(tab);
  layoutViews(); broadcastState(true);
}

// Always reuses the single Settings tab (moving it to currentSpace so it opens right where clicked!)
function openInternalTab(url) {
  const existing = state.tabs.find(t => t.url === url);
  if (existing) {
    existing.spaceId = state.currentSpace;
    activateTab(existing.id);
    return existing;
  }
  const id = nextTabId++;
  const tab = {
    id,
    spaceId: state.currentSpace,
    url,
    title: url === "argon://settings" ? "Settings" : "New Tab",
    favicon: "",
    pinned: false,
    pinScope: "space",
    pinFolderId: null,
    groupId: null,
    isPrivate: false,
    spawnedFromLink: false,
    unreadCount: "",
    blockedCount: 0,
    muted: false,
    audible: false,
    hadMedia: false,
    sleeping: false,
    lastAccessed: Date.now(),
    progress: 0
  };
  state.tabs.push(tab);
  state.activeTabId = id;
  layoutViews(); broadcastState(true);
  return tab;
}

// Zero-lag fast tab activation (used by Ctrl+1..9 and clicks)
function activateTab(id) {
  const tab = state.tabs.find(t => t.id === id);
  if (!tab) return;
  if (glanceView) closeGlance();
  if (state.splitTabId === id) state.splitTabId = null;

  const spaceChanged = (!tab.pinned || tab.pinScope === "space") && tab.spaceId !== state.currentSpace;
  if (spaceChanged) {
    state.currentSpace = tab.spaceId;
    savePersisted();
  }
  if (!isInternalUrl(tab.url)) {
    if (tab.sleeping || !views.has(tab.id)) createViewForTab(tab);
    lastWebTabId = tab.id;
  }
  tab.lastAccessed = Date.now();
  state.activeTabId = tab.id;

  // 1. Update Chromium view bounds immediately
  layoutViews();

  // 2. Send instant lightweight activation message before full state sync
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send("argon:tabActivated", { activeTabId: tab.id, currentSpace: state.currentSpace });
  }
  broadcastState(spaceChanged);
}

function disposeTabView(id, deferClose = false) {
  const view = views.get(id);
  views.delete(id);
  insertedScrollbarKeys.delete(id);
  if (attachedSet.delete(id) && view && mainWin && !mainWin.isDestroyed()) {
    try { mainWin.contentView.removeChildView(view); } catch (e) {}
  }
  if (view) {
    tabsByContentsId.delete(view.contentsId);
    const destroy = () => {
      if (!view.webContents.isDestroyed()) view.webContents.close();
    };
    if (deferClose) setImmediate(destroy);
    else destroy();
  }
}

function closeTab(id) {
  const idx = state.tabs.findIndex(t => t.id === id);
  if (idx === -1) return;
  const tab = state.tabs[idx];
  if (tab.pinned) { sleepTab(tab); return; }
  if (!isInternalUrl(tab.url) && !tab.isPrivate) {
    state.closedStack.push({ url: tab.url, title: tab.title, spaceId: tab.spaceId, groupId: tab.groupId, favicon: tab.favicon });
    if (state.closedStack.length > 30) state.closedStack.shift();
  }
  disposeTabView(id, !tab.isPrivate);
  state.tabs.splice(idx, 1);
  if (tab.isPrivate && !state.tabs.some(t => t.isPrivate) && privatePartition) {
    closeGlance();
    const oldPartition = privatePartition; privatePartition = null;
    for (const d of state.downloads.filter(d => d.private)) { const item = downloadItems.get(d.id); if (item) item.cancel(); downloadItems.delete(d.id); }
    state.downloads = state.downloads.filter(d => !d.private);
    const ses = session.fromPartition(oldPartition);
    Promise.allSettled([ses.clearStorageData(), ses.clearCache(), ses.clearAuthCache()]);
  }
  if (state.splitTabId === id) state.splitTabId = null;
  if (state.activeTabId === id) {
    const eligible = t => t.spaceId === state.currentSpace;
    const next = state.tabs.slice(idx).find(eligible) || state.tabs.slice(0, idx).findLast(eligible);
    if (next) { activateTab(next.id); broadcastState(true); return; }
    createTab("argon://newtab", { active: true }); return;
  }
  layoutViews(); broadcastState(true);
}

function reopenClosedTab(index = 0) {
  const i = state.closedStack.length - 1 - Number(index);
  const last = Number.isInteger(i) && i >= 0 && i < state.closedStack.length ? state.closedStack.splice(i,1)[0] : null;
  if (last) createTab(last.url, { spaceId: state.spaces.some(s => s.id === last.spaceId) ? last.spaceId : state.currentSpace, title: last.title, groupId: last.groupId, active: true });
  else toast("No recently closed tabs");
}

function canIdleTab(tab, force = false) {
  if (!tab || tab.edited || tab.audible || isInternalUrl(tab.url) || tab.id === state.activeTabId || tab.id === state.splitTabId) return false;
  if (!force) {
    try {
      const host = new URL(tab.url).hostname;
      if (state.keepAwakeDomains.some(d => host === d || host.endsWith("." + d))) return false;
    } catch (e) {}
  }
  return true;
}

function effectiveSleepMinutes(settings) {
  const minutes = Number(settings.sleepMinutes);
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return settings.lowRamMode ? Math.min(minutes, 3) : minutes;
}

function sleepTab(tab, force = false) {
  if (!tab || tab.sleeping || !canIdleTab(tab, force)) return false;
  disposeTabView(tab.id);
  tab.sleeping = true;
  broadcastState();
  return true;
}

async function freeRamNow() {
  let slept = 0;
  for (const t of state.tabs) {
    if (!t.sleeping && !t.audible && t.id !== state.activeTabId && t.id !== state.splitTabId && !isInternalUrl(t.url)) {
      if (sleepTab(t, true)) slept++;
    }
  }
  try { await session.fromPartition("persist:argon-shared").clearCache(); } catch (e) {}
  toast(slept ? `Slept ${slept} background tab${slept > 1 ? "s" : ""} & cleared cache` : "Cache cleared — background tabs asleep");
  broadcastState(true);
}

function getRamUsageMB() {
  let totalKB = 0;
  for (const m of app.getAppMetrics()) if (m.memory && m.memory.workingSetSize) totalKB += m.memory.workingSetSize;
  return Math.round(totalKB / 1024);
}

function switchSpace(id) {
  if (!state.spaces.some(s => s.id === id)) return;
  state.currentSpace = id; state.splitTabId = null; savePersisted();
  const inSp = state.tabs.filter(t => !t.pinned && t.spaceId === id);
  if (inSp.length) activateTab([...inSp].sort((a, b) => b.lastAccessed - a.lastAccessed)[0].id);
  else createTab("argon://newtab", { spaceId: id, active: true });
}

/* Enhanced Split View with ANY tab (Web, New Tab, PDF, Settings) */
function toggleSplit(targetTabId) {
  if (state.splitTabId && (!targetTabId || state.splitTabId === targetTabId)) {
    state.splitTabId = null; layoutViews(); broadcastState(true); return;
  }
  const candidate = targetTabId
    ? state.tabs.find(t => t.id === targetTabId)
    : state.tabs.find(t => !t.pinned && t.spaceId === state.currentSpace && t.id !== state.activeTabId);

  if (candidate && candidate.id !== state.activeTabId) {
    if (!isInternalUrl(candidate.url) && (candidate.sleeping || !views.has(candidate.id))) {
      createViewForTab(candidate);
    }
    state.splitTabId = candidate.id;
  } else {
    const created = createTab("argon://newtab", { active: false });
    state.splitTabId = created.id;
  }
  layoutViews(); broadcastState(true);
}

function setSplitTab(tabId) {
  const t = state.tabs.find(x => x.id === tabId);
  if (!t || t.id === state.activeTabId) return;
  if (!isInternalUrl(t.url) && (t.sleeping || !views.has(t.id))) createViewForTab(t);
  state.splitTabId = t.id;
  layoutViews(); broadcastState(true);
}

function swapSplitTabs() {
  if (!state.splitTabId || !state.activeTabId) return;
  const oldActive = state.activeTabId;
  const oldSplit = state.splitTabId;
  state.activeTabId = oldSplit;
  state.splitTabId = oldActive;
  layoutViews(); broadcastState(true);
}

function openGlance(url) {
  if (!/^https?:/i.test(url)) return;
  if (state.tabs.find(t => t.id === state.activeTabId)?.isPrivate) { toast("Open the link in a private tab instead"); createTab(url, { active: true, isPrivate: true }); return; }
  glanceUrl = url; glanceTitle = url.replace(/^https?:\/\//, "").split("/")[0];
  if (!glanceView) {
    glanceView = new WebContentsView({
      webPreferences: {
        partition: getPartition(state.currentSpace),
        preload: path.join(__dirname, "preload-page.js"),
        contextIsolation: true, sandbox: true, backgroundThrottling: true
      }
    });
    const wc = glanceView.webContents;
    attachShortcuts(wc);
    wc.setWindowOpenHandler(({ url: u }) => { if (/^https?:/i.test(u)) wc.loadURL(u).catch(() => {}); return { action: "deny" }; });
    wc.on("did-fail-load", (_, code, _desc, _url, mainFrame) => { if (mainFrame && code !== -3) { glanceTitle = "Preview could not load"; broadcastState(); } });
    wc.on("page-title-updated", (_, title) => { glanceTitle = title; broadcastState(); });
    wc.on("did-navigate", (_, u) => { glanceUrl = u; broadcastState(); });
  }
  glanceView.webContents.loadURL(url).catch(() => {});
  layoutViews(); broadcastState(true);
}

function closeGlance() {
  if (!glanceView) return;
  try { mainWin.contentView.removeChildView(glanceView); } catch (e) {}
  try { glanceView.webContents.close(); } catch (e) {}
  glanceAttached = false;
  glanceView = null; glanceUrl = ""; glanceTitle = "";
  layoutViews(); broadcastState(true);
}

function promoteGlance() {
  if (!glanceView) return;
  const u = glanceView.webContents.getURL() || glanceUrl;
  closeGlance();
  if (/^https?:/i.test(u)) createTab(u, { active: true });
}

/* PDF Viewer & SAN AI Font */
async function openPdfFileDialog() {
  const res = await dialog.showOpenDialog(mainWin, {
    title: "Open PDF in Argon PDF Viewer",
    properties: ["openFile"],
    filters: [{ name: "PDF Documents", extensions: ["pdf"] }]
  });
  if (res.canceled || !res.filePaths.length) return;
  await loadPdfIntoViewer(res.filePaths[0]);
}

async function loadPdfIntoViewer(fileOrUrl) {
  try {
    let buf, title, srcUrl;
    if (/^https?:/i.test(fileOrUrl)) {
      toast("Loading PDF...");
      buf = await httpGetBuffer(fileOrUrl, 25000);
      title = decodeURIComponent(fileOrUrl.split("/").pop().split("?")[0] || "Document.pdf");
      srcUrl = `data:application/pdf;base64,${buf.toString("base64")}`;
    } else {
      buf = fs.readFileSync(fileOrUrl);
      title = path.basename(fileOrUrl);
      srcUrl = "file:///" + fileOrUrl.replace(/\\/g, "/");
    }
    const pages = extractPdfText(buf);
    state.pdfTab = { title, srcUrl, pages, filePath: fileOrUrl };
    const existing = state.tabs.find(t => t.url === "argon://pdf");
    if (existing) { existing.title = title; existing.spaceId = state.currentSpace; activateTab(existing.id); }
    else createTab("argon://pdf", { active: true, title });
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("argon:pdfData", state.pdfTab);
  } catch (e) { toast("Failed to open PDF: " + e.message); }
}

async function exportSanAiPdf(htmlBody, title) {
  const res = await dialog.showSaveDialog(mainWin, {
    title: "Export SAN AI Font PDF",
    defaultPath: (title || "document").replace(/\.pdf$/i, "") + "-SAN-AI.pdf",
    filters: [{ name: "PDF Document", extensions: ["pdf"] }]
  });
  if (res.canceled || !res.filePath) return;
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      body { font-family: "Segoe UI Variable", "Inter", -apple-system, BlinkMacSystemFont, sans-serif; color: #111113; line-height: 1.72; padding: 36px 48px; font-size: 13.5pt; }
      h1 { font-size: 20pt; font-weight: 700; margin-bottom: 18px; border-bottom: 1px solid #e4e4e7; padding-bottom: 10px; }
      p { margin-bottom: 12px; }
    </style></head><body><h1>${String(title || "Document").replace(/</g, "&lt;")}</h1>${htmlBody}</body></html>`;
    await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(fullHtml));
    const pdfBuf = await win.webContents.printToPDF({ printBackground: true, pageSize: "A4" });
    fs.writeFileSync(res.filePath, pdfBuf);
    toast("Exported SAN AI Font PDF!");
    shell.showItemInFolder(res.filePath);
  } catch (e) { toast("Export failed: " + e.message); }
  finally { win.destroy(); }
}

/* Page Tools */
async function runReaderMode() {
  const tab = getTargetWebTab();
  if (!tab) return toast("Open a web page first");
  const v = views.get(tab.id);
  try {
    const data = await v.webContents.executeJavaScript(`(() => {
      const url = location.href;
      const isMd = /\\.md(\\?|$)/i.test(url) || document.contentType === "text/markdown" || (document.body.children.length === 1 && document.body.firstElementChild.tagName === "PRE");
      if (isMd) return { title: document.title || url.split("/").pop(), isMarkdown: true, text: document.body.innerText || "" };
      const root = document.querySelector("article, main, [role='main'], .post-content, .entry-content") || document.body;
      const blocks = [...root.querySelectorAll("h1,h2,h3,h4,p,li,blockquote,pre")].map(el => ({
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || "").trim()
      })).filter(b => b.text.length > 18 || /^h[1-4]$/.test(b.tag));
      return { title: document.title || location.hostname, host: location.hostname, isMarkdown: false, blocks: blocks.slice(0, 220) };
    })()`);
    overlayOpen = true; layoutViews();
    mainWin.webContents.send("argon:readerData", data);
  } catch (e) { toast("Couldn't extract page content"); }
}

async function captureActivePage() {
  const tab = getTargetWebTab();
  if (!tab) return toast("Open a web page to capture");
  try {
    const img = await views.get(tab.id).webContents.capturePage();
    const dir = path.join(app.getPath("pictures"), "Argon Captures");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `argon-${Date.now()}.png`), img.toPNG());
    toast("Saved capture to Pictures/Argon Captures");
  } catch (e) { toast("Capture failed"); }
}

const ZOOM_LEVELS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

function nextZoomFactor(current, delta) {
  if (delta === 0) return 1;
  if (delta > 0) return ZOOM_LEVELS.find(level => level > current + 0.001) ?? ZOOM_LEVELS.at(-1);
  return ZOOM_LEVELS.findLast(level => level < current - 0.001) ?? ZOOM_LEVELS[0];
}

function adjustZoom(delta) {
  if (![-0.1, 0, 0.1].includes(delta)) return;
  const tab = getTargetWebTab();
  if (!tab) return;
  const v = views.get(tab.id);
  try {
    const host = new URL(tab.url).hostname;
    const next = nextZoomFactor(v.webContents.getZoomFactor(), delta);
    v.webContents.setZoomFactor(next); tab.zoom = next;
    if (!tab.isPrivate) { if (next === state.settings.defaultZoom) delete state.zoomFactors[host]; else state.zoomFactors[host] = next; savePersisted(); }
    broadcastState(true);
    toast(`Zoom ${Math.round(next * 100)}%`);
  } catch (e) {}
}

function translateActivePage(alwaysForSite = false) {
  const tab = getTargetWebTab();
  if (!tab) return toast("Open a web page first");
  const v = views.get(tab.id);
  try {
    const host = new URL(tab.url).hostname;
    if (alwaysForSite && !tab.isPrivate) { state.alwaysTranslate[host] = true; savePersisted(); }
    const tl = state.settings.translateLang || "en";
    activateTab(tab.id);
    v.webContents.loadURL(`https://translate.google.com/translate?sl=auto&tl=${encodeURIComponent(tl)}&u=${encodeURIComponent(tab.url)}`).catch(() => {});
  } catch (e) {}
}

function toggleDarkenActive() {
  const tab = getTargetWebTab();
  if (!tab) return toast("Open a web page first");
  const v = views.get(tab.id);
  try {
    const host = new URL(tab.url).hostname;
    const next = !state.darkenSites[host];
    if (next) state.darkenSites[host] = true; else delete state.darkenSites[host];
    savePersisted();
    v.webContents.send("argon:applyDarken", next || state.settings.darkenLightPages);
    toast(next ? `Darkened ${host}` : `Restored ${host}`);
  } catch (e) {}
}

function startHideElement() {
  const tab = getTargetWebTab();
  if (!tab) return toast("Open a web page first");
  activateTab(tab.id);
  setTimeout(() => { const v = views.get(tab.id); if (v) v.webContents.send("argon:startHideMode"); }, 80);
}

function undoHideElement() {
  const tab = getTargetWebTab();
  if (!tab) return toast("Open a web page first");
  const v = views.get(tab.id);
  try {
    const host = new URL(tab.url).hostname;
    const arr = state.hiddenSelectors[host] || [];
    if (!arr.length) return toast("Nothing to undo on this site");
    arr.pop(); savePersisted();
    v.webContents.send("argon:applyHidden", arr);
    toast(`Restored hidden element on ${host}`);
  } catch (e) {}
}

function togglePiP() {
  const tab = getTargetWebTab();
  if (!tab) return toast("Open a web page with video first");
  views.get(tab.id).webContents.executeJavaScript(`(async () => {
    if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return "exited"; }
    const vid = [...document.querySelectorAll("video")].find(x => x.readyState > 0);
    if (vid && vid.requestPictureInPicture) { await vid.requestPictureInPicture(); return "entered"; }
    return "none";
  })()`).then(r => { if (r === "none") toast("No playing video found for PiP"); }).catch(() => {});
}

function openDevTools() {
  const tab = getTargetWebTab();
  if (tab) views.get(tab.id).webContents.openDevTools({ mode: "detach" });
  else toast("Open a web page first");
}

function toggleBookmarkForActive() {
  const tab = getTargetWebTab();
  if (!tab) return;
  const idx = state.bookmarks.findIndex(b => b.url === tab.url);
  if (idx !== -1) { state.bookmarks.splice(idx, 1); toast("Removed bookmark"); }
  else { state.bookmarks.unshift({ title: tab.title || tab.url, url: tab.url, addedAt: Date.now() }); toast("Bookmarked"); }
  savePersisted(); broadcastState(true);
}

async function refreshLiveFolder(folderId) {
  const f = state.pinFolders.find(x => x.id === folderId);
  if (!f || !f.feedUrl) return;
  const xml = await httpGetText(f.feedUrl, 4000);
  if (!xml) return;
  const items = [];
  const itemRe = /<(?:item|entry)[\s>]([\s\S]*?)<\/(?:item|entry)>/gi;
  let m;
  while ((m = itemRe.exec(xml)) && items.length < 10) {
    const block = m[1];
    const tMatch = block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const lMatch = block.match(/<link[^>]*href=["']([^"']+)["']/i) || block.match(/<link[^>]*>([^<]+)<\/link>/i);
    if (tMatch && lMatch) items.push({ title: tMatch[1].replace(/<[^>]+>/g, "").trim().slice(0, 80), url: lMatch[1].trim() });
  }
  f.feedItems = items; savePersisted(); broadcastState(true);
}

async function fetchSuggestions(query) {
  const q = String(query || "").trim();
  const out = [];
  if (!q) return out;
  const ql = q.toLowerCase();
  const privateMode = !!state.tabs.find(t => t.id === state.activeTabId)?.isPrivate;

  if (ql.startsWith(">")) {
    const cmdQ = ql.slice(1).trim();
    const cmds = [
      { kind: "cmd", id: "pdf", label: "Open PDF Viewer (with SAN AI Font)", sub: "Ctrl+O" },
      { kind: "cmd", id: "split", label: "Toggle Split View", sub: "Alt+S" },
      { kind: "cmd", id: "reader", label: "Reading Mode", sub: "Alt+R" },
      { kind: "cmd", id: "capture", label: "Capture Page Screenshot", sub: "Ctrl+Shift+C" },
      { kind: "cmd", id: "darken", label: "Darken This Page", sub: "Force dark" },
      { kind: "cmd", id: "hide", label: "Hide Anything on Page", sub: "Ctrl+Shift+H" },
      { kind: "cmd", id: "pip", label: "Picture-in-Picture", sub: "Ctrl+Shift+P" },
      { kind: "cmd", id: "translate", label: "Translate Page", sub: "Translate" },
      { kind: "cmd", id: "freeram", label: "Free RAM Now", sub: "Performance" },
      { kind: "cmd", id: "store", label: "Open Chrome Web Store", sub: "Extensions" },
      { kind: "cmd", id: "private", label: "New Private Tab", sub: "Ctrl+Shift+N" },
      { kind: "cmd", id: "devtools", label: "Web Inspector (DevTools)", sub: "F12" },
      { kind: "cmd", id: "siteStyle", label: "Custom CSS for this site", sub: "Page Tools" },
      { kind: "cmd", id: "settings", label: "Open Settings", sub: "Ctrl+," }
    ];
    return cmds.filter(c => !cmdQ || c.label.toLowerCase().includes(cmdQ));
  }

  const parts = q.split(/\s+/);
  if (parts.length >= 2) {
    const sc = state.siteShortcuts.find(s => s.kw.toLowerCase() === parts[0].toLowerCase());
    if (sc) {
      const term = parts.slice(1).join(" ");
      out.push({ kind: "url", label: `Search ${sc.name} for “${term}”`, sub: sc.name, url: sc.url.replace("%s", encodeURIComponent(term)) });
    }
  }

  for (const b of state.bookmarks) {
    if ((b.title || "").toLowerCase().includes(ql) || (b.url || "").toLowerCase().includes(ql)) {
      out.push({ kind: "bookmark", label: b.title || b.url, sub: b.url, url: b.url });
      if (out.length >= 4) break;
    }
  }
  for (const h of privateMode ? [] : state.history) {
    if (out.some(x => x.url === h.url)) continue;
    if ((h.title || "").toLowerCase().includes(ql) || (h.url || "").toLowerCase().includes(ql)) {
      out.push({ kind: "history", label: h.title || h.url, sub: h.url, url: h.url });
      if (out.length >= 6) break;
    }
  }

  if (state.settings.searchSuggestions && !privateMode) {
    try {
      const eng = state.settings.searchEngine || "duckduckgo";
      let api = `https://duckduckgo.com/ac/?q=${encodeURIComponent(q)}&type=list`;
      if (!["duckduckgo","google","bing"].includes(eng)) return out.slice(0,9);
      if (eng === "bing") api = `https://api.bing.com/osjson.aspx?query=${encodeURIComponent(q)}`;
      if (eng === "google") api = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`;
      const txt = await httpGetText(api, 1600);
      if (txt) {
        const parsed = JSON.parse(txt);
        const list = Array.isArray(parsed[1]) ? parsed[1] : [];
        for (const s of list.slice(0, 6)) {
          if (typeof s === "string" && s.toLowerCase() !== ql) out.push({ kind: "search", label: s, sub: "Search suggestion", query: s });
        }
      }
    } catch (e) {}
  }
  return out.slice(0, 9);
}

/* Extensions */
async function loadAllSavedExtensions() {
  const ses = session.fromPartition("persist:argon-shared");
  state.loadedExtensions = [];
  for (const dir of state.extensionPaths) {
    if (!fs.existsSync(dir)) continue;
    try {
      const ext = ses.extensions?.loadExtension
        ? await ses.extensions.loadExtension(dir, { allowFileAccess: true })
        : await ses.loadExtension(dir, { allowFileAccess: true });
      state.loadedExtensions.push({ id: ext.id, name: ext.name, version: ext.version, path: dir });
    } catch (e) {}
  }
  broadcastState(true);
}

async function installChromeStoreExtension(input) {
  const extId = parseChromeExtensionId(input);
  if (!extId) { toast("Invalid Chrome Web Store URL or Extension ID"); return { ok: false }; }
  toast("Downloading extension from Chrome Web Store...");
  try {
    const crxUrl = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=134.0.0.0&acceptformat=crx2,crx3&x=id%3D${extId}%26uc`;
    const buf = await httpGetBuffer(crxUrl, 25000);
    const dest = path.join(EXT_DIR, extId);
    if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
    extractCrxOrZip(buf, dest);
    if (!fs.existsSync(path.join(dest, "manifest.json"))) throw new Error("No manifest.json in archive");
    if (!state.extensionPaths.includes(dest)) state.extensionPaths.push(dest);
    savePersisted(); await loadAllSavedExtensions();
    const loaded = state.loadedExtensions.find(e => e.path === dest);
    toast(`Installed ${loaded ? loaded.name : extId}`);
    return { ok: true };
  } catch (e) { toast(`Install failed: ${e.message}`); return { ok: false }; }
}

function importChromiumBookmarks(browserId) {
  const local = process.env.LOCALAPPDATA || "";
  const roaming = process.env.APPDATA || "";
  const userDataDirs = {
    chrome: path.join(local, "Google", "Chrome", "User Data"),
    edge: path.join(local, "Microsoft", "Edge", "User Data"),
    brave: path.join(local, "BraveSoftware", "Brave-Browser", "User Data"),
    arc: path.join(local, "Packages", "TheBrowserCompany.Arc_ttt1ap7aakyb4", "LocalCache", "Local", "Arc", "User Data"),
    vivaldi: path.join(local, "Vivaldi", "User Data"),
    opera: path.join(roaming, "Opera Software", "Opera Stable")
  };
  const base = userDataDirs[browserId];
  if (!base || !fs.existsSync(base)) return { ok: false, count: 0, msg: `No ${browserId} profile found on this PC.` };
  const candidates = [path.join(base, "Bookmarks"), path.join(base, "Default", "Bookmarks")];
  try {
    for (const entry of fs.readdirSync(base)) {
      if (/^Profile \d+$/i.test(entry)) candidates.push(path.join(base, entry, "Bookmarks"));
    }
  } catch (e) {}
  let added = 0;
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(p, "utf8"));
      const walk = (node) => {
        if (!node) return;
        if (node.type === "url" && node.url && /^https?:/i.test(node.url)) {
          if (!state.bookmarks.some(b => b.url === node.url)) { state.bookmarks.push({ title: node.name || node.url, url: node.url, addedAt: Date.now() }); added++; }
        }
        if (Array.isArray(node.children)) node.children.forEach(walk);
      };
      if (raw.roots) Object.values(raw.roots).forEach(walk);
    } catch (e) {}
  }
  savePersisted(); broadcastState(true);
  return { ok: true, count: added, msg: added ? `Imported ${added} bookmarks from ${browserId}.` : `No new bookmarks found in ${browserId}.` };
}

async function importHtmlBookmarks() {
  const res = await dialog.showOpenDialog(mainWin, {
    title: "Import Bookmarks HTML",
    properties: ["openFile"],
    filters: [{ name: "Bookmarks HTML", extensions: ["html", "htm"] }]
  });
  if (res.canceled || !res.filePaths.length) return;
  try {
    const html = fs.readFileSync(res.filePaths[0], "utf8");
    const re = /<A\s+[^>]*HREF=["'](https?:\/\/[^"']+)["'][^>]*>([^<]*)<\/A>/gi;
    let m, added = 0;
    while ((m = re.exec(html))) {
      const url = m[1].trim(), title = (m[2] || url).trim();
      if (!state.bookmarks.some(b => b.url === url)) { state.bookmarks.push({ title, url, addedAt: Date.now() }); added++; }
    }
    savePersisted(); broadcastState(true);
    toast(`Imported ${added} bookmarks from HTML`);
  } catch (e) { toast("Failed to import HTML bookmarks"); }
}

async function exportHtmlBookmarks() {
  const res = await dialog.showSaveDialog(mainWin, { title: "Export Argon Bookmarks", defaultPath: "argon-bookmarks.html", filters: [{ name: "Bookmarks HTML", extensions: ["html"] }] });
  if (res.canceled || !res.filePath) return;
  const rows = state.bookmarks.map(b => `    <DT><A HREF="${b.url.replace(/"/g, "&quot;")}">${(b.title || b.url).replace(/</g, "&lt;")}</A>`).join("\n");
  const doc = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Argon Bookmarks</TITLE>\n<H1>Argon Bookmarks</H1>\n<DL><p>\n${rows}\n</DL><p>\n`;
  fs.writeFileSync(res.filePath, doc, "utf8");
  toast(`Exported ${state.bookmarks.length} bookmarks`);
}

function restorableURL(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

function sessionSnapshot(tabs, activeId) {
  return tabs.filter(tab => !tab.isPrivate && restorableURL(tab.url)).map(tab => ({
    url: tab.url, spaceId: tab.spaceId, active: tab.id === activeId
  }));
}

function saveLastSession() {
  try {
    const snapshot = sessionSnapshot(state.tabs, state.activeTabId);
    fs.writeFileSync(SESSION_FILE + ".tmp", JSON.stringify(snapshot), { mode: 0o600 });
    fs.renameSync(SESSION_FILE + ".tmp", SESSION_FILE);
  } catch { toast("Could not save the last session"); }
}

ipcMain.handle("argon:restoreSession", event => {
  if (event.sender !== mainWin?.webContents) return;
  let saved;
  try { saved = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8")); } catch {}
  if (!Array.isArray(saved)) return toast("No previous session available");
  const entries = saved.filter(entry => entry && restorableURL(entry.url));
  if (!entries.length) return toast("No regular pages to restore");
  try { fs.unlinkSync(SESSION_FILE); } catch { return toast("Could not open the saved session"); }
  const empty = state.tabs.length === 1 && state.tabs[0].url === "argon://newtab" && !state.tabs[0].isPrivate ? state.tabs[0] : null;
  const restored = entries.map(entry => createTab(entry.url, {
    spaceId: state.spaces.some(space => space.id === entry.spaceId) ? entry.spaceId : state.currentSpace,
    active: false
  }));
  activateTab(restored[Math.max(0, entries.findIndex(entry => entry.active))].id);
  if (empty) closeTab(empty.id);
});

ipcMain.on("argon:pageEdited", event => {
  const tab = tabForWebContentsId(event.sender.id);
  if (tab && !tab.edited) { tab.edited = true; broadcastState(); }
});

function createMainWindow() {
  loadPersisted();
  const isGlass = state.settings.glass !== "solid";
  mainWin = new BrowserWindow({
    width: 1340,
    height: 860,
    minWidth: 820,
    minHeight: 540,
    frame: false,
    backgroundColor: isGlass ? "#00000000" : (state.settings.solidColor || (state.settings.theme === "light" ? "#f4f4f6" : "#111113")),
    backgroundMaterial: state.settings.glass === "solid" ? "none" : "acrylic",
    icon: path.join(__dirname, process.platform === "win32" ? "../assets/icon.ico" : "../assets/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload-chrome.js"),
      contextIsolation: true,
      sandbox: true
    }
  });

  mainWin.on("close", saveLastSession);
  attachShortcuts(mainWin.webContents);
  mainWin.loadFile(path.join(__dirname, "chrome.html"));
  mainWin.on("resize", layoutViews);
  mainWin.on("maximize", layoutViews);
  mainWin.on("unmaximize", layoutViews);
  mainWin.on("enter-full-screen", () => { isFullscreen = true; layoutViews(); broadcastState(true); });
  mainWin.on("leave-full-screen", () => { isFullscreen = false; layoutViews(); broadcastState(true); });

  mainWin.webContents.once("did-finish-load", () => {
    applyWindowMaterial();
    startSyncWatcher();
    const isFirstRun = !state.settings.onboarded;
    if (isFirstRun) overlayOpen = true;
    createTab("argon://newtab", { spaceId: state.currentSpace, active: true });
    loadAllSavedExtensions();
    state.pinFolders.filter(f => f.feedUrl).forEach(f => refreshLiveFolder(f.id));
    // The renderer opens onboarding from its initial state; do not send a second reset.
    // Check GitHub Releases for new Argon versions automatically
    setTimeout(() => checkForUpdates(true), 3500);
  });
}

setInterval(() => {
  const now = Date.now();
  const mins = effectiveSleepMinutes(state.settings);
  const archHrs = Number(state.settings.autoArchiveHours);
  for (const t of [...state.tabs]) {
    if (archHrs && !t.pinned && canIdleTab(t) && (now - t.lastAccessed) > archHrs * 3600000) { closeTab(t.id); continue; }
    if (mins && !t.pinned && !t.sleeping && (now - t.lastAccessed) > mins * 60000) sleepTab(t);
  }
}, 45000);

// IPC Handlers
ipcMain.handle("argon:switchProfile", (event, name) => {
  if (event.sender !== mainWin?.webContents || !profileNames.includes(name) || name === activeProfile) return;
  if (!savePersisted(true)) throw new Error("Could not save the current profile");
  const args = process.argv.slice(1).filter(arg => !arg.startsWith("--argon-profile="));
  app.relaunch({ args: [...args, "--argon-profile=" + name] });
  app.quit();
});
ipcMain.handle("argon:getState", () => publicState());
ipcMain.handle("argon:getRamUsage", () => getRamUsageMB());
ipcMain.handle("argon:freeRamNow", () => freeRamNow());
ipcMain.handle("argon:createTab", (_, url, opts) => createTabFromActive(url, opts));
ipcMain.handle("argon:navigateTab", (_, id, url) => navigateTab(id, url));
ipcMain.handle("argon:activateTab", (_, id) => activateTab(id));
ipcMain.handle("argon:closeTab", (_, id) => closeTab(id));
ipcMain.handle("argon:closeOtherTabs", (_, keepId) => {
  const keep = state.tabs.find(t => t.id === keepId);
  if (!keep) return;
  for (const t of [...state.tabs]) if (t.id !== keepId && !t.pinned && t.spaceId === keep.spaceId) closeTab(t.id);
});
ipcMain.handle("argon:duplicateTab", (_, id) => { const t = state.tabs.find(x => x.id === id); if (t) createTab(t.url, { spaceId: t.spaceId, isPrivate: t.isPrivate, active: true }); });
ipcMain.handle("argon:moveTabToSpace", (_, id, spaceId) => {
  const t = state.tabs.find(x => x.id === id);
  if (t && state.spaces.some(s => s.id === spaceId)) { t.spaceId = spaceId; if (state.activeTabId === id) switchSpace(spaceId); else broadcastState(true); }
});
ipcMain.handle("argon:reorderTabs", (_, fromId, toId) => {
  const fi = state.tabs.findIndex(t => t.id === fromId), ti = state.tabs.findIndex(t => t.id === toId);
  if (fi === -1 || ti === -1 || fi === ti) return;
  const [moved] = state.tabs.splice(fi, 1); state.tabs.splice(ti, 0, moved); broadcastState(true);
});
ipcMain.handle("argon:sleepTabNow", (_, id) => { const t = state.tabs.find(x => x.id === id); if (t) { toast(sleepTab(t, true) ? `Slept "${t.title}"` : "Tab is active, audible, already asleep, or internal"); } });
ipcMain.handle("argon:reopenClosed", (_, index) => reopenClosedTab(index));
ipcMain.handle("argon:clearClosed", () => { state.closedStack = []; broadcastState(true); });
ipcMain.handle("argon:chromeEditing", (event, value) => { if (event.sender === mainWin.webContents) chromeEditing = !!value; });
ipcMain.handle("argon:pinTab", (_, id, pinned, scope, folderId) => {
  const t = state.tabs.find(x => x.id === id);
  if (t && !t.isPrivate) { t.pinned = !!pinned; if (scope) t.pinScope = scope; t.pinFolderId = folderId || null; broadcastState(true); }
});
ipcMain.handle("argon:muteTab", (_, id) => {
  const t = state.tabs.find(x => x.id === id), v = views.get(id);
  if (t && v) { t.muted = !t.muted; v.webContents.setAudioMuted(t.muted); broadcastState(true); }
});
ipcMain.handle("argon:nav", (_, action, index) => {
  const tab = getTargetWebTab();
  if (!tab) return;
  const wc = views.get(tab.id).webContents;
  if (action === "back") { if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); else if (tab.spawnedFromLink) closeTab(tab.id); }
  else if (action === "forward" && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  else if (action === "reload") wc.reload();
  else if (action === "goto" && typeof index === "number") wc.navigationHistory.goToIndex(index);
});
ipcMain.handle("argon:getNavHistory", () => {
  const tab = getTargetWebTab();
  if (!tab) return [];
  const nh = views.get(tab.id).webContents.navigationHistory, out = [];
  for (let i = 0; i < nh.length(); i++) { const e = nh.getEntryAtIndex(i); out.push({ index: i, title: e.title || e.url, url: e.url, active: i === nh.getActiveIndex() }); }
  return out;
});
ipcMain.handle("argon:toggleMedia", (_, id) => {
  const v = views.get(id);
  if (v) v.webContents.executeJavaScript("document.querySelectorAll('video,audio').forEach(m=>m.paused?m.play():m.pause())").catch(() => {});
});
ipcMain.handle("argon:switchSpace", (_, id) => switchSpace(id));
ipcMain.handle("argon:addSpace", (_, name, color, emoji, isolated) => {
  const sp = { id: "s" + Date.now(), name: String(name || "Space").slice(0, 24), color: color || "#e4e4e7", emoji: String(emoji || "").slice(0, 4), isolated: !!isolated };
  state.spaces.push(sp); savePersisted(); switchSpace(sp.id);
});
ipcMain.handle("argon:updateSpace", (_, id, patch) => {
  const sp = state.spaces.find(s => s.id === id);
  if (!sp || !patch) return;
  if (patch.name) sp.name = String(patch.name).slice(0, 24);
  if (patch.color) sp.color = patch.color;
  if (patch.emoji !== undefined) sp.emoji = String(patch.emoji).slice(0, 4);
  if (typeof patch.isolated === "boolean") sp.isolated = patch.isolated;
  savePersisted(); broadcastState(true);
});
ipcMain.handle("argon:deleteSpace", (_, id) => {
  if (state.spaces.length <= 1) return;
  state.spaces = state.spaces.filter(s => s.id !== id);
  if (state.currentSpace === id) state.currentSpace = state.spaces[0].id;
  savePersisted(); switchSpace(state.currentSpace);
});
ipcMain.handle("argon:toggleSplit", (_, tabId) => toggleSplit(tabId));
ipcMain.handle("argon:setSplitTab", (_, tabId) => setSplitTab(tabId));
ipcMain.handle("argon:swapSplitTabs", () => swapSplitTabs());
ipcMain.handle("argon:setSplitRatio", (_, ratio) => { state.splitRatios[state.currentSpace] = Math.max(0.22, Math.min(0.78, Number(ratio) || 0.5)); savePersisted(); layoutViews(); });
ipcMain.handle("argon:openGlance", (_, url) => openGlance(url));
ipcMain.handle("argon:closeGlance", () => closeGlance());
ipcMain.handle("argon:promoteGlance", () => promoteGlance());
ipcMain.handle("argon:glanceNav", (_, action) => {
  if (!glanceView) return;
  const wc = glanceView.webContents;
  if (action === "back" && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  else if (action === "forward" && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  else if (action === "reload") wc.reload();
});

// Privacy & Default Ad Blocker
ipcMain.handle("argon:toggleSiteAdBlock", (_, host) => {
  if (!host) return;
  if (state.adBlockPausedSites.includes(host)) { state.adBlockPausedSites = state.adBlockPausedSites.filter(h => h !== host); toast(`Ad Blocker enabled on ${host}`); }
  else { state.adBlockPausedSites.push(host); toast(`Ad Blocker paused on ${host}`); }
  savePersisted();
  const tab = getTargetWebTab();
  if (tab) views.get(tab.id).webContents.reload();
  broadcastState(true);
});
ipcMain.handle("argon:addCustomBlockDomain", (_, domain) => {
  const clean = String(domain || "").trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
  if (!clean || !clean.includes(".")) return;
  if (!state.customBlockedDomains.includes(clean)) { state.customBlockedDomains.push(clean); savePersisted(); broadcastState(true); toast(`Blocking ${clean}`); }
});
ipcMain.handle("argon:removeCustomBlockDomain", (_, domain) => { state.customBlockedDomains = state.customBlockedDomains.filter(d => d !== domain); savePersisted(); broadcastState(true); });
ipcMain.handle("argon:clearBrowsingData", async () => {
  state.history = [];
  for (const sp of state.spaces) {
    const ses = session.fromPartition(sp.isolated ? `persist:argon-space-${sp.id}` : "persist:argon-shared");
    await ses.clearCache().catch(() => {}); await ses.clearStorageData().catch(() => {});
  }
  savePersisted(); broadcastState(true); toast("Cleared cookies, cache, storage & history");
});
ipcMain.handle("argon:installUBlock", (_, variant) => installChromeStoreExtension(variant === "classic" ? "cjpalhdlnbpafiamejdnhcphjbkeiagm" : "ddkjiahejlhfcafbddmgiahcphecmpfh"));

// Folders & Groups
ipcMain.handle("argon:addPinFolder", async (_, name, feedUrl) => {
  const f = { id: "pf_" + Date.now(), spaceId: state.currentSpace, name: String(name || "Folder").slice(0, 24), collapsed: false, feedUrl: feedUrl || "", feedItems: [] };
  state.pinFolders.push(f); savePersisted(); broadcastState(true);
  if (f.feedUrl) await refreshLiveFolder(f.id);
});
ipcMain.handle("argon:togglePinFolder", (_, id) => { const f = state.pinFolders.find(x => x.id === id); if (f) { f.collapsed = !f.collapsed; savePersisted(); broadcastState(true); } });
ipcMain.handle("argon:deletePinFolder", (_, id) => { state.pinFolders = state.pinFolders.filter(x => x.id !== id); state.tabs.forEach(t => { if (t.pinFolderId === id) t.pinFolderId = null; }); savePersisted(); broadcastState(true); });
ipcMain.handle("argon:refreshLiveFolder", (_, id) => refreshLiveFolder(id));
ipcMain.handle("argon:addTabGroup", (_, name, color, tabIds) => {
  const g = { id: "tg_" + Date.now(), spaceId: state.currentSpace, name: String(name || "Group").slice(0, 24), color: color || "#a1a1aa", collapsed: false };
  state.tabGroups.push(g);
  if (Array.isArray(tabIds)) tabIds.forEach(tid => { const t = state.tabs.find(x => x.id === tid); if (t) t.groupId = g.id; });
  savePersisted(); broadcastState(true);
});
ipcMain.handle("argon:toggleTabGroup", (_, id) => { const g = state.tabGroups.find(x => x.id === id); if (g) { g.collapsed = !g.collapsed; savePersisted(); broadcastState(true); } });
ipcMain.handle("argon:assignTabGroup", (_, tabId, groupId) => { const t = state.tabs.find(x => x.id === tabId); if (t) { t.groupId = groupId || null; broadcastState(true); } });

// Page Tools & PDF
ipcMain.handle("argon:suggest", (_, q) => fetchSuggestions(q));
function validSearchTemplate(value) {
  try { return typeof value === "string" && value.includes("%s") && new URL(value.replace("%s","test")).protocol === "https:"; } catch { return false; }
}
ipcMain.handle("argon:saveSearchConfig", (event, config) => {
  if (event.sender !== mainWin.webContents || !config || !Array.isArray(config.providers) || !Array.isArray(config.shortcuts)) return false;
  const valid = list => list.length <= 50 && list.every(x => x && typeof x.name === "string" && x.name.trim() && typeof x.kw === "string" && /^[a-z0-9_-]+$/i.test(x.kw) && validSearchTemplate(x.url)) && new Set(list.map(x => x.kw.toLowerCase())).size === list.length;
  if (!valid(config.providers) || !valid(config.shortcuts)) return false;
  state.settings.customProviders = config.providers; state.siteShortcuts = config.shortcuts;
  if (state.settings.searchEngine.startsWith("custom:") && !config.providers.some(x => "custom:"+x.kw === state.settings.searchEngine)) state.settings.searchEngine = "duckduckgo";
  savePersisted(); broadcastState(true); return true;
});
ipcMain.handle("argon:toggleReader", () => runReaderMode());
ipcMain.handle("argon:capturePage", () => captureActivePage());
ipcMain.handle("argon:zoom", (_, delta) => adjustZoom(delta));
ipcMain.handle("argon:resetSiteZoom", (_, host) => { if (typeof host !== "string") return; delete state.zoomFactors[host]; savePersisted(true); for (const t of state.tabs) { try { if (!t.isPrivate && new URL(t.url).hostname === host) { t.zoom = state.settings.defaultZoom; views.get(t.id)?.webContents.setZoomFactor(t.zoom); } } catch {} } broadcastState(true); });
ipcMain.handle("argon:translatePage", (_, always) => translateActivePage(always));
ipcMain.handle("argon:toggleDarkenPage", () => toggleDarkenActive());
ipcMain.handle("argon:startHideElement", () => startHideElement());
ipcMain.handle("argon:undoHideElement", () => undoHideElement());
ipcMain.handle("argon:togglePiP", () => togglePiP());
ipcMain.handle("argon:openDevTools", () => openDevTools());
ipcMain.handle("argon:findInPage", (_, text, opts) => { const t = getTargetWebTab(); if (t && text) views.get(t.id).webContents.findInPage(text, opts || {}); });
ipcMain.handle("argon:stopFind", () => { const t = getTargetWebTab(); if (t) views.get(t.id).webContents.stopFindInPage("clearSelection"); });
ipcMain.handle("argon:openPdfDialog", () => openPdfFileDialog());
ipcMain.handle("argon:loadPdfFile", (_, p) => loadPdfIntoViewer(p));
ipcMain.handle("argon:exportSanAiPdf", (_, htmlBody, title) => exportSanAiPdf(htmlBody, title));

// Bookmarks, History, Downloads, Extensions
ipcMain.handle("argon:toggleBookmark", () => toggleBookmarkForActive());
ipcMain.handle("argon:removeBookmark", (_, url) => { state.bookmarks = state.bookmarks.filter(b => b.url !== url); savePersisted(); broadcastState(true); });
ipcMain.handle("argon:clearHistory", (_, since = 0) => { state.history = state.history.filter(h => h.visitedAt < since); savePersisted(true); broadcastState(true); toast("History cleared"); });
ipcMain.handle("argon:removeHistory", (_, url) => { state.history = state.history.filter(h => h.url !== url); savePersisted(true); broadcastState(true); });
ipcMain.handle("argon:downloadAction", (event, id, action) => {
  if (event.sender !== mainWin.webContents) return;
  const d = state.downloads.find(x => x.id === id); if (!d) return;
  const item = downloadItems.get(id);
  const selected = state.tabs.find(t => t.id === state.activeTabId); if (!!selected?.isPrivate !== !!d.private) return;
  if (action === "pause" && item && !item.isPaused()) item.pause();
  if (action === "resume" && item && item.canResume()) item.resume();
  if (action === "cancel" && item) item.cancel();
  if (action === "retry" && !item && /^https?:\/\//i.test(d.url)) {
    const active = state.tabs.find(t => t.id === state.activeTabId);
    if (!!active?.isPrivate === !!d.private) session.fromPartition(getPartition(active?.spaceId || state.currentSpace, !!d.private)).downloadURL(d.url);
  }
  if (action === "open" && d.state === "completed" && d.savePath) shell.openPath(d.savePath);
  if (action === "reveal" && d.state === "completed" && d.savePath) shell.showItemInFolder(d.savePath);
  broadcastState(true);
});
ipcMain.handle("argon:clearDownloads", () => { const priv = !!state.tabs.find(t => t.id === state.activeTabId)?.isPrivate; state.downloads = state.downloads.filter(d => !!d.private !== priv || downloadItems.has(d.id)); savePersisted(true); broadcastState(true); });
ipcMain.handle("argon:openDownload", (_, p) => { if (p) shell.openPath(p); });
ipcMain.handle("argon:showDownload", (_, p) => { if (p) shell.showItemInFolder(p); });
ipcMain.handle("argon:openChromeWebStore", () => createTab("https://chromewebstore.google.com/", { active: true }));
ipcMain.handle("argon:installStoreExtension", (_, input) => installChromeStoreExtension(input));
ipcMain.handle("argon:loadExtension", async () => {
  const res = await dialog.showOpenDialog(mainWin, { properties: ["openDirectory"], title: "Select unpacked Chrome extension folder" });
  if (res.canceled || !res.filePaths.length) return;
  const dir = res.filePaths[0];
  if (!state.extensionPaths.includes(dir)) state.extensionPaths.push(dir);
  savePersisted(); await loadAllSavedExtensions(); toast("Loaded extension");
});
ipcMain.handle("argon:removeExtension", async (_, id) => {
  const ext = state.loadedExtensions.find(e => e.id === id);
  if (ext) { state.extensionPaths = state.extensionPaths.filter(p => p !== ext.path); savePersisted(); await loadAllSavedExtensions(); toast(`Removed ${ext.name}`); }
});

// Import & Sync
ipcMain.handle("argon:importBrowser", (_, browserId) => { const r = importChromiumBookmarks(browserId); toast(r.msg); return r; });
ipcMain.handle("argon:importHtmlBookmarks", () => importHtmlBookmarks());
ipcMain.handle("argon:exportHtmlBookmarks", () => exportHtmlBookmarks());
ipcMain.handle("argon:pickSyncFolder", async () => {
  const res = await dialog.showOpenDialog(mainWin, { properties: ["openDirectory"], title: "Choose Sync Folder" });
  if (res.canceled || !res.filePaths.length) return;
  state.settings.syncFolder = res.filePaths[0]; mergeFromSyncFolder(true); startSyncWatcher(); toast("Live Folder Sync connected");
});
ipcMain.handle("argon:syncNow", () => mergeFromSyncFolder(false));

ipcMain.handle("argon:pickWallImage", async () => {
  const res = await dialog.showOpenDialog(mainWin, { properties: ["openFile"], filters: [{ name: "Images & GIFs", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
  if (res.canceled || !res.filePaths.length) return null;
  try {
    const buf = fs.readFileSync(res.filePaths[0]);
    const ext = path.extname(res.filePaths[0]).slice(1).toLowerCase() || "png";
    const mime = ext === "jpg" ? "jpeg" : (ext === "gif" ? "gif" : ext);
    const dataUrl = `data:image/${mime};base64,${buf.toString("base64")}`;
    state.settings.newTabWallImage = dataUrl; state.settings.newTabWall = "image";
    savePersisted(); broadcastState(true); return dataUrl;
  } catch (e) { return null; }
});
ipcMain.handle("argon:siteStyle", async (event, url, css) => {
  if (event.sender !== mainWin?.webContents) return null;
  const tab = state.tabs.find(t => t.id === state.activeTabId);
  const origin = styleOrigin(url);
  if (!tab || tab.isPrivate || !origin || origin !== styleOrigin(tab.url)) return null;
  const existing = siteStyles.get(origin);
  if (css === undefined) return existing || "";
  if (typeof css !== "string" || css.length > 32768) return null;
  if (css.trim()) siteStyles.set(origin, css);
  else siteStyles.delete(origin);
  if (!savePersisted(true)) {
    if (existing === undefined) siteStyles.delete(origin);
    else siteStyles.set(origin, existing);
    return null;
  }
  await Promise.all(state.tabs.filter(t => !t.isPrivate && styleOrigin(t.url) === origin && views.has(t.id))
    .map(t => syncSiteStyle(t, views.get(t.id).webContents)));
  return css;
});

ipcMain.handle("argon:toggleKeepAwake", (_, host) => {
  if (!host) return;
  if (state.keepAwakeDomains.includes(host)) state.keepAwakeDomains = state.keepAwakeDomains.filter(d => d !== host);
  else state.keepAwakeDomains.push(host);
  savePersisted(); broadcastState(true);
});

// Updates
ipcMain.handle("argon:checkForUpdates", (event, silent) => { if (event.sender === mainWin?.webContents && event.senderFrame === event.sender.mainFrame) return checkForUpdates(!!silent); });
ipcMain.handle("argon:downloadUpdate", event => { if (event.sender === mainWin?.webContents && event.senderFrame === event.sender.mainFrame) return downloadUpdateExe(); });
ipcMain.handle("argon:dismissUpdate", () => { state.updateInfo.dismissed = true; broadcastState(true); });

function applySettingEffects(k, v) {
  if (k === "glass" || k === "theme" || k === "solidColor") applyWindowMaterial();
  if (k === "layout") hoverExpanded = false;
  if (k === "glanceTrigger") { for (const view of views.values()) view.webContents.send("argon:glanceTrigger", v); }
  if (k === "darkenLightPages") { for (const view of views.values()) view.webContents.send("argon:applyDarken", !!v); }
  if (k === "cosmeticAdBlock") { for (const view of views.values()) view.webContents.send("argon:applyCosmeticAds", !!v); }
  if (k === "killPageAnimations") { for (const view of views.values()) view.webContents.send("argon:applyKillAnimations", !!v); }
  if (k === "customScrollbar") { for (const [id, view] of views.entries()) syncScrollbarCssForView(id, view.webContents); }
}

ipcMain.handle("argon:saveSetting", (_, k, v) => {
  if (k === "defaultZoom" && !ZOOM_LEVELS.includes(v)) return;
  const previous = state.settings[k];
  state.settings[k] = v;
  if (!savePersisted()) {
    state.settings[k] = previous;
    throw new Error("Could not save local settings");
  }
  applySettingEffects(k, v); layoutViews(); broadcastState(true);
});
ipcMain.handle("argon:saveSettingsBatch", (_, patch) => {
  if (!patch || typeof patch !== "object") return;
  for (const [k, v] of Object.entries(patch)) { state.settings[k] = v; applySettingEffects(k, v); }
  savePersisted(); layoutViews(); broadcastState(true);
});
ipcMain.handle("argon:applyPreset", (_, preset) => {
  hoverExpanded = false;
  if (preset === "arc") Object.assign(state.settings, { layout: "sidebar", sidebarSide: "left", roundedCard: true, glass: "liquid", theme: "dark", solidColor: "", accentShade: "pure" });
  else if (preset === "clean") Object.assign(state.settings, { layout: "sidebar", sidebarSide: "left", roundedCard: true, glass: "translucent", theme: "dark", solidColor: "", accentShade: "pure" });
  else if (preset === "solid") Object.assign(state.settings, { layout: "sidebar", sidebarSide: "left", roundedCard: true, glass: "solid", theme: "dark", solidColor: "", accentShade: "pure" });
  else if (preset === "top") Object.assign(state.settings, { layout: "top", roundedCard: false, glass: "translucent" });
  savePersisted(); applyWindowMaterial(); layoutViews(); broadcastState(true);
});
ipcMain.handle("argon:setSidebarWidth", (_, w) => { state.settings.sidebarWidth = Math.max(180, Math.min(420, Number(w) || 244)); layoutViews(); });
ipcMain.handle("argon:setHoverExpand", (_, expanded) => { if (state.settings.layout !== "icons") return; hoverExpanded = !!expanded; layoutViews(); });
ipcMain.handle("argon:setOverlayOpen", (_, open) => { overlayOpen = !!open; layoutViews(); });
ipcMain.handle("argon:winControl", (_, cmd) => {
  if (!mainWin) return;
  if (cmd === "min") mainWin.minimize();
  else if (cmd === "max") mainWin.isMaximized() ? mainWin.unmaximize() : mainWin.maximize();
  else if (cmd === "close") mainWin.close();
  else if (cmd === "fullscreen") mainWin.setFullScreen(!mainWin.isFullScreen());
});

ipcMain.handle("argon:getPageConfig", (_, host) => ({
  glanceTrigger: state.settings.glanceTrigger,
  hiddenSelectors: state.hiddenSelectors[host] || [],
  darken: !!state.settings.darkenLightPages || !!state.darkenSites[host],
  cosmeticAdBlock: !!state.settings.adBlock && !!state.settings.cosmeticAdBlock && !state.adBlockPausedSites.includes(host),
  autoRejectCookies: !!state.settings.autoRejectCookies,
  killPageAnimations: !!state.settings.killPageAnimations,
  lazyLoadMedia: !!state.settings.lazyLoadMedia
}));

ipcMain.on("argon:glance", (_, url) => openGlance(url));
ipcMain.on("argon:swipeNavigate", (event, direction) => {
  const tab = tabForWebContentsId(event.sender.id);
  if (tab?.id !== state.activeTabId && tab?.id !== state.splitTabId) return;
  if (!tab || overlayOpen || glanceView) return;
  const history = event.sender.navigationHistory;
  if (direction === "back" && history.canGoBack()) history.goBack();
  if (direction === "forward" && history.canGoForward()) history.goForward();
});
ipcMain.on("argon:hideSelector", (event, { host, selector }) => {
  if (!host || !selector) return;
  if (!state.hiddenSelectors[host]) state.hiddenSelectors[host] = [];
  if (!state.hiddenSelectors[host].includes(selector)) state.hiddenSelectors[host].push(selector);
  savePersisted();
  event.sender.send("argon:applyHidden", state.hiddenSelectors[host]);
  toast(`Hidden element on ${host}`);
});
ipcMain.on("argon:progress", (event, pct) => {
  for (const [id, v] of views.entries()) {
    if (v.webContents === event.sender) {
      const t = state.tabs.find(x => x.id === id);
      if (t) { t.progress = pct; if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send("argon:progress", { id, pct }); }
      break;
    }
  }
});

app.whenReady().then(createMainWindow);
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
