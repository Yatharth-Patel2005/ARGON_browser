# Argon Dev `0.6.2-dev.1`

**Independent contributor development build** of Argon Browser by Jaimintrv21. Not an official release. Original source, credit and license notices retained. See [CONTRIBUTION_REPORT.md](CONTRIBUTION_REPORT.md) for verification status.

**Ultra-low-RAM standalone Chromium browser for Windows 11 with three sidebar appearance modes (Liquid Glass, Clean Translucent, Solid Color), comprehensive Ad & Cookie Consent Blocker, smooth YouTube ad handling, built-in PDF Viewer, and automatic GitHub Release updates.**

> **Repository:** [github.com/Jaimintrv21/ARGON_browser](https://github.com/Jaimintrv21/ARGON_browser) · **Releases:** [Download `Argon-Setup-0.6.2.exe`](https://github.com/Jaimintrv21/ARGON_browser/releases) · **Zero Registry Edits & Zero Telemetry**

---

## Sidebar Appearance Modes (`v0.6.2`)

![Argon Sidebar Modes — Liquid Glass, Clean Translucent, Solid Color](docs/screenshots/argon-sidebar-modes.png)

* **Liquid Glass:** Apple-inspired glassmorphism with live wallpaper transparency, soft glossy reflections, specular glass rims, and layered card depth.
* **Clean Translucent:** Minimal translucent sidebar with subtle blur and zero heavy gradients.
* **Solid Color:** Fully opaque dark or light sidebar surface matching your chosen theme.

---

## Key Features
* **Comprehensive Ad Blocker & Privacy Protection:** Pre-load network blocking across 220+ ad, tracker, pop-under, and redirect domains; cosmetic CSS ad hiding; automatic rejection of non-essential cookie popups; third-party tracking cookie blocking; URL parameter stripping (`utm_*`, `fbclid`, `gclid`); and HTTPS-First mode.
* **Smooth YouTube Experience:** Preconnects media origins for fast video startup and automatically skips skippable ads while preserving user volume, mute state, playback controls, and fullscreen.
* **Built-in PDF Viewer + SAN AI Font Converter (`Ctrl+O`):** Native PDF viewing with Zoom, Rotate, Dark/Invert mode, Print, and **SAN AI Font** typography reflow + export.
* **Spaces, Profile-wise Pins, Glance & Split View:** Cookie-isolated Spaces, profile-wise/global pins with unread badges, `Shift+Click` Glance peek panel, and `Alt+S` Split View.
* **Ultra-Low RAM Engine:** Max 4 renderer processes, `192 MB` V8 heap cap, lazy-loaded webpage images/iframes, idle tab sleeping, and one-click **Free RAM Now**.

## Quick Start
* **Run locally:** `npm ci && npm start` (use a disposable Windows test environment).
* **Run Alpha Tests:** Double-click `test-alpha.bat` (or `npm test`).
* **Build `.exe`:** Double-click `build-exe.bat` → outputs `dist/ArgonDev-Setup-0.6.2-dev.1.exe`.
* **Build validation:** the fork-only Windows workflow uploads a temporary artifact, not a release. Legacy publish helpers are disabled.
