# Rating a whole group: the scale ("Régua de notas")

Backlog row C19.5. This is the design note for the editor organizers use to rate a group by comparing players. What ratings are for and the scale itself are in `docs/architecture.md`, "Skill and friendship"; this note only covers how they are edited.

## What is slow or inconsistent today

Studied on 2026-12-08 in the attribute table, the attribute editor (sliders) and add-player.

- **Every edit is one number for one player, with the others out of sight.** The table shows a column of numbers that can be sorted, but while a score is typed the rows are frozen in place, so the new order only shows after "reordenar". The slider editor shows one player; C19.4's line under the slider ("3º de 32, mediana 74") is the only link to the rest of the group.
- **A number is chosen on an absolute scale.** The slider runs from 0 to 100 and rests at 70, below the typical band (72 to 76). Typing "80" asks "how good is he out of 100?", when the question that makes fair teams is "is he better than Caio, and by how much?".
- **Nothing shows the spread.** An organizer cannot see that their group runs from 58 to 94 while the scale says the best should be about 85. The owner's finding that wide gaps overstate differences is in the guide, but nothing on screen measures it.
- **Nothing shows what a number does.** The balancer reads the Nota (attributes, peers and results blended). To see the effect of a change an organizer has to save, open a pelada and generate teams.
- **New players arrive one at a time**, each rated alone in the add-player sheet. "Start from a professional" gives a shape at a professional's level, which then has to be brought down by hand.
- **Two organizers overwrite each other silently.** The table's draft lies over the stored rows, and `saveAttributes` replaces a player's attributes whole, so the second save wins without either knowing. Both saves stay in the history, but nobody is told.

What already works and is kept: the table for typing many numbers and details, one draft saved together as one snapshot per player, the guide, and the three ways a number moves (`setOverall`, `setGroup`, `setDetail`).

## The approaches

The data decides a lot: a rating is a whole number per player, every change is a line in an append-only log, and a save makes one snapshot per player. So one question separates the candidates before any other: **how many players' numbers does one gesture rewrite?**

| | A. One scale, every player on it | B. Order, numbers from two anchors | C. Either-or questions | D. Buckets first, then fine |
| --- | --- | --- | --- | --- |
| What it is | One number at a time (the overall, or one group). A rung per score; each player sits on their rung and is moved along | Drag players into an order; the top gets about 85, the middle 74, the rest are interpolated | "Who is better, A or B?" until the order is settled; numbers derived as in B | Sort players into the guide's bands (below, typical, above, best), then adjust inside |
| Speed, 20 to 60 players | One move per player who is wrong; nothing to do for those who are right. A first rating of 40 is 40 placements | 40 drags in one long list, each past many rows | About n log2 n answers: 90 for 20 players, 350 for 60. Too many for a sitting | Two taps per player for the first pass; the second pass is A |
| Consistency | Neighbours are in sight, so order and distance are judged together. Ties are natural (same rung) | Order is exact, but distances are invented: equal steps between everyone, no ties, no "these three are the same" | Order only, and people answer in circles (A over B, B over C, C over A) that have to be resolved | Coarse: everyone in a band gets the same number until refined |
| Keeps the narrow band | Shown, not forced: the bands are drawn on the scale and the spread is measured. Needs a nudge when the group is wide | Forced by construction. Best at this | Same as B | Bands are the guide's, so the first pass lands inside them |
| Phone | A vertical ladder scrolls naturally; the player in hand is moved from a bar by the thumb | Reordering a 40-row list by drag on a phone is the worst case of drag | Best: two big buttons | Good: one tap on a band |
| Tap and keyboard parity | One move ("put X on rung n") for drag, tap, +/- and arrow keys | "Move up one" exists but 20 presses to cross the list | Tap only by nature | Tap only by nature |
| Several organizers | A move rewrites one player. Two people collide only on the same player | A move renumbers many players: every reorder touches rows someone else may be editing, and floods the history with changes nobody decided | Answers would have to be stored and merged to be shared: a new resource | As A |
| Contract change | None | None, but one save would log most of the group every time | New: comparisons as data, or they are lost on reload | None |

## The choice: A, with D as its first pass and C as a way to place one player

**The scale is the surface.** It is the only candidate where one gesture changes one player, which is what the stored data, the history and two organizers working together all need, and the only one where order and distance are judged in the same look. A rung is a whole number, so the scale is exact (no collisions to resolve, no rounding on drop) and reads as its own histogram: the group's spread is the shape of the ladder. Players on the same rung are, by the guide's swap test, interchangeable; that sentence is the whole instruction.

**The bands are the first pass (D).** The guide's bands are drawn on the scale, and a player in hand has one button per band ("Típico 74", "Acima 79"). Someone with no rating sits in a tray above the scale, never at a made-up number; placing one selects the next, so a new group is rated at about two taps a player and then tuned by nudging.

**Either-or is how one player is placed by comparison (C).** "Compare" asks who weighs more, the player in hand or one already on the scale, and halves the range with each answer: five answers at most among 32 players, and "about the same" ends it on that rung. It keeps what is good about the question (nobody has to think of a number) without needing all the answers of a full sort, and without storing them: the result is one ordinary move.

**B is rejected as an editor and kept as one explicit action.** Deriving every number from the order throws away distance and ties and rewrites the group on every drag. But its strength, forcing the band, is real, and the owner's own group was rated before the band was decided. So the scale measures the spread and, when the typical player is off 72 to 76 or the best is more than about 11 above them, offers **"Ajustar à faixa"**: one asked-first action that moves the middle into the band and shrinks the distances above and below until the best is about 85 and the lowest about 62. The order is kept; players who were close may tie. It is a change to the draft like any other, so it is saved or discarded with the rest.

Also rejected: a continuous axis with avatars placed by pixel (collisions at 360 px, and a position that is not a number); a second draft or live writes for the scale (see below); storing comparisons.

## What was built

`apps/web/src/routes/app/-shared/skill/rating-editor/`, opened by the "Régua" button in the attribute table's toolbar (the list and the table, in the group's Jogadores and in a pelada), for whoever has `ratings.edit`. It loads on demand with its own message area (`ratingScale.*`). The table stays as it is.

- **One number at a time**: the overall by default, or one attribute group, picked from chips. A group's scale shows the players whose position counts it.
- **The ladder**: a rung per score over the range the group uses (never less than 62 to 89), the guide's bands named, the typical band tinted, the median marked, and a line that says how many are rated, the median and the range. Each player is a chip with their avatar.
- **One move**, `place(player, score)`, which is `setOverall` or `setGroup` in the domain (a detailed group keeps its shape, the groups move together under the overall). It is reached by dragging a chip to a rung (a finger holds first), by tapping a chip and then a rung, by the -1 and +1 buttons or a band button in the player's bar, and by the arrow keys on a chip (up and down one point, Page Up and Page Down five).
- **The player in hand**: place in the group, who shares the rung, the Nota, what the number was before with a way back for that player alone, the bands, "Comparar" (the either-or placement) and "Atributos" (the same slider editor the table opens, for the groups and details). A bar at the bottom on a phone, a column on the right from about 900 px of room.
- **Times de teste**: the teams the balancer would make now from everyone on the scale, with the draft applied. The balancer reads the Nota, so the draft overall is run through the same blend (`ratingWithOverall` in `@repo/domain`: peers and results keep their say). It shows the line-ups and each team's average, not a spread: teams balanced on the numbers being edited are level by construction, so the check is the organizer's eye ("if these teams do not look even to you, a number is wrong"). Tapping two players is the swap test: what the swap does to both averages and what a gap of that size means in the guide's words. A sheet on a phone and tablet, beside the scale when wide.
- **The table's draft, shared**: the scale edits the same draft the table does and is saved by the same "Salvar" (`saveAttributes`, one batch, one snapshot per player). Switching between the two keeps the work. Nothing is written live from the scale, by the product owner's rule for whole-group edits (architecture.md 19).
- **Several organizers**: saved changes from someone else arrive live and move chips the organizer has not touched. For a player they have touched, the draft remembers what the stored attributes were when the edit began; if those change underneath, the chip and the save bar say so, and the player's bar offers "take the saved one" or "keep mine". No contract change: `saveAttributes` is still last-write-wins per player for two saves in the same moment, and both remain in the history.
- **Explanations** are behind the "?" in the header and in the test teams, each with a way into the guide.

## Side decisions

- **`neutralScore` is 74, not 70** (its own commit). It is what an unrated player counts as when a number cannot be avoided (the balancer, a team's average) and where an unset slider rests. At 70 an unknown player was balanced as clearly below typical, and a first touch of the slider started below the band. It changes how unrated players are balanced in live groups, so it is the owner's to confirm.
- **The mock seed fits the band**: `74 + (stars - 3) * 5.5` in place of `70 + (stars - 3) * 12` (58 to 94 became 68 to 85). The Fut Macacos import is the real group's own numbers and is left alone; "Ajustar à faixa" is the tool for it.

## Room for the app checking ratings against results

The later idea in the row's notes: the app tells an organizer when their numbers overstate or understate differences, judged by results. The scale leaves two places for it. A per-player signal ("wins more than his number says") belongs on the chip and in the player's bar, beside the Nota, whose results part already carries exactly that evidence per player. A group-wide signal ("your gaps are about 1.6 times what results support") belongs in the line that measures the spread, and its remedy is the same asked-first rescale as "Ajustar à faixa", with a factor taken from results in place of the guide's anchors. Neither needs the editor to change shape; both need a projection in `@repo/domain` over finished matches and the sides' ratings at the time, which is the real work and is out of scope here.
