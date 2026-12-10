# Contributor development report — Argon Dev 0.6.2-dev.1

Original developer: Jaimintrv21. This is Yatharth Patel's independent contribution, not an official Argon release.
Base: upstream/fork v0.6.2 tag, 0156771a7434adac8fa69402036f7ba0a24e8517.
The original repo and fork main are preserved. Do not push tags, open PRs, or publish releases without explicit authorization.

## Phase 3: functional fixes
- Reproduced a wizard state reset with a Node VM regression test: duplicate opening returns step 2 to step 1 on the unmodified tag. Candidate makes open idempotent, removes duplicate startup notification, guards early state, and acknowledges setting saves before advancing. Failed local writes now cause an IPC rejection rather than silently marking setup complete.
- Explicit no-drag styling on open modal controls addresses the native hit-testing hypothesis. The Windows 11 mouse-click failure itself remains unverified; source and VM results do not establish native success.
- Tab navigation into an internal page disposes the obsolete web view. Idle tab policy respects the Never setting even in low-RAM mode; automatic archiving excludes active, split, audible and keep-awake tabs. Manual sleep returns an accurate result.
- Do not infer that all identified bugs/security findings were fixed. Electron major 35 is unsupported, permission and IPC boundaries, extension/PDF limits, space isolation, recovery and other audit findings remain. No production browsing or release recommended until those are validated and addressed.

## Phase 4: resource improvements
- Unified disposal clears view references and CSS keys when transitioning to internal pages, closing, or sleeping tabs.
- Weak session tracking removes unnecessary strong references; not proof of Electron session destruction.
- Removed redundant periodic DOM scan: four selectors already appear in the dynamic CSS rule. Original network blocking, cosmetic selectors and YouTube handling preserved.
- No actual RAM, CPU, startup or Chrome/Edge comparison was measured. Existing V8 and renderer limits unchanged; no speculative tuning.

## Phase 5: independent packaging
- Application: Argon Dev; app ID: com.yatharth.argon.dev; executable: ArgonDev.
- User data: appData/Argon Dev; Chromium session data: appData/Argon Dev/sessions, set before loading state.
- Installer: dist/ArgonDev-Setup-0.6.2-dev.1.exe. NSIS shortcut/uninstall display name isolated. No automatic installer execution; updates point only to the contributor fork. Legacy publish helpers refuse operation; original release workflow guarded against running in this fork.
- Windows CI workflow uses read-only token, no persisted checkout credentials, npm ci, tests, build --publish never, SHA-256 and artifact upload; no release.
- Local npm ci reached Electron postinstall but timed out after 40 seconds; no installer exists from local run. Linux is not Windows; actual installation/uninstallation and UI validation outstanding. Installer is not signed in CI. Do not install on an important system without Windows validation.

## Test evidence
Linux Node 24.22.3. Original alpha suite 9/9 pass. New onboarding VM assertions, idle policy VM assertions, static isolation and cosmetic coverage checks pass. These tests exercise limited logic and configuration, not browser rendering/security as a whole.
Run npm test for all four supplemental test scripts. No real Windows 11 system, Electron binary, Wine, or visual desktop was available in the local environment.
Existing manual checklist remains; add:
- Test normal and maximized fresh first-run window at 100/125/150% scaling, each appearance and theme, full keyboard/mouse workflow; repeat Back/Continue/Skip rapidly; reopening wizard via settings, restart persistence.
- Simultaneously install official Argon in a disposable VM and Argon Dev; compare app IDs, shortcuts, uninstall entries, directories, cookies and extension stores; ensure uninstall of one does not affect the other. Do not import production profiles.
- Test page loads, downloads, bookmarks, PDF, glance, split, music, pinning, tab close/sleep/wake, session boundaries and ad filtering. Check active/split/audio/keep-awake guards.
- Dependency advisory inventory remains incomplete (timed out in audit); update supported engine on a distinct hardening branch.

## Phase 6: contribution preparation
Prepare independent changes against exact v0.6.2 commit: onboarding, tab lifecycle, and cosmetic scan optimization. Review branch diffs against that tag rather than the unrelated upstream main. Native Windows validation needed; do not open a PR until Yatharth explicitly authorizes it and appropriate verification is complete. Keep fork-specific naming, profile/update/publishing changes out of upstream PRs.
