# Performance comparison protocol (not executed)

Use a disposable Windows 11 VM or same physical Windows 11 machine under a fixed power plan. Record OS build, RAM, CPU, GPU, display scaling, browser builds, adblock configuration and network. Compare original Argon v0.6.2, Argon Dev, Chrome and Edge using disposable profiles; never open real browsing profiles. Use isolated VM snapshots if a browser cannot guarantee profile separation.

Use fixed local test pages (static page, JS workload, image-heavy page, video fixture and PDF) and separately fixed real sites. Run equal workloads, no extensions unless measuring default experience separately. Run at least five trials per condition in randomized order; capture median and min/max.

| Workload | Metric | Original Argon | Argon Dev | Chrome | Edge |
|---|---|---|---|---|---|
| Cold/warm launch | ms to usable UI | Not run | Not run | Not run | Not run |
| 1, 5, 10, 20 tabs | process-tree private working set (MB) | Not run | Not run | Not run | Not run |
| 5 min foreground idle | mean CPU % normalized to cores | Not run | Not run | Not run | Not run |
| 10 min background idle | memory, CPU, renderer count | Not run | Not run | Not run | Not run |
| Sleeping tab wake | ms to usable page; state retained | Not run | Not run | Not run | Not run |
| 50 tab open/close cycles | retained memory and process counts | Not run | Not run | Not run | Not run |
| Video and PDF, split | playback stability and CPU | Not run | Not run | Not run | Not run |

Use Windows Performance Monitor or process explorer for aggregate private working set, CPU time, process tree. Separate GPU memory and do not compare shared working-set sums with private bytes. Observe actual interaction correctness, resource profiles before/after and data loss. No fabricated results.
