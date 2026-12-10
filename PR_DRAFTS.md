# Proposed pull requests (DRAFTS ONLY — not submitted)

All candidates branch from exact v0.6.2 (0156771a7434adac8fa69402036f7ba0a24e8517). Their GitHub diffs are each one commit ahead, zero behind. Upstream main has unrelated history; ask the maintainer which branch/tag-derived base they want before submitting. Never submit or merge without Yatharth's explicit permission. Do not request review yet.

## 1 — Prevent duplicate onboarding reset and make preference saves reliable
Candidate: fix/onboarding-v0.6.2
Commit: 8a83492a723751a9f01b7e264e79421ccb84bc13
- Repro: unmodified renderer's duplicate open after step 2 resets progress to 1 (Node VM regression).
- Changes: idempotent open and early state guard, avoid duplicate startup notification, acknowledge setting saves, leave wizard open on failure, explicit no-drag styling for interactive modal controls.
- Verification: original alpha suite 9/9; onboarding regression passes. Windows native mouse failure has NOT been reproduced or verified fixed; test at 100/125/150% display scaling and all appearances before submission.
- No fork identity change.

## 2 — Respect idle-tab policy and dispose obsolete views
Candidate: fix/tab-lifecycle-v0.6.2
Commit: b3547e783ee4a111284d89639c06f843ad00b2a9
- Problem: "Never" could become three minutes in low-RAM mode; auto-close lacked keep-awake/split/audio protection; internal navigation could retain a detached view.
- Changes: effective sleep policy, shared cleanup, weak session tracking, accurate sleep message.
- Verification: original alpha 9/9 and node tests/lifecycle-test.js passed. Native memory reclamation, page state, sleep/wake and session behavior outstanding. No improvement percentage.

## 3 — Remove redundant periodic cosmetic ad DOM scan
Candidate: perf/cosmetic-scan-v0.6.2
Commit: 9e0e9dffeb4baa373f776567706a9a0add98f71e
- Problem: periodic scan duplicates four selectors in existing cosmetic CSS, causing repeated query and inline-style work.
- Changes: remove scanner; keep exact existing selectors and network/YouTube mechanisms.
- Verification: original alpha 9/9 and node tests/cosmetic-css-test.js passed. Dynamic adversarial inline styling, page compatibility and CPU measurement outstanding.

The independent Argon Dev app identity and installer workflow are intentionally excluded from these candidates. Security disclosures remain private; no claims of production readiness.
