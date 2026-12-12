# Why `pnpm check` feels slow (measured 2026-12-11)

**In short.** One `pnpm check` takes 4.5 to 6 minutes. The hours go to the queue in front of it. Since 10:00 the heavy lock has been busy back to back, about 9 checks an hour. Sessions waited 25 min, 1.5 h and 2.5 h for it. Each change paid for 2 to 4 checks.

So the large gains come from:
- running fewer checks;
- serving the queue in order of arrival;
- shortening the check's critical path.

Running checks in parallel does not help while memory stays where it is. One check peaks at about 4.8 GB, and today the machine has about 6.5 GB free with the sessions open.

## How it was measured

- **Two measured runs** under the heavy lock, in a fresh worktree at `53d5e7b8` (staging), with `NODE_OPTIONS=--max-old-space-size=6144`:
  - every step timed;
  - the memory of every node process from the worktree sampled every 2 s.
- **The shared turbo cache.** Turbo 2.11 shares one cache across all worktrees (`C:\software\personal\app-fut\.turbo\cache`, 7.7 GB). Each entry records:
  - its task, read from the log file it keeps;
  - its duration;
  - its write time.

  That gives every task that missed the cache since 2026-12-10. The runs since 10:00 on 2026-12-11 were rebuilt from the write times.
- **Four sessions answered:** C25.2, C25.3, C25.6 and C24.15. They gave their waits and what they ran under the lock.

## Where the time goes in one check

`pnpm check` is `pnpm lint && turbo run build typecheck && pnpm test:money-trust`. The three parts run one after the other.

| Step | Cold | Warm (nothing changed) | Peak memory |
|---|---|---|---|
| `pnpm install` (new worktree or lockfile change only) | 42 s | - | small |
| `eslint .` (type-aware, whole repo, no cache) | **166 s** | 166 s (no cache) | **4.8 GB** (one process) |
| `turbo run build typecheck`, the order before this change | at least 147 s of tasks (history: about 150-200 s, `check.log` 2m20) | 1 s | about 2.3 GB |
| `turbo run build typecheck`, the new order (below) | 109 s of tasks + about 60 s of tail | 1 s | 4.1 GB |
| `pnpm test:money-trust` | 5 s | 5 s | 0.7 GB |

Turbo's tasks:
- **Median of 165 runs since 2026-12-10:**
  - `web:build` 88 s (p90 136 s);
  - `web:typecheck` 66 s (p90 103 s);
  - `mocks:typecheck` 17 s, `api:typecheck` 14 s, `domain:typecheck` 11 s, `api-client:typecheck` 7 s, `api:build` 2 s, `i18n:typecheck` 2 s.
- **Critical path.** Before this change it was `web:build` then `web:typecheck`, in series. `turbo.json` had `typecheck` depend on `build` in the same package. Now `web:typecheck` starts after the packages' type-checks (+32 s), beside the build.
- **The cache does hit, across worktrees too.** A run with nothing changed takes 1 s. But nearly every check changes something under `apps/web` or `packages/domain`, so `web:build` and `web:typecheck` miss almost every time: 165 misses in 43 h.
- **About 60 s tail.** After its last task, turbo stayed alive about 60 s doing nothing visible (53 MB, no child process). A run with only type-checks had no such tail. The likely cause is the cache write of the web build's outputs: 2,445 files, `.output` 35 MB plus `.source-maps` 41 MB. `.source-maps/**` joined the cached outputs today (C24.18). This is not proven yet: one run with `--cache=local:r` (read only) would settle it.

Lint:
- **Rule time.** The type-aware rules take about 120 s of the 166.
  - `no-deprecated` is reported at 50 s, `no-unsafe-*` at about 45 s and `no-misused-promises` at 11 s.
  - The first rule to ask for types pays for building the type programs, so these figures overstate what turning a rule off would save.
- **Split by package** into separate processes:

  | Part | Time | Peak memory |
  |---|---|---|
  | `apps/web` | 143 s | 3.4 GB |
  | `apps/api` | 14 s | 1.1 GB |
  | `packages` | 34 s | 2.3 GB |

  One process for the whole repo holds every package's program at once, hence the 4.8 GB.
- **ESLint's own `--cache`** cuts a repeat to 6 s. It is not safe with type-aware rules: a type change in `@repo/domain` does not re-lint the files that use it.
- **`eslint --concurrency=4` is dangerous here:**
  - It took 118 s, a peak of 9.7 GB, and free memory fell to 105 MB.
  - Each worker builds its own programs.
  - Never use it on this machine.

## Waiting versus working

- **The lock was saturated.** The turbo runs since 10:00 sit back to back:
  - 101 runs in 11.4 h, each about 2.5-3 min;
  - the gap between two runs was about 2.5-3 min, which is the next check's lint plus the handover.

  The lock was almost never free.
- **The work per hold is about 5.5 min:** lint 2.8, turbo 2.5, tests and handover. Sessions agree: 4.5-5.5 min per check.
- **The waits, as the sessions reported them:**

  | Session | Wait for the lock |
  |---|---|
  | C25.2 | 25 min |
  | C25.6 | 1 h 32 min, and about 1.5 h for an earlier one |
  | C24.15 | 2.5 h, then near zero once the coordinator reserved its turn |
  | C25.3 | 0-10 min, once more than 10 min |

  Waiting was 80-95% of a session's turnaround.
- **The FIFO queue, first evening.** This study's last run arrived third in the new queue at 23:24 and took the lock at 00:09, 44 min later. The holds in front of it lasted about 22, 17 and 5.5 min, because those sessions ran `generate` plus one or two checks per hold.
- **There was no queue.** Whoever polled first got the lock: a 15 s poller beat a 60 s poller every time, so some sessions starved. Each handover left the lock idle for half a poll on average.
- **Repeated checks:**
  - **Per change:** each one got 2 to 4 full checks.
    - the branch's check;
    - one more for every re-merge of staging (C24.15 re-merged 4 times, 2 with conflicts; C25.3 checked twice per branch);
    - then the coordinator's check of staging after the merge.
  - **Per hold:** some sessions held the lock for 3 heavy steps in a row: `generate`, then a check on two branches.
  - **Before/after builds:** measurements added two `vite build`s of about 1-2 min each.
  - **`api-client generate` exits 1:** it runs the parked `openapi.test.ts`, which fails on a path count, though it does write the file. Sessions then re-run it or worry about it.

## Memory

- **The machine:**
  - 24 GB and 16 logical CPUs;
  - about 11 Claude sessions open, with node holding about 2.2 GB (dev servers);
  - free memory moved between 3.2 and 8.8 GB during the runs.
- **One full check peaks at 4.8 GB** in its lint. The turbo phase reaches 4.1 GB, with the web build and the web type-check now overlapping. Lint and turbo never run at the same time, so the check's peak stays 4.8 GB.
- **The lint ramps up slowly:** 1 GB at 20 s, 3.4 GB at 70 s, 4.8 GB near its end at about 160 s.
  - A check 90 s in may still be at 1 GB, for example during `pnpm install`.
  - So "free memory 90 s after it started" undercounts what it will take by up to about 4 GB.
- **Two full checks at once** need 2 × 4.8 GB plus a reserve. With today's 6.5 GB free that does not fit. It would fit with about 13 GB free: fewer sessions open, or idle dev servers stopped.

## The slot rules now in `heavy-lock.sh`

The script is in the notes folder, beside the lock folders.
- **Order:** the queue is FIFO. Each waiter keeps a ticket alive every 5 s; a ticket untouched for 3 min is dropped. Only the head of the queue takes a slot.
- **The first slot:** taken as soon as no slot is held. The command then waits for 4 GB free before it starts.
- **Another slot (at most 3):** only when every held slot was taken at least 90 s ago, and free memory covers:
  - the newcomer's peak;
  - a 3 GB reserve;
  - what each holder has still to grow: its declared peak minus the private memory its own process tree holds now. The tree is found from the Windows pid the script records in `owner.txt`.
  - Private commit is used, not the working set, because Windows memory compression hides part of the working set.
  - A holder from the old mkdir loop is unknown, so it counts as owing its whole peak, as does any number the script cannot read.
- **Why not just "free memory 90 s after the last take":** a check 90 s in may still be in `pnpm install` at about 1 GB, with about 4 GB still to come. Charging each holder for what it has still to grow covers that. The 90 s wait is kept as well.
- **The numbers:**
  - The peak is 5,120 MB by default: the measured 4.8 GB plus a margin. It can be lowered per command with `HEAVY_PEAK_MB`, but only for a command measured lower.
  - The reserve is 3 GB, as the coordinator asked.
- **What it means today:** a second slot opens only when free memory is at least 8.2 GB and the first check has nearly reached its peak. That will be rare at today's memory, as intended. The gain has to come from fewer and lighter checks.
- **Compatibility:** the script uses the same folders (`heavy-lock`, `heavy-lock-2`, `heavy-lock-3`) and writes `owner.txt`, so the old mkdir loop keeps working beside it. Order is strict only once every session uses the script.
- **Safety:**
  - A slot older than 45 minutes is stale and taken over.
  - A run releases only the slot it took itself, matched by its own pid. A holder whose slot was taken over as stale leaves the new holder's slot alone.
  - The only way in is `run`, which also waits for 4 GB free before starting.
  - The script never stops or kills any process.

The tests ran on the final file, in a scratch copy. They covered:
- **Order:** arrival order for three waiters, including with a holder on the old loop; a dead ticket dropped.
- **A holder's memory, counted** (it held 1,576 MB):
  - With its declared peak set so the newcomer needs free memory − 800 MB, the second slot opened.
  - With the same peak and the holder unknown, it needed free memory + 736 MB and stayed shut.
- **Holders that must block:** a holder on the old loop owes 5,120 MB and blocks; a holder younger than 90 s blocks; three slots held blocks.
- **Takeover and release:** a stale slot is taken over, and its old holder's exit leaves the new holder's slot in place.

How a session takes it. Run this in the background, from the root of its own worktree:

```bash
bash "C:/Users/Leona/AppData/Local/Claude-Data/claude_pzs8sxrjxfjjc/side-session-notes/local_80033a1b-ebda-471c-8895-156112d5ae5e/heavy-lock.sh" run "<session>: pnpm check" -- env NODE_OPTIONS=--max-old-space-size=6144 pnpm check > check.log 2>&1
```

`bash .../heavy-lock.sh status` shows the slots and the queue.

## Changes, by expected gain

| # | Change | Gain | Risk | State |
|---|---|---|---|---|
| 1 | No new branch check after a re-merge of staging without conflicts; no check for a docs-only change. The staging check stays the gate. | Roughly halves the checks: 2-4 per change becomes about 1.5. The waits shrink in proportion, since the queue is saturated. | Low: the staging check catches what a clean merge breaks. | Approved by the coordinator |
| 2 | FIFO queue for the lock (`heavy-lock.sh`) | No more starvation: a wait is bounded by queue length × about 5.5 min. Handover in 5 s, not half a 60 s poll. | Low; mixed with the old loop until everyone has switched. | Done |
| 3 | `turbo.json`: `typecheck` no longer depends on `build` | 109 s of turbo tasks cold instead of at least 147 s (the same run's `web:build` 90 s + `web:typecheck` 57 s in series), so about 40-55 s per check that rebuilds the web app. Not A/B-timed as whole checks. The peak is unchanged (4.1 GB, under lint's 4.8). | See the proof below. | Done on this branch (`b700bb2b`) |
| 4 | Find the turbo tail of about 60 s (try `--cache=local:r`, or `.source-maps/**` out of the cached outputs). One try with `local:r` was inconclusive: the probe's type-check failed and cancelled the build, so nothing was left to write. | Up to about 60 s per check | Low | Proposed |
| 4b | `git diff --exit-code -- apps/web/src/routeTree.gen.ts` after the build in `pnpm check` | Catches a route tree left stale in git, which neither order catches reliably today | Low | Proposed |
| 5 | Lint by package as a turbo task, cached, the root config a global input | A web-only branch stops re-linting `packages` and the API (about 50 s). A re-merge that leaves a package unchanged replays its lint from cache. Peak 3.4 GB instead of 4.8. | Medium: the hash must include the package's dependencies (turbo does this) and the root `eslint.config.js`. | Proposed |
| 6 | A lighter check for a session's own branch: lint by package (5), type-check, money and trust, no `web:build`. The staging check stays the full one. | About 90 s of CPU less and a peak of about 3.4 GB. With `HEAVY_PEAK_MB=3584` a second slot opens at about 6.6 GB free once the first light check is at its peak, which today's memory can just reach. | Medium: a build-only failure (bundling, SSR, server code reaching the client) shows up only at the staging check and bounces the branch. | Proposed; needs 5 |
| 7 | `api-client generate` should not run the parked test or should not fail on it | Ends the re-runs | Low | Proposed |
| 8 | Stop idle dev servers and close finished sessions | Each GB freed brings a second slot closer | None | Habit |

Not recommended:
- **`eslint --concurrency`:** 9.7 GB.
- **ESLint's own `--cache`:** unsafe with type information.
- **Turning off `no-deprecated` for speed:** its measured 50 s is mostly the shared cost of building the programs.

## Proof for change 3: the web type-check without the build

- **Clean state.** `turbo run typecheck --force` passes in a worktree where nothing was ever built: no `.output`, `.tanstack` or `dist`. It took 83 s for every package.
- **The route tree is the only thing the build could feed the type-check.** `routeTree.gen.ts` is committed, and `vite build` regenerates it.
- **A route added without regenerating the tree fails `tsc`:** `src/routes/zz-stale-probe.tsx(3,38): error TS2345: Argument of type '"/zz-stale-probe"' is not assignable to parameter of type 'keyof FileRoutesByPath | undefined'`.
- **A route deleted while the tree still imports it is caught only indirectly:**
  - The generated tree starts with `// @ts-nocheck`, so its dangling import is not reported.
  - The route types then degrade to `any`, which here surfaced as 4 implicit-`any` errors (`media-gallery.tsx`, `viewer-search.ts`).
  - In the old order this case was not caught either: the build had already regenerated the tree before the type-check read it.
- **Through the real `turbo run build typecheck`** (the package type-checks from cache), the stale tree was caught:
  - `web:typecheck` started at the same second as `web:build`, read the committed stale tree and failed. It reported TS2345 for the added route and the four implicit-`any` errors for the deleted one.
  - The build regenerates the tree a few seconds into its run, so in principle this is a race. A slow type-check start could read the regenerated tree and pass.
  - Either way the build leaves the regenerated tree as a modified file (`git status`: `M apps/web/src/routeTree.gen.ts`).
  - The deterministic guard is cheap: `git diff --exit-code -- apps/web/src/routeTree.gen.ts` after the build, in `pnpm check`. It fails when the tree in git is stale, in either order. Proposed, not applied, because it changes the shared check script.
  - In both orders, `pnpm dev` and every build regenerate the tree, so a stale file never ships.

  So nothing that was guarded before is lost. A cheap generate step would need `@tanstack/router-cli`, which is not installed. It is not worth a new dependency for a case the old order did not cover either.

## Applied on 2026-12-12 (`claude/w25-check-lighter`)

### What changed

- **Route-tree guard.**
  - `pnpm check` ends with `git diff --exit-code -- apps/web/src/routeTree.gen.ts`.
  - `src/routeTree.gen.ts` is now also an output of the web build, so a build replayed from cache restores the regenerated tree, and the guard still sees a stale one.
- **`api-client generate` exits 0.**
  - It runs only the test that writes `openapi.json` (`-t "is up to date with the contract"`); the parked path-count test is skipped, not masked.
  - Measured: exit 0, 1 passed and 1 skipped, 4 s, under 0.3 GB; `openapi.json` unchanged.
- **Lint per package, cached by turbo.**
  - Each package has `lint: eslint .`, and the root files have `lint-root`. `pnpm lint` is `turbo run lint lint-root`.
  - The lint task depends on `^lint`, so web lints after the packages it imports, beside the API at most.
  - Its inputs add the root `eslint.config.js`, and it passes `NODE_OPTIONS` through.
  - Turbo folds every internal dependency's files into a task's hash. A dry run showed an edit to `@repo/config` changing every hash, and an edit to `domain` changing web's but not i18n's. So a type change in a dependency re-lints its dependents.

### Proof that the per-package lint finds the same violations

Sample violations were planted in four packages:
- **type-aware:** `no-floating-promises` in mocks, `no-unsafe-assignment`;
- **import bans:** domain importing `node:fs`, the API importing `@/lib/head`;
- **literal JSX text** in web;
- **a palette class and a raw colour** in web.

Then:
- `eslint .` and the turbo lint both reported the same 8 findings (normalized to `file:line rule`, compared with `diff`).
- **A type change in `domain` only.** The web probe called a domain function without awaiting it. Then only that function's return type became a `Promise`.
  - The turbo lint re-ran domain and every package that depends on it. Web now reported `no-floating-promises`. i18n, design-tokens and the root replayed from cache.
  - Both ways reported the same 9 findings.
  - Clean evidence of the dependency hashing: `api-client` had passed and was cached, then missed after the domain-only edit. Web had failed before, and failures are not cached.
- No rule needs every package's types at once, so nothing was lost. The rules that read paths are matched against the root config's folder whatever the working folder is.

### Numbers

| | Before (one `eslint .`) | After (turbo, per package) |
|---|---|---|
| Lint, cold | 160-179 s | 158-171 s |
| Lint, nothing changed | 160-179 s | 0.3 s |
| Lint, web changed only | 160-179 s | about 145 s (web alone, measured 143 s) |
| Lint peak | 4.8 GB | 3.9-4.1 GB |
| Full `pnpm check`, cold, every task a miss | about 340 s (lint 166 s, turbo 169 s, tests 5 s; 2026-12-11) | 352 s (lint 158 s, build and type-check 117 s, tests, guard) |

**The check's peak is now the turbo phase, not lint:** 5.1 GB.
- That is `vite build` (3.2 GB in this run, 2.3 GB on 2026-12-11) overlapping the web `tsc` (1.9 GB), since the type-check no longer waits for the build.
- `heavy-lock.sh` now defaults to a peak of 5,632 MB (5.5 GB), up from 5,120.

**Memory on the machine stays tight:**
- During the single-run lint in this proof, free memory fell to 816 MB with the other sessions running.
- The script's 4 GB test happens only at start.
- So each hold should do one heavy step, which is what the coordinator asked for.
