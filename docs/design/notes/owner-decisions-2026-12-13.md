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

## 7 to 59. The compact list (answered together)

The full list as asked is in the session transcript; each item below gives the owner's words and what follows. "Ok" means the recommendation as stated.

### Release (7 to 13): a release TODAY, rehearsed on a copy first

**Answer.** "7-13: Não vou pagar nada a mais agora. Vamos fazer um release HOJE- vamos definir o que vai ter nele e o que não vai ter. A ideia será fazer assim: 1) Release numa branch de staging com CÓPIA do banco de produção (e todas as migrations feitas nessa cópia) 2) Se der certo, aplicar a mesma coisa em produção. Pode retirar tudo que vai ser apagado/não usado. Pode considerar o geral como o valor atual - sem avaliado \"sem nota\""

**What it changes.**
- This replaces "defer production to the end" (2026-12-12): one release today, its content to be defined with the owner (what goes in, what stays out).
- Method: first the whole release on a Neon branch that is a copy of production (every migration and row upgrade applied to the copy, with the staging build pointed at it); only if that passes, the same steps on production. Nothing paid: no longer Neon retention (11 rejected), nothing else bought. The Neon branch on the free plan is the copy.
- "Retirar tudo que vai ser apagado/não usado": what a later release would only drop (the old lists, the membership tables, `auth_user.player_id`, dead commands, the rows engine's leftovers) is removed now rather than carried through separate drop releases, where the copy proves it safe. The 21-release plan with observation intervals (8, 9) is superseded by this single rehearsed release; the coordinator re-cuts `docs/release-plan.md`.
- 9b (13): the overall is each player's current value; a player never rated has none ("sem nota"), as built.
- 12: the held branch `claude/c26-1-early-lists` is dropped.
- Rows: C21.23 rewritten (one release today, rehearsed on a production copy); a new row for defining its contents with the owner.

### Security (14 to 25): documented, not done now

**Answer.** "Vamos deixar tudo anotado, mas não fazer agora. Pode deixar tudo documentado - trabalheremos nelas no futuro"

**What it changes.** Items 14 to 25 (production secrets in a GitHub Environment and narrower tokens; invented people instead of the real group, history rewritten; minors' protection back and age instead of birth date; members may share the pelada link; anti-bot on sign-in emails and a 1 h per-person window; unsent commands dropped when a session is ended elsewhere; longer invite codes in two releases; CSP with nonces; R$ 100,000 cap per caixa entry; export encrypted with a key off the bucket; account deletion; an OIDC role instead of static S3 keys) are recorded as future backlog rows, with the recommendation attached, and not worked on now.

### Performance and rules (26 to 34)

- 26 "Vamos fazer no release de hoje": AppSync live signals on in production in today's release (the owner creates the AWS resources with the guidance session; pay-per-use, effectively free at this size).
- 27 "Ok": "vou" stays confirmed first (never "confirmed" turning into "waiting list"); the instant pending state already built stays.
- 28 "Ok": no warm instance; the cause is fixed (step 9a, piece 9).
- 29 "Ok": photo addresses keep their short life.
- 30 "Ok": "Não sou eu" blocks a new link offer for the same pair for 30 days, as a refused invitation. Trust rule: money and trust suite.
- 31 "Ok": before accepting a link the person sees only decision 4's summary, never the group's ratings of them.
- 32 "Ok": venue bookings stay on the venue's clock; changing a group's zone does not move them.
- 33 "O que seria isso": asked, explained (see below); open.
- 34 "O que seria essa regra?": asked, explained; open.

### The fifteen (35 to 49), the full model each

35, 36, 38, 39, 42 to 45, 47 to 49 "Ok"; 37 "Ok (isso interefere em outras tarefas)"; 40 "Como assim?", 41 "Porque isso faz sentido?", 46 "O que seria isso?": explained, open.
- 35 formations per team size, a match sized by its court; 36 one way a drop-in pays per day, chosen by the group, a usual day may have its own fee; 37 the venue owns the time zone of what is played there, the group its calendar, the championship loses its own zone (this reverses decision 11 of 2026-12-12 and the zone-truths work: coordinate with C25.14/C25.16 and every championship clock reader); 38 rename the person-naming fields (`playerId` holding a Person, `membershipId`, `groupId` beside a Player); 39 a typed reason on every refusal, `conflict` split into stale and refused; 42 `recordMatch` takes goals in the log's shape; 43 finishing a day writes no money, the "in case" ids become a union; 44 ballots, applications and a championship's teams become rows of their own; 45 one poll model with a context; 47 one word per thing for invitation, guest, hired, in contract and code; 48 `competition` and `match` in the API, "campo" one meaning on screen; 49 a `deprecated` mark with a removal release, lint-enforced, and agent queries apart from page queries.

### Product (50 to 56)

- 50 "Ok": push only now; WhatsApp and SMS later with a budget.
- 51 "Ok": the pasted list starts with a hand-written parser; AI later behind the same sheet.
- 52 "Ok": the owner approves venue claims and reports from a queue (C27.24).
- 53 "Ok": identity, phone verification, minors and money through the app stay parked until a provider and the legal consultation.
- 54 "Ok": the invite link requires an account (C21.15 as decided).
- 55 "Como assim?": explained; open.
- 56 "Ok, mas não vamos trabalhar nisso": a championship's essentials free for ever, Pro for brand, sponsors, advanced stats; recorded, not worked on.

### 57 to 59, the owner's own setup

**Answer.** "57-59 - Crie uma subsessão pra me orientar nisso."

**What it changes.** A guidance session walks the owner through the AWS bill and alert and the AppSync cleanup, publishing the Google client and filling the privacy policy, reading back the Vercel variables (`SIGN_UP`, a long `ADMIN_TOKEN`), real phones for the offline proof, and (from 26) the AppSync resources for today's release.

## 33, 34, 40, 41, 46, 55 after explanation

**Answer.** "Aceito as seis"

- 33: `recordDecider` is refused before the match kicks off, like the other match events. Row: a refusal in the match-state rules, a case in the suite (results).
- 34: the three-reviewer rule stays: a peer-review rating counts only once three different people reviewed the player (C22.3 as built).
- 40: a finished day can be reopened and a cancelled day reinstated (`reopenSession`, `reinstateSession`); the restore commands no screen calls leave the public contract.
- 41: one command per pelada setting, each with the compare-and-set check; `updateSession` and the duplicate capacity, place and start commands go; the verb table is the rule for new commands.
- 46: one `Occasion` (`about`: a pelada or a championship, never both) everywhere, the caixa first; an entry naming both is refused.
- 55: the first payee, if money ever moves through the app, is the venue. Recorded only, not worked on (with 53 and 56).

All of 1 to 59 are now answered.
