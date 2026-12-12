# Owner decisions, 2026-12-13 session

Taken one at a time in the owner's decision session (branch `claude/owner-decisions-b4d38d`, cut from `staging` 628aae5f). Each entry: the question, the owner's answer verbatim, what it changes, and the backlog row it implies. The coordinator turns these into backlog rows and work; this file edits neither `backlog.csv` nor `roadmap.md`.

## 1. How the owner looks at C22.6 piece 9 (the switch) before it goes in

**Question.** Piece 9 moves every live read and write to the subjects layer and deletes `preloadAll`, `warm`, the read barrier and every whole-list hook. The owner wanted to look before it is built. Options: (A) build it on a branch held out of `staging` and the owner tests it with `pnpm local`, two browsers and a match-day script, merging only on his "ok"; (B) the owner first looks at the new layer where it runs today, the `/dev` proof routes, then decides; (C) leave piece 9 until after the release. Recommended: A.

**Answer.** "B"

**What it changes.** Piece 9 is not started. The owner first looks at the four proof routes on `staging` with `pnpm dev`: `/dev/subjects` (piece 4, the subject store beside the old layer), `/dev/outbox` (piece 5, optimistic taps through the outbox), `/dev/device` (piece 6, what the device keeps per account; reload shows subjects ready before the first request) and `/dev/prefetch` (piece 8, reading ahead and on intent). After looking he decides whether and how piece 9 is built; that is a new question for him then.

**Backlog.** C22.6 stays in progress with piece 9 held for the owner's word after he has seen `/dev`. No new row.
