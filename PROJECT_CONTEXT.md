# Argon Browser contribution context

Last updated: 2026-12-10 (IST)

## Repository isolation
- Upstream (read-only): https://github.com/Jaimintrv21/ARGON_browser
- Contributor fork (only permitted write target): https://github.com/Yatharth-Patel2005/ARGON_browser
- Default branch: main — keep as an unmodified upstream baseline.
- Working branch: development — all contributor changes begin here; use focused branches off the appropriate baseline for independent fixes.
- Initial baseline: 3b163779bb3cbdebe3caa8d56abe6edb845b069f (fork main and upstream main verified identical when created).
- Original developer: Jaimintrv21. Preserve source structure, functionality, license notices and attribution. README describes MIT for Argon and Apache-2.0 for bundled icons; verify licensing metadata before distributing, without changing it unilaterally.

## Working rules
- Never push to, edit, delete from, or publish releases in upstream. Never open or merge any PR without Yatharth's explicit permission.
- When cloning, clone only the fork; verify origin is the fork before any write. If adding an upstream remote, make it fetch-only and explicitly disable its push URL. Never run legacy publish scripts or tag-triggered release workflows until their targets and behavior are reviewed.
- Do not run a modified browser against an existing Argon profile. Before runtime testing, establish a separate application identity, user-data path and safe installer identity; use clean disposable test profiles, never production credentials.
- Preserve features and design; prioritize security, stability, performance and code quality. Keep focused commits and documented evidence.
- Do not publish unverified or sensitive vulnerability details in this public fork; keep sensitive findings private until coordinated disclosure.
- No claims of fixes or performance gains without reproducible tests. Record OS, versions, workload, measurement method and limitations.
- Work one phase at a time. Stop after each phase and wait for approval. Minimize repeated scans/builds; escalate complex blockers.

## Phase roadmap
1. Independent fork and development branch (setup).
2. Read-only technical audit: map architecture, dependencies and engine; severity-ranked findings; inspect resource handling; establish available test/benchmark capabilities.
3. Reproduce v0.6.2 Windows 11 onboarding issue, identify root cause, then implement verified focused fixes; investigate regressions.
4. Optimize only evidence-backed bottlenecks; compare equivalent workloads against Chrome, Edge and original Argon, documenting unperformed benchmarks.
5. Independent Windows installer, app identity and user-data isolation; test existing/new features and report gaps.
6. Changelog, technical contribution report and individual PR-ready branches; no submission without approval.

## Phase 2 audit baseline decision
- Development still contains v0.6.0 application source. Fork and upstream v0.6.2 tag match at 0156771a7434adac8fa69402036f7ba0a24e8517; comparison found no common ancestor with initial baseline. Use a dedicated v0.6.2-based branch for release-specific work only after Phase 3 approval; do not rewrite history.
- AUDIT_SUMMARY.md records public-safe findings; private audit report provides detailed evidence and test plan. No runtime results are claimed. Establish independent identity and disposable profile before launching any build.

## Session handoff
Read PROGRESS.md first before continuing. Do not skip phase approval gates.
