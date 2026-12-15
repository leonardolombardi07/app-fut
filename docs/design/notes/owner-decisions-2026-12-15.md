# Owner decisions, 2026-12-15 session

What building decisions 60 to 67 (`owner-decisions-2026-12-13.md`, "2026-12-14, after the release") left for the owner. Taken one at a time on branch `claude/owner-decisions-2-ad1e6b`, each as a journey with options and a recommendation. Each entry: the question, the owner's answer verbatim, what it changes. This file edits neither `backlog.csv` nor `roadmap.md`; the coordinator turns the entries into rows.

His two standing principles (2026-12-14) weigh on every recommendation: the right model even when it means redoing what exists, and nothing built whose value to a person using the app is unclear.

## 68. The ranked vote in a group with one organizer (consequence of decision 60 B)

**Journey.** Ana is Quinta's only organizer. After a pelada she ranks the players, and so do Bruno and five others. Everyone opens the resenha and sees only 1st, 2nd, 3rd under "Por enquanto, só a ordem." ("Só a ordem." once closed): no scores, no "Organizadores" or "Democracia" views. "Por que não aparecem as notas" says the scores come back "quando cada lado tiver pelo menos dois", which in Quinta never happens: the organizers' side only ever has Ana's ranking. It holds for every vote and every imported day.

**Read in the code.** `bestShown` (`packages/domain/src/best-of.ts`) sends the full result only with two or more organizer ballots and two or more player ballots.

**Options.** (A) keep it as built and correct only the help text, which promises a return that does not come; (B) a group with one organizer has one voice: her ranking counts as any player's, that group has no "Organizadores"/"Democracia" views, and the scores show from two rankings in all; she loses the organizers' extra weight, and a second organizer brings the two voices back; (C) the lone organizer's ranking is open, which undoes in those groups what decision 60 protects. Recommended: B.

**Answer.** "B. Uma voz só (Recomendado)"

**What it changes.** The poll rule is redone for a group with fewer than two organizers: one voice, no parts, the full result (scores) from two ballots in all, the order alone below that. With two organizers or more, decision 60 B stands as built. Decision 60's note carries over: with exactly two ballots each voter can work out the other's. It is a read rule and a counting rule: `bestOf`/`bestShown`, the card's texts, the money and trust suite (`subjects.spec.ts`) in the same change, and the rules version. For the building session to settle and prove: what "one organizer" is counted from (the group's organizers when the vote is counted, not the ballots cast), and what a closed vote shows when the group's organizers change later.

## 69. The budget for looking someone up by their code (C27.16, decision 63)

**Journeys.** Ana adds a team of 30 in one evening, typing the code each person sent her. A code that finds its person costs nothing; only a well-formed code that finds nobody counts, so only her slips do. Someone who made an account and a group to guess codes reads, once over the budget, "Muitas buscas por código nesta hora. Espere um pouco e tente de novo; pelo nome a busca continua."

**As built** (c04f9df6, `docs/backend.md`, "Rate limits"): misses only, 30 an hour per account and 60 per group, name searches not counted, tuned by `RATE_LIMIT_CODES`.

**Options.** Keep 30 and 60 (recommended); tighter; looser.

**Answer.** First "Como assim? Não entedi a pergunta"; after it was explained without the numbers, "Quero mais rígido"; asked how many, "10 por conta, 20 por grupo (Recomendado)" (the recommended one among 10 and 20, 5 and 10, 3 and 6).

**What it changes.** The default becomes 10 misses an hour per account and 20 per group; everything else stands (misses only, hits free, names not counted, `limited` with `Retry-After`, the same text on screen). The code's default, `docs/backend.md` and the arithmetic written there change with it: at 10 an hour a guess at one of a million live codes takes about three times as long as at 30. No migration.

## 70. Signing in during the 7 days of grace (decision 65 A, as built in C27.14 P2)

**Journey.** Bruno asks for his account to be erased at 1 a.m. after a bad game. At once he is signed out everywhere and hidden; the app keeps everything for 7 days. On the third day he regrets it and signs in again.

**As built.** Making a session cancels the waiting request before the session exists, everything is as it was, and the landing says "Seu pedido para apagar a conta foi cancelado porque você entrou de novo." To be erased he asks again.

**Options.** (A) cancel by itself and say so after (recommended; it is what 65 A said); (B) ask "Cancelar o pedido?" at sign-in and cancel only on a yes, which adds a state (signed in, hidden, with a date) and leaves marked for erasure whoever closes the question unanswered.

**Answer.** "Cancela sozinho e avisa (Recomendado)"

**What it changes.** Nothing: the coordinator's reading of 65 A is confirmed and the build stands.

## 71. The sentence about erasure in `/privacidade`

**Journey.** Bruno wants to leave and opens the privacy policy to learn whether he can have his data erased. "Seus direitos" already lists the law's rights and says to write to the contact, and that some data may be kept where the law allows.

**The text** (C27.14, `privacy.rights.erase`, right after that paragraph): "Você também pode pedir que sua conta e seus dados pessoais sejam apagados. O contato no começo desta página atende esse pedido." It names no button, time or mechanism, so it stays true with erasure in the app on or off. The page's "Última alteração" moves with it.

**Options.** (A) approve as written (recommended); (B) add nothing, the most generic, at the cost of the person never reading plainly that the account can be erased; (C) reword.

**Answer.** "A. Aprovar como está (Recomendado)"

**What it changes.** The sentence ships as written, with the release that carries C27.14.

## 72 to 74, answered together

While 72 was open the owner answered for everything left: **"Ok, pode aceitar todas as decisões daqui pra frente. Siga os princípios anteriores."** So 72, 73 and 74 are the recommendations as put, weighed by his two principles. He did not read 73 and 74 as journeys first; the summary table he asked for at the end names them, so he can still object.

### 72. The erasure's migration rides the next release

**What it is.** `20261215003946_erased_person_links` (branch `claude/c27-14-erasure-build`) is one statement: it drops the key that makes every line of the link log point at a Person that still exists. It deletes, changes and moves no row.

**Journey.** Leo, the operator, restores a backup taken after someone was erased. The export carries no erased Person, so without the migration the restore stops at that person's link line. With it the backup comes back whole and the person stays erased.

**Proven on throwaway PGlite only** (`c27-14-p3-proof.md` in the coordinator's notes): production's build (f849ab12) runs normally with the key gone; the way back is the key added again `NOT VALID`.

**The cost he was told.** If the API is ever rolled back to a build from before this feature after a real erasure, that build lets a new account claim the erased person's Player; the daily job then stops with an error and deletes nothing. Erasure starts switched off (73).

**Decision: yes.** The migration is carried by the next release, rehearsed on a copy of production first as every release is. The release itself is still on his word at the time.

### 73. Erasure ships switched off; what must be true before `ERASURES=on`

**Journey.** Bruno opens `/entrar/apagar` the day C27.14 reaches production. With the switch off the page offers no button and sends him to the contact in the privacy policy, as today; nothing is promised that cannot be carried out. With it on, the page promises that backups delete themselves within 30 days, which is true only once the buckets and Neon are set for it.

**Read on the branch.** C27.14's own release only learns the new row shape; the API keeps erasures shut until a later build writes it, whatever the variable says. So the first release cannot switch it on in any case. The steps are written as item 15 of `docs/owner-setup.md` on the erasure branch (the building session wrote it; this session adds no second item): (a) the upload bucket's lifecycle rule for objects tagged `erased`, old versions included; (b) the export bucket's age; (c) Neon's `pre-release` and other branches kept for days, never past 30; (d) the switch: the repository variable and the API's `ERASURES=on`, with the web's `VITE_SHOW_ERASURES`.

**Decision: the recommendations.**
- Erasure ships switched off, and stays off until the owner has made (a), (b) and (c) himself. No session makes them.
- The export bucket goes from 180 days to **28**, not 30: the two days cover the day S3 may lag and an export taken the day before an erasure, so "em até 30 dias" stays true. His 30 days (decision 65) is the promise; 28 is the setting that keeps it.
- (a) is proven by its own test, not assumed: a file tagged by hand, with "Show versions" on, gone with its versions within four days. That a tag filter reaches old versions is still unverified (`erasure.md` section 8); the switch waits for that test to pass.
- Before the switch the owner looks at the irreversible part working on staging with sample data, as `erasure.md` section 7 already asked.
- The switch does **not** wait for the lawyer (decision 65 E). What the lawyer decides is whether an erased person's Players keep the group's name; if the answer is no, `forgetPlayer` is applied to those Players then, which is still possible because they stay. The reverse (waiting) leaves every request done by hand through the contact.

### 74. A general prune of uploads nobody uses

**Journey.** Ana picks a receipt for an expense and closes the sheet without saving. The file is confirmed in the bucket and no row names it; it stays there. An upload that was never confirmed is already removed after one day (the `pending` rule), and an erased person's own unused uploads already go with the erasure (C27.14 P3, round 2). The proposal is a job that removes confirmed uploads no row names, by anyone.

**Decision: not built now.** Its value to a person using the app is unclear (his second principle): nobody sees these files, they cost cents, and whoever asks to be erased already takes theirs along. It is recorded as a possible row for the day storage or a privacy review asks for it, and comes back to him then.

**How such uploads arise** (the building session's reading of the code, not seen in data; the sample has none): a photo for a player whose add was abandoned, a photo replaced by a newer one (the old row stays), a receipt whose entry was never saved, a media file whose item was never made or was later removed. The replaced photo is the case to weigh first if this comes back: it is an old face kept with no use.

## After the answers: 68's two open points, as the poll's session reads them

Not the owner's decisions; recorded so the build starts from them. (1) "One organizer" counts the group's organizers, never the ballots cast: counted by ballots, a group of two organizers where only one ranks would look like one voice and show what decision 60 B hides. (2) The count is fixed when the vote closes, as a ballot's voice is fixed when it is cast: an open vote follows the group's organizers, a closed one never changes when roles change later (the past stays the past). The owner was told after the table that with exactly two rankings in a one-organizer group, each of the two can work out the other's, the organizer's included.
