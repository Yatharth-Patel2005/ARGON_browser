const { ipcRenderer } = require("electron");

function markPageEdited(event) {
  if (event.isTrusted && (event.target?.matches?.("input,textarea,select") || event.target?.isContentEditable)) {
    document.removeEventListener("input", markPageEdited, true);
    ipcRenderer.send("argon:pageEdited");
  }
}
document.addEventListener("input", markPageEdited, true);

let glanceTrigger = "shift";
let hideMode = false;
let hoverBox = null;
let hideBanner = null;

const AD_COSMETIC_CSS = `
  ins.adsbygoogle, .adsbygoogle, [id^="google_ads_iframe"], [id^="div-gpt-ad"],
  [data-ad-slot], [data-ad-client], [data-ad-unit], [data-ad-region],
  .ad-banner, .ad-container, .ad-wrapper, .ad-box, .ad-slot, .ads-container,
  .ad-leaderboard, .ad-sidebar, .ad-placeholder, .ad-overlay, .interstitial-ad, .popup-ad,
  .sponsored-content, .sponsored-post, .sponsored-link, [data-sponsored="true"],
  .taboola-widget, #taboola-below-article-thumbnails, [id^="taboola-"],
  .OUTBRAIN, [data-widget-id*="outbrain"], [class*="outbrain"],
  iframe[src*="doubleclick.net"], iframe[src*="googlesyndication.com"], iframe[src*="adnxs.com"],
  iframe[src*="amazon-adsystem.com"], iframe[src*="taboola.com"], iframe[src*="outbrain.com"],
  iframe[src*="criteo.com"], iframe[src*="pubmatic.com"], iframe[src*="rubiconproject.com"],
  iframe[src*="popads.net"], iframe[src*="propellerads.com"], iframe[src*="adsterra.com"],
  ytd-promoted-sparkles-web-renderer, ytd-display-ad-renderer, ytd-in-feed-ad-layout-renderer,
  ytd-banner-promo-renderer, ytd-ad-slot-renderer, ytd-action-companion-ad-renderer,
  ytd-merch-shelf-renderer, ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
  #player-ads, #masthead-ad, .ytp-ad-overlay-container, .ytp-ad-message-container,
  .ytp-ad-player-overlay, .ytp-ad-module, .ytp-ad-progress-list, .ytp-ad-text,
  shreddit-ad-post, [data-testid="ad-slot"], [data-testid="placementTracking"],
  [aria-label="Advertisement"], [aria-label="Sponsored"], #tads, #tadsb, .commercial-unit-desktop-top,
  .native-ad, .dfp-ad, .gpt-ad, .carbon-wrap, #carbonads, [class*="ad-unit"], [id*="ad_unit"] {
    display: none !important;
    visibility: hidden !important;
    height: 0 !important;
    min-height: 0 !important;
    pointer-events: none !important;
  }
`;

const KILL_ANIMATIONS_CSS = `
  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
`;

function setStyle(id, css) {
  let st = document.getElementById(id);
  if (!css) { if (st) st.remove(); return; }
  if (!st) {
    st = document.createElement("style");
    st.id = id;
    (document.head || document.documentElement).appendChild(st);
  }
  st.textContent = css;
}

function applyCosmeticAds(on) {
  setStyle("__argon_adblock_css", on ? AD_COSMETIC_CSS : "");
  if (on && /(^|\.)youtube\.com$/i.test(location.hostname)) initYouTubeExperience();
}

function applyKillAnimations(on) {
  setStyle("__argon_kill_anim_css", on ? KILL_ANIMATIONS_CSS : "");
}

function applyHidden(selectors) {
  const css = selectors && selectors.length ? selectors.map(s => `${s} { display: none !important; }`).join("\n") : "";
  setStyle("__argon_hide_css", css);
}

function applyDarken(on) {
  setStyle("__argon_darken_css", on ? `
    html { filter: invert(0.92) hue-rotate(180deg) !important; background: #111 !important; }
    img, video, picture, canvas, svg, iframe { filter: invert(1) hue-rotate(180deg) !important; }
  ` : "");
}

// Cosmetic CSS already covers the former periodic sweeper selectors, including
// dynamically inserted elements. Avoid a recurring document scan and inline styles.
// Automatic Cookie Consent Rejection (never clicks "Accept All")
let cookieHandled = false;
function startCookieConsentRejector() {
  if (cookieHandled) return;
  const KNOWN_REJECT_SELECTORS = [
    "#onetrust-reject-all-handler",
    ".onetrust-close-btn-handler.banner-close-button",
    "#CybotCookiebotDialogBodyButtonDecline",
    "#didomi-notice-disagree-button",
    ".qc-cmp2-summary-buttons button[mode='secondary']",
    "[data-testid='uc-deny-all-button']",
    ".cc-deny",
    ".cmplz-deny",
    ".klaro .cn-decline",
    "button[id*='reject' i]",
    "button[id*='decline' i]",
    "button[data-testid*='reject' i]"
  ];
  const REJECT_TEXT_RE = /^(reject all|decline all|reject non-essential|reject optional|only necessary|necessary cookies only|essential only|refuse all|deny all|continue without accepting)$/i;

  const tryReject = () => {
    if (cookieHandled) return true;
    for (const sel of KNOWN_REJECT_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) {
        btn.click();
        cookieHandled = true;
        return true;
      }
    }
    const candidates = document.querySelectorAll("button, [role='button'], a.btn, a.button");
    for (const el of candidates) {
      if (!el.offsetParent) continue;
      const txt = (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ");
      if (txt.length >= 6 && txt.length <= 36 && REJECT_TEXT_RE.test(txt)) {
        el.click();
        cookieHandled = true;
        return true;
      }
    }
    return false;
  };

  let attempts = 0;
  const timer = setInterval(() => {
    attempts++;
    if (tryReject() || attempts >= 8) clearInterval(timer);
  }, 900);
}

// Smooth YouTube Startup & Safe Ad Handling (preserves controls, audio & fullscreen)
let ytInitialized = false;
function initYouTubeExperience() {
  if (ytInitialized) return;
  ytInitialized = true;

  // Preconnect critical media origins for faster video startup
  const addPreconnect = (href) => {
    if (!document.head || document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return;
    const l = document.createElement("link");
    l.rel = "preconnect";
    l.href = href;
    l.crossOrigin = "anonymous";
    document.head.appendChild(l);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      addPreconnect("https://i.ytimg.com");
      addPreconnect("https://yt3.ggpht.com");
    }, { once: true });
  } else {
    addPreconnect("https://i.ytimg.com");
    addPreconnect("https://yt3.ggpht.com");
  }

  let savedMuted = null;
  let savedRate = null;

  const handlePlayerState = () => {
    const player = document.querySelector(".html5-video-player");
    if (!player) return;
    const isAd = player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting");
    const video = player.querySelector("video");

    // Click skip button immediately as soon as available
    const skipBtn = document.querySelector(
      ".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button__text, button.ytp-ad-overlay-close-button"
    );
    if (skipBtn) skipBtn.click();

    if (isAd && video) {
      if (savedMuted === null) savedMuted = video.muted;
      if (savedRate === null) savedRate = video.playbackRate || 1;
      video.muted = true;
      if (isFinite(video.duration) && video.duration > 0 && video.duration < 120) {
        try { video.playbackRate = 8; } catch (e) {}
      }
    } else if (!isAd && video && (savedMuted !== null || savedRate !== null)) {
      // Restore user's exact audio & playback rate immediately once ad finishes
      if (savedMuted !== null) { video.muted = savedMuted; savedMuted = null; }
      if (savedRate !== null) { video.playbackRate = savedRate; savedRate = null; }
    }
  };

  // Observe player class changes + check lightly only while on YouTube
  const attachObserver = () => {
    const player = document.querySelector(".html5-video-player");
    if (!player) return false;
    const obs = new MutationObserver(handlePlayerState);
    obs.observe(player, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
    handlePlayerState();
    return true;
  };

  if (!attachObserver()) {
    const waitTimer = setInterval(() => {
      if (attachObserver()) clearInterval(waitTimer);
    }, 600);
  }
  setInterval(handlePlayerState, 400);
}

function enableLazyMedia() {
  const markLazy = (root) => {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll("img:not([loading])").forEach(img => {
      img.setAttribute("loading", "lazy");
      img.setAttribute("decoding", "async");
    });
    root.querySelectorAll("iframe:not([loading])").forEach(fr => {
      fr.setAttribute("loading", "lazy");
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => markLazy(document), { once: true });
  } else {
    markLazy(document);
  }
  const obs = new MutationObserver(muts => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.tagName === "IMG" && !n.hasAttribute("loading")) {
          n.setAttribute("loading", "lazy"); n.setAttribute("decoding", "async");
        } else if (n.tagName === "IFRAME" && !n.hasAttribute("loading")) {
          n.setAttribute("loading", "lazy");
        } else if (n.querySelectorAll) {
          markLazy(n);
        }
      }
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
}

ipcRenderer.invoke("argon:getPageConfig", location.hostname).then(cfg => {
  if (!cfg) return;
  if (cfg.glanceTrigger) glanceTrigger = cfg.glanceTrigger;
  if (cfg.hiddenSelectors && cfg.hiddenSelectors.length) applyHidden(cfg.hiddenSelectors);
  if (cfg.darken) applyDarken(true);
  if (cfg.cosmeticAdBlock) applyCosmeticAds(true);
  if (cfg.autoRejectCookies) startCookieConsentRejector();
  if (cfg.killPageAnimations) applyKillAnimations(true);
  if (cfg.lazyLoadMedia) enableLazyMedia();
}).catch(() => {});

ipcRenderer.on("argon:glanceTrigger", (_, t) => { glanceTrigger = t; });
ipcRenderer.on("argon:applyHidden", (_, sels) => applyHidden(sels));
ipcRenderer.on("argon:applyDarken", (_, on) => applyDarken(on));
ipcRenderer.on("argon:applyCosmeticAds", (_, on) => applyCosmeticAds(on));
ipcRenderer.on("argon:applyKillAnimations", (_, on) => applyKillAnimations(on));
ipcRenderer.on("argon:startHideMode", () => startHidePicker());

function cssSelectorFor(el) {
  if (!el || el === document.body || el === document.documentElement) return null;
  if (el.id) return "#" + CSS.escape(el.id);
  const parts = [];
  let cur = el;
  while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 4) {
    let seg = cur.tagName.toLowerCase();
    if (cur.classList && cur.classList.length) {
      seg += "." + [...cur.classList].slice(0, 2).map(c => CSS.escape(c)).join(".");
    }
    parts.unshift(seg);
    cur = cur.parentElement;
  }
  return parts.join(" > ");
}

function startHidePicker() {
  if (hideMode) return;
  hideMode = true;
  hoverBox = document.createElement("div");
  hoverBox.style.cssText = "position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #ffffff;background:rgba(255,255,255,.16);border-radius:4px;box-shadow:0 0 0 1px rgba(0,0,0,.6);";
  document.documentElement.appendChild(hoverBox);

  hideBanner = document.createElement("div");
  hideBanner.textContent = "Argon Hide Anything: Click any element to hide permanently · Press Esc to cancel";
  hideBanner.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#111113;color:#ffffff;border:1px solid rgba(255,255,255,.22);padding:8px 16px;border-radius:999px;font:12.5px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);pointer-events:none;";
  document.documentElement.appendChild(hideBanner);

  const onMove = e => {
    if (!hideMode) return;
    const t = document.elementFromPoint(e.clientX, e.clientY);
    if (!t || t === hoverBox || t === hideBanner) return;
    const r = t.getBoundingClientRect();
    hoverBox.style.left = r.left + "px";
    hoverBox.style.top = r.top + "px";
    hoverBox.style.width = r.width + "px";
    hoverBox.style.height = r.height + "px";
  };
  const cleanup = () => {
    hideMode = false;
    if (hoverBox) { hoverBox.remove(); hoverBox = null; }
    if (hideBanner) { hideBanner.remove(); hideBanner = null; }
    window.removeEventListener("mousemove", onMove, true);
    window.removeEventListener("click", onClick, true);
    window.removeEventListener("keydown", onKey, true);
  };
  const onClick = e => {
    if (!hideMode) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const sel = cssSelectorFor(e.target);
    cleanup();
    if (sel) ipcRenderer.send("argon:hideSelector", { host: location.hostname, selector: sel });
  };
  const onKey = e => { if (e.key === "Escape") cleanup(); };
  window.addEventListener("mousemove", onMove, true);
  window.addEventListener("click", onClick, true);
  window.addEventListener("keydown", onKey, true);
}

// Glance (Peek)
function findAnchor(e) {
  const path = e.composedPath ? e.composedPath() : [e.target];
  for (const node of path) {
    if (node && node.tagName === "A" && node.href) return node;
    if (node && node.closest) {
      const a = node.closest("a[href]");
      if (a) return a;
    }
  }
  return null;
}

window.addEventListener("click", (e) => {
  if (hideMode || glanceTrigger === "off" || e.button !== 0) return;
  const match = glanceTrigger === "shift" ? (e.shiftKey && !e.altKey) : (e.altKey && !e.shiftKey);
  if (!match) return;
  const a = findAnchor(e);
  if (!a || !/^https?:/i.test(a.href)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  ipcRenderer.send("argon:glance", a.href);
}, true);

// Reading progress
let tick = 0;
window.addEventListener("scroll", () => {
  if (tick) return;
  tick = setTimeout(() => {
    tick = 0;
    const el = document.scrollingElement;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((100 * el.scrollTop) / max))) : 0;
    ipcRenderer.send("argon:progress", pct);
  }, 160);
}, { passive: true });

// Precision touchpads commonly emit many small wheel deltas per gesture.
let swipeDistance = 0;
let swipeLatched = false;
let lastSwipeEvent = 0;
window.addEventListener("wheel", event => {
  if (event.ctrlKey || event.shiftKey || event.defaultPrevented ||
      Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.6) return;
  const now = performance.now();
  if (now - lastSwipeEvent > 250) { swipeDistance = 0; swipeLatched = false; }
  lastSwipeEvent = now;
  if (swipeLatched) return;
  for (const el of event.composedPath()) {
    if (!(el instanceof Element) || el.scrollWidth <= el.clientWidth + 1) continue;
    if (el === document.scrollingElement || /auto|scroll/.test(getComputedStyle(el).overflowX)) return;
  }
  if (Math.sign(swipeDistance) !== Math.sign(event.deltaX)) swipeDistance = 0;
  swipeDistance += event.deltaX * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerWidth : 1);
  if (Math.abs(swipeDistance) >= 120) {
    swipeLatched = true;
    ipcRenderer.send("argon:swipeNavigate", swipeDistance < 0 ? "back" : "forward");
  }
}, { passive: true });
