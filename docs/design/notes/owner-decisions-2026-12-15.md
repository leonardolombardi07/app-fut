# Owner decisions, 2026-12-15 session

What building decisions 60 to 67 (`owner-decisions-2026-12-13.md`, "2026-12-14, after the release") left for the owner. Taken one at a time on branch `claude/owner-decisions-2-ad1e6b`, each as a journey with options and a recommendation. Each entry: the question, the owner's answer verbatim, what it changes. This file edits neither `backlog.csv` nor `roadmap.md`; the coordinator turns the entries into rows.

His two standing principles (2026-12-14) weigh on every recommendation: the right model even when it means redoing what exists, and nothing built whose value to a person using the app is unclear.

## 68. The ranked vote in a group with one organizer (consequence of decision 60 B)

**Journey.** Ana is Quinta's only organizer. After a pelada she ranks the players, and so do Bruno and five others. Everyone opens the resenha and sees only 1st, 2nd, 3rd under "Por enquanto, só a ordem." ("Só a ordem." once closed): no scores, no "Organizadores" or "Democracia" views. "Por que não aparecem as notas" says the scores come back "quando cada lado tiver pelo menos dois", which in Quinta never happens: the organizers' side only ever has Ana's ranking. It holds for every vote and every imported day.

**Read in the code.** `bestShown` (`packages/domain/src/best-of.ts`) sends the full result only with two or more organizer ballots and two or more player ballots.

**Options.** (A) keep it as built and correct only the help text, which promises a return that does not come; (B) a group with one organizer has one voice: her ranking counts as any player's, that group has no "Organizadores"/"Democracia" views, and the scores show from two rankings in all; she loses the organizers' extra weight, and a second organizer brings the two voices back; (C) the lone organizer's ranking is open, which undoes in those groups what decision 60 protects. Recommended: B.

**Answer.** "B. Uma voz só (Recomendado)"

**What it changes.** The poll rule is redone for a group with fewer than two organizers: one voice, no parts, the full result (scores) from two ballots in all, the order alone below that. With two organizers or more, decision 60 B stands as built. Decision 60's note carries over: with exactly two ballots each voter can work out the other's. It is a read rule and a counting rule: `bestOf`/`bestShown`, the card's texts, the money and trust suite (`subjects.spec.ts`) in the same change, and the rules version. For the building session to settle and prove: what "one organizer" is counted from (the group's organizers when the vote is counted, not the ballots cast), and what a closed vote shows when the group's organizers change later.
