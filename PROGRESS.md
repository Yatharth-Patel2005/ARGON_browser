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

## Sidebar and workflow branch

`feat/sidebar-workflows` refines the three existing sidebar appearances. Windows desktop sampling uses native acrylic in both clear modes, with separate sidebar tints and highlights. The solid mode uses an opaque surface. Desktop blending, light/dark readability, folded rail and the right sidebar still need visual testing on Windows.

Custom CSS is editable in Page Tools or through the address bar command. It is saved locally per HTTP(S) origin and applies to regular tabs only. To remove it, save the editor empty.

Network filters resolve request tabs by web-contents ID. The existing per-site Shield pause now also covers popup filtering. This change has no measured performance result or new filter-list coverage. Profiles, automatic closing and the advanced integrations are pending.

## Local profiles and tracking protection

Page Tools → Browser profiles switches among Personal, Work and School by restarting the app. Personal retains the existing user-data directory. Work and School have separate application and Chromium storage. A normal shortcut launch opens Personal. Profile switching closes tabs. Native switching, sign-in isolation and packaged behavior still need interactive testing.

Auto-close already exists in Performance settings as Never, 12 hours, 24 hours or 7 days. Cross-origin tracking ping blocking is optional and follows site Shield exceptions.

## Advanced integration dependencies

- Passkeys and biometrics need a verified WebAuthn flow with a Windows Hello authenticator, a secure relying-party origin, user consent and cancellation tests.
- Native password management needs a supported credential provider with origin-bound autofill and user-mediated access. OS encryption of a password file alone does not supply that integration.
- Encrypted sync and handoff need device enrollment, authenticated key exchange, recovery and revocation, and a transport for encrypted records. Current folder sync is plaintext. Never include private tabs or credentials in handoff.
- Coding-agent integration requires selecting a provider and authentication method, a scoped workspace and user control over edits and command execution.
