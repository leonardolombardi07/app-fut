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
