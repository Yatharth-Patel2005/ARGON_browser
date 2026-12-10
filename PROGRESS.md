# Argon Dev progress

Validation branch: fix/private-session-hardening. Base: dev/v0.6.2 at 2f3ee70, plus the private child-tab fix published as 806dfab.

- Browser commands stay in the active tab’s privacy mode. Private tabs skip automatic translation and the persisted ad-block total. Private download files still remain on disk if saved.
- A crashed website renderer is removed. Reselecting the tab recreates its view.
- Context menus release native page-view hit testing while open. Website zoom uses standard steps, including 125%, and accepts a configurable default. Ctrl+0 sets 100%.
- The Windows packaging and runtime icon use a multi-size ICO based on the existing icon. The development package is 0.6.2-dev.2. Windows CI generates a checksum for the build.
- Electron and electron-builder were updated. Dependency audit still reports 1 high and 11 moderate entries. Permission prompts, certificate policy, extension boundaries and full session isolation need review.

## Pending validation

Run Windows 11 validation for permissions, typed and palette searches, private tabs and downloads, menu input across layouts, closed-tab restoration, zoom persistence, ChatGPT interactions, renderer recovery and freezes, and taskbar icon behavior. Compare fresh and in-place installer upgrades and verify existing Argon Dev data survives. The development installer is unsigned.

Compare Windows startup time, CPU and memory on the same hardware before drawing performance conclusions. Review the existing draft PRs before proposing upstream changes. The sidebar appearance, blocking improvements, profiles and session restoration, and advanced ecosystem work remain on the roadmap.
