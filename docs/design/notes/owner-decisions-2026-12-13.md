# Owner decisions, 2026-12-13 session

Taken one at a time in the owner's decision session (branch `claude/owner-decisions-b4d38d`, cut from `staging` 628aae5f). Each entry: the question, the owner's answer verbatim, what it changes, and the backlog row it implies. The coordinator turns these into backlog rows and work; this file edits neither `backlog.csv` nor `roadmap.md`.

## 1. How the owner looks at C22.6 piece 9 (the switch) before it goes in

**Question.** Piece 9 moves every live read and write to the subjects layer and deletes `preloadAll`, `warm`, the read barrier and every whole-list hook. The owner wanted to look before it is built. Options: (A) build it on a branch held out of `staging` and the owner tests it with `pnpm local`, two browsers and a match-day script, merging only on his "ok"; (B) the owner first looks at the new layer where it runs today, the `/dev` proof routes, then decides; (C) leave piece 9 until after the release. Recommended: A.

**Answer.** "B"

**What it changes.** Piece 9 is not started. The owner first looks at the four proof routes on `staging` with `pnpm dev`: `/dev/subjects` (piece 4, the subject store beside the old layer), `/dev/outbox` (piece 5, optimistic taps through the outbox), `/dev/device` (piece 6, what the device keeps per account; reload shows subjects ready before the first request) and `/dev/prefetch` (piece 8, reading ahead and on intent). After looking he decides whether and how piece 9 is built; that is a new question for him then.

**Backlog.** C22.6 stays in progress with piece 9 held for the owner's word after he has seen `/dev`. No new row.

## Standing rule restated

**Answer (with decisions 2 to 6).** "Ok, considere sempre o jeito CERTO de fazer as coisas, não o conveniente. Mesmo que pareça MUITO difícil, estamos num estágio inicial - não há dados realmente relevantes, refatorar tudo."

**What it changes.** Every recommendation from here takes the right model even when it means a large refactor; "leave it" and "docs only" options are not offered as the default. He also asked for the remaining decisions all together and much shorter.

## 2 to 6. C22.8, the scoped command runner (answered together: "Ok")

2. **Shadow, then the switch.** The release that carries the scoped runner turns its shadow on in production (both plan, the old one stores, every difference logged). The switch is its own release, on the owner's word, after a week with no difference and every money and trust command seen in shadow at least once (decision 14). Row: C22.8 steps 6 and 7.
3. **`from: 'sql'` for the poll and `/signals` (step 9a): turn it on now on `staging`.** Read-only, 0 differences proven, cold first poll about 4 s to 0.15 s at 100 groups. Row: C22.8 step 9a, switched on.
4. **`processed_commands` is never pruned: a command id is remembered for ever.** The cold-load cost is fixed by looking an id up by its key instead of reading the table whole. Separately, the device's outbox no longer sends a waiting command older than 30 days: it shows it as not sent and the person redoes it. New trust rule, so it enters the money and trust suite. Rows: C22.8 (lookup by key), C22.6 (outbox deadline).
5. **The two expression indexes for the poll (`players` by `personId`, `open_calls` by accepted application) are built** as migration files, `CONCURRENTLY`, proven on PGlite, run at release with the others (decision 17). Row: C22.8.
6. **Step 8 (`backend.ts` moves to `apps/api`) runs when the coordinator finds an hour with no other branch on `backend.ts`** (decision 16). Row: C22.8 step 8.
