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

## 2026-12-14, after the release (decisions 60 to 67)

Taken in the owner's guidance session after production moved to f849ab12 (branch `claude/cool-thompson-9faf7f`). The guide recommended each one; the owner answered for all of them at once.

**Answer.** "Pra todas as decisões pendentes: pode tomar as decisões recomendadas. Mas considere sempre esses princípios: 1) Fazer do jeito certo, não apenas conveniente - e.g. porque é fácil ou já foi feito assim. Sinta-se livre pra refazer algo do jeito CERTO se necessário 2) Simplifique. Se não está claro o valor gerado na UX (que é o que importa) ou em outra coisa, não tem pq fazer (mas pondere, em alguns casos obviamente vale)."

**Standing rule added.** Every recommendation from here weighs both: the right model even when it means redoing what exists, and nothing built whose value to a person using the app is unclear.

### 60. A voice's part of a ranked poll with fewer than two ballots

**Journey.** Ana is her group's only organizer and ranks the players; Bruno is fifth. Bruno opens the resenha and reads "Organizadores: Bruno 5º": a voice with one ballot shows that ballot, so he learns how Ana ranked him, which C27.9 meant to stop.

**Found while preparing it.** The combined standings show scores, which are the weighted sum of the two voices' parts (`bestOf`, `packages/domain/src/best-of.ts`). Hiding only the one-ballot part leaves it computable from the combined scores and the other part.

**Options.** (A) hide a voice's part below two ballots (the coordinator's recommendation); (B) as A, and while a part is hidden the result shows only the combined order, without scores and without the other voice's part, so nothing can be subtracted back; (C) leave it. Recommended: B.

**Decision: B.** A voice with fewer than two ballots shows no part, and while one is hidden the server sends the combined places only (no scores, no `firsts`, no parts). With two ballots or more everything shows as today. Note kept: with exactly two organizers each can still deduce the other's ballot from their own; accepted among organizers. It is a read rule: `pollAsRead`, the money and trust suite (`subjects.spec.ts`) in the same change.

### 61. The place to return to travelling with the emailed sign-in link (C27.19 case ii)

**Journey.** Pedro opens an invite signed out, signs in by an emailed link on another device or after the browser lost its cookie, and lands on the app's home instead of the invite.

**Proposal.** 87f53553 (kept as a diff, reverted in 4f04705c): the place is stored with the emailed link's token and set when the link is opened.

**Decision: not built now; built together with email sign-in.** Production signs in with Google only (no sending domain, decision 67), and with Google the `return-to` cookie (15 minutes) already brings Pedro back in the same browser: the landing after sign-in goes to the page asked for, and a new account keeps it through the name page (`apps/api/src/account.ts`, `nextOf` and the landing; read in the code, not seen on production). Seen today on production: an invite link opened signed out lands on `/entrar`. Both parts of 87f53553 wait: the place travelling with the emailed link, and the `/entrar` hand-off for someone already signed in, which only an emailed link reaches. The diff stays as the proposal for the day email sign-in reaches production.

### 62. The rehearsal with a real championship on every pull request (C27.20b)

**Proposal.** The C27.20b report and roadmap line name it in one sentence only ("Running it in CI on every pull request is a proposal, not built"): the rehearsal (`rehearse.ps1 -Candidate`, on PGlite: production, via, candidate) with `game-pages.mjs` as a CI job on every pull request. No fuller written proposal was found.

**Decision: no job on every pull request; the real championship joins every release rehearsal.** The two hops it walks are over. What lasts (ids shaped as the app mints them) is already in the suite and the seed (C27.20, 43716381). Merge C27.20b's fixture and `game-pages.mjs` and run them in the local rehearsal (`rehearse.ps1` on PGlite) of every release that changes the database. A per-PR job would spend GitHub Actions minutes on every pull request to replay a jump that will not recur; a release rehearsal meets the same ids when it matters.

### 63. C27.16, a code finds a person (`docs/design/notes/code-finds-a-person.md`, section 6)

**Decision: the four recommendations.** (1a) Ana sees the card (face and name) when a code finds someone, so she knows it is the right Bruno; (2a) the server mints the code; (3a) an invitation stays outside the entry policy; (4a) Bruno is told in the app only (the invitation waits on Você), no email. Build per section 7, journeys first.

### 64. C27.3, the caixa's opening balance, write half (branch `claude/c27-3-caixa-opening-write`, e846f3b4)

**What is written down.** The backlog row says "the eight design picks are with the owner", but no list of eight is written anywhere found. The roadmap names three open ones (positive amounts only, earlier debts as ordinary charges, free-text payees with no kept list); the notes folder's `c27-3-caixa-opening.md` lists the calls made while the owner was away, read here as eight. The coordinator confirmed (2026-12-14) that these calls are the eight; no other list exists.

**Decision: the calls made while the owner was away stand:** (1) the opening is an entry of its own kind with no postings, the pot's cash, moving no balance, on its own date and in no pelada, championship or rateio view; (2) the amount is positive, old debts are ordinary charges; (3) one opening stands at a time, corrected by replacement and removed by reversal; (4) organizers only (`ledger.edit`); (5) seen by whoever sees the pot's cash (`spending`, `everything`), not `own` nor guests; (6) the payee is free text, 1 to 80 characters, trimmed; (7) a payee is never a party and no record is kept apart; (8) payee suggestions come from earlier expenses the asker sees, and only to who may record. The write half ships in a release after the learn half (the learn half, 47917713, is in production since f849ab12), with its money and trust cases.

### 65. Erasing a person's data on request (C27.14, `docs/design/notes/erasure.md`, section 4)

**Decision: the recommendations, with one simplification.**
- A: a 7-day grace period (at once: sessions end and the Person is hidden; signing in within 7 days cancels it; day 8 runs the irreversible part). **Simplified:** no emails at either end while there is no sending domain (decision 67); the confirm screen says the date, and signing in during the grace shows that the erasure was cancelled. Emails come with the sending domain. What this costs: someone whose session was misused to ask for erasure is not told, and learns of it only by signing in within the 7 days.
- B: the person in the app with a fresh sign-in (last 10 minutes); by email to the contact, where the operator never acts on the sender's address alone; a guardian by the contact with proof; an organizer never erases an account holder.
- C: in the app, hand over or delete the group first; by email, erase anyway and leave the group read-only until a member asks to take it over.
- D: an organizer may forget a Player with no Person (`forgetPlayer`), asked first, irreversible.
- E: decision 4 stands (each group keeps the name it recorded); the four questions go to the lawyer, and D's fallback is ready if the answer is no.
- F: erasure removes the person's tags and the media stays with the group, as the confirm screen says.
- The nightly export's age: 30 days, when its bucket is chosen.

### 66. C27.13, creating a championship where there is no group

**What is written down.** No three open choices are written for C27.13: its backlog row says the owner chose option C on 2026-12-13 and it is built (3991ab6b). The notes folder's `c27-13-create-championship.md` lists four calls made while the owner was away; they are confirmed below. The coordinator confirmed (2026-12-14) that no other choices were meant: the "three" were that session's own calls, covered here.

**Decision: the calls stand.** (1) `/app/campeonatos/novo` with no group decides by the person: no group and may found, the wizard of no group; organizes one group and may not found, that group; otherwise "De qual grupo?", with "Nenhum" only for who may found. (2) The wizard of no group has four steps and asks the page's address, suggested from the name and checked as typed; the new group takes the championship's name, cut to 40 characters. (3) A deep link to found a group, for someone who may not, says why ("só por convite, por enquanto") with "Procurar onde jogar" instead of a form the server would refuse. (4) While asking whether the person may found a group fails, the screen reads it as "may not" and offers nothing.

### 67. A sending domain for Resend

**Decision: none now.** The owner pays nothing extra now (decisions 7 to 13). Production signs in with Google only. Whatever waits on email (61, the emails of 65, the email option of 63) waits on this; it comes back when the owner decides to buy a domain.

### Production checked signed in (not a decision)

On 2026-12-14 after the release the owner checked, in his own browser: a league game page of his championship opens; a goal marked in a test pelada showed in another tab within seconds without a reload, and the test pelada was deleted; an invite link opened in a private window lands on `/entrar`; the caixa opens with the expected balance and entries.
