# What does not make sense (C26.4)

2026-12-12, read from `staging` at `59f29c8`. Analysis only: no code, schema or contract was changed. Every finding was checked in the code at the lines cited and against `docs/architecture.md`'s decided and rejected lists; where something was decided on purpose, the finding says so and says why it still deserves a second look. Nothing was run against production.

Words used below: "the contract" is `packages/domain/src/contract.ts`; "the handlers" are `packages/mocks/src/backend.ts`, which the real API runs (architecture section 10); "rule 2" is `docs/backend.md`'s "learn a shape one release, write it the next".

The people of the journeys: **Ana** organizes Quinta, **Bruno** plays there and pays per day, **Marcos** pays monthly, **Carlos** is a goalkeeper hired from outside, **Duda** left Quinta, **Edu** plays only in Sabado, **Rita** manages a venue, **Paulo** operates the board but not the caixa, **Lia** organizes a group in Manaus.

## The fifteen, on one page

| # | What does not make sense | Kind | Asked of the owner |
| --- | --- | --- | --- |
| 1 | Players per team has four owners and the court a match is played on is not one of them; a team keeps formations for one size only | Model | Per-size formations and a match sized by its court, per-size formations only, or one size a day said plainly |
| 2 | An avulso is charged twice for one day: the group's drop-in fee and a part of the court | Model, money | One way to pay per day: the court part, the fixed fee, or a choice per group |
| 3 | After Person and Player, the contract still names people three ways: `playerId` fields that hold a Person, `membershipId` on nine commands, `groupId` beside a Player that already says its group | Model, API | Rename in the same release that drops the old shape (P3), or leave and document |
| 4 | `conflict` means four different things and the screen says "this changed while you looked" for all of them | API | Add a typed `reason` to every refusal, split the code, or leave |
| 5 | One kick-off has three clocks: the venue's (fixed to Sao Paulo, no command sets it), the group's, the championship's | Model | The venue owns the zone, the group owns it, or keep three with one rule |
| 6 | A day cannot be reopened or un-cancelled, while seven of the ten restore commands have no caller in the app | API | Add `reopenSession` and `reinstateSession`, add only reopen, or leave |
| 7 | A pelada's settings are spread over nine commands that overlap: capacity in two, the place in two (one compare-and-set, one not), the start in two | API | One command per fact, or one compare-and-set command for the sheet |
| 8 | An own goal's `teamId` means the scoring team in `recordMatch` and the conceding team in `recordOwnGoal` and `amendEvent` | API | Make `recordMatch` say it as the log does, or rename the field |
| 9 | Commands that do several things and ask for ids "in case": `finishSession` (poll, court expense, and the money depends on who taps), `decideApplication`, `answerInvitation` | API | Split the money out of finishing; make the "in case" ids a union |
| 10 | Other people's rows live inside one row: ballots in the poll, applications in the call, teams, players, stages and settings in the championship | Model | Ballots and applications as rows of their own, only ballots, or leave |
| 11 | "The best of" is modelled twice: a pelada's poll closes by a written row after 48 hours, a championship's by a derived stamp after 7 days, in two resources | Model | One poll model with a context, or keep two and align the close |
| 12 | "This belongs to a pelada or a championship" is spelled seven ways; the caixa uses two optional ids that may both be set | Model | One `Occasion` union everywhere, only in the caixa, or leave |
| 13 | Three things are called an invitation, three a guest, two "hired" | Names | Rename in code and contract, in the docs only, or leave |
| 14 | One championship is `competition`, `championship` and `cup`; a `Match` is also a `game`; "campo" is a court, a format, a view, a venue's address and a pelada's screen | Names, screen | One word per thing in the API and on screen, screen only, or leave |
| 15 | The contract carries two generations with no mark, and the named queries are two APIs under one name | API | A `deprecated` mark with a removal release; split agent queries from page queries |

Further candidates that did not make the fifteen are listed at the end.

---

## 1. Players per team has four owners, and a team's formations know only one size

This is the owner's example. He understood it correctly: it does not exist yet.

### Journey

Ana's Quinta rents two courts at the same venue on Thursdays: Quadra 1 is society, seven a side; Quadra 2 is futsal, five a side. She schedules the pelada, ticks both courts and sets "7 por time". The label shows a small warning that one court is played with 5. She builds three teams; Azul keeps two formations for seven (3-2-1 and 2-3-1, with people dragged to where they like to stand).

The second match goes to Quadra 2. Ana opens Azul's lineup and steps the size down to 5. The sheet now says Azul's formations are for 7 and offers none: she picks 2-2 from the plain list, and next week she picks it again, because a formation chosen at another size is never kept. If she instead changes Azul's size on the Times tab, Azul's two saved formations for seven are deleted on the spot, and stepping back to 7 does not bring them back. She also cannot play both courts at once: the app allows one live match a day.

### How it is today

Who holds "players per team":

| Where | Field | What it is | File |
| --- | --- | --- | --- |
| Court | `Court.playersPerTeam` (optional; absent is the format's 5, 7 or 11) | What the court is played with | `packages/domain/src/venue.ts:46`, `formatTeamSize` at `:31` |
| Usual day | `UsualSlot.playersPerTeam` (optional) | The group's override of the court on that weekday | `packages/domain/src/group.ts:105` |
| Pelada | `Session.playersPerTeam` (required) | "A default for this day's teams and matches", copied when scheduled | `packages/domain/src/session.ts:79` |
| Each team | `lineup.slots.length` | The team's real size; nothing else stores it | `packages/domain/src/lineup.ts` (the `Lineup` refinement: one slot per place plus the goal) |
| Championship | `Competition.playersPerTeam` (required, enforced) | Every roster must be exactly this size | `packages/domain/src/competition.ts:471`, refused at `packages/mocks/src/backend.ts:5110` |

Where a formation lives: the one in use is the lineup's own (`Lineup.formation`); the others are `BoardTeam.formations.saved` (`packages/domain/src/session.ts:406`). They are tied to the team's current size in four places:

- `formationsOf` leaves out every saved shape whose size is not the lineup's (`packages/domain/src/team-formations.ts:45-47`), and the next write stores only what it listed (`:70`), so they are lost.
- The team's size stepper deletes the list outright: "Another size plays none of the kept formations" (`apps/web/src/routes/app/-shared/lineup-editor/team-formations.tsx:59-66`, `formation-picker.tsx:101`).
- A match lineup of another size cannot use or add to the team's list (`apps/web/src/routes/app/-shared/lineup-editor/kept-formations.tsx:52-56`, message `team.formations.otherSize` in `packages/i18n/src/messages/pt-BR/squad.ts:115`).
- `updateCompetition` with a new size "drops the formations a team kept for the old one" (`contract.ts:2045-2051`).

What a pelada with two courts of different sizes does today:

- It can list both, and more venues too: `Session.places` holds up to eight venues with their courts (`packages/domain/src/place.ts:14`, `session.ts:57`). So the answer to "one venue or more" is: a default venue and court, plus an optional list.
- The day has one number. The only trace of the other court is a warning on the label (`courtSizesApart`, `packages/domain/src/play.ts:161`; architecture section 18, "When a day is played": "a day may differ on purpose").
- Every team is built at the day's number: the balancer (`teamSetups`, `packages/domain/src/balancer.ts:290`), the next-match proposal (`packages/domain/src/rotation.ts:628`) and the match-up (`apps/web/src/routes/app/pelada/$sessionId/-shared/match-up/use-match-up.ts:369`, `:444`).
- A match is stamped with its place (`MatchContext.place`, `packages/domain/src/match.ts:73`), but nothing reads that court's size: the sides go in at whatever size the teams have.
- Only one match is live at a time (architecture section 18, "One live match per session"; section 17 lists "two matches at once in one session" as an open gap). Two courts cannot be played in parallel.

Checked against the record: architecture section 18 says "A team keeps several formations" and "Defaults: a session's team size starts from its court's when scheduled and is editable". Neither says formations are per size, and nothing rejects it. The single day-wide number was a simplification, not a decision against per-court sizes.

### The right model

One owner per fact. The court says what it is played with; a match is played on a court, so the match knows its size; a team keeps what it likes for each size.

```ts
// A match is sized by where it is played, stamped at kick-off like its place and goal limit.
MatchContext.session = { place, goalLimit, playersPerTeam: TeamSize, sides }

// The day's number becomes an override, not a default that hides the courts.
Session.playersPerTeam?: TeamSize   // absent: each match takes its court's own

// A team keeps formations per size; the lineup in use is one of them.
BoardTeam.formations?: {
  bySize: Partial<Record<TeamSize, { saved: Shape[]; at: number; noDefault?: true }>>
}
```

- Starting a match on a five-a-side court lines each side up in its default formation for five; the people past five go to the bench (`reshapeLineup` already does this).
- Changing a team's size switches to that size's entry and keeps the others.
- Team suggestions for a day with courts of two sizes use the larger (nobody is left out of a team) and say so.
- Two live matches at once is the gap already on the list (section 17); per-court sizes make it worth closing, since the model then has everything a second court needs.

### Cost

- **To change**: `BoardTeam.formations` gains a shape (additive, learned one release and written the next, rule 2; old rows read as the entry for the team's current size, so no migration of stored rows). `MatchContext` gains one optional field. `Session.playersPerTeam` becoming optional is a contract change to `createSession` and `setSessionRules`. Screens: the formation editor, the lineup sheet, the match-up, the schedule sheet's warning. Domain: `team-formations.ts`, `rotation.ts`, `balancer.ts`.
- **To leave**: every group with courts of two sizes re-picks formations on every match that changes court, loses saved formations when a team is resized, and reads a warning that offers no fix.

### Decision

Should a team keep formations per size and a match take its size from its court (recommended), keep formations per size only and leave the day with one number, or leave it and say on screen that a pelada has one size?

---

## 2. An avulso is charged twice for one day

### Journey

Quinta charges R$ 25 per day to those who do not pay monthly, and its court costs R$ 280. Thursday ends with 14 present: 8 monthly, 5 avulsos (Bruno among them) and the keeper the group pays, a member billed `hired`. Ana opens the wrap step. It shows two cards: "Rateio do campo" and "Avulsos de hoje". She taps both, as the screen invites. Bruno now owes R$ 20 (his fourteenth of the court) and R$ 25 (the drop-in fee): R$ 45 for one night. On Friday he asks why; Ana has to reverse one of the two for five people, by hand, in the caixa.

On Saturday Quinta also plays futsal at a cheaper court. The drop-in fee is still R$ 25: the group has one.

### How it is today

- The court split charges "everyone else present": only `monthly` and `hired` are left out (`packages/domain/src/court-split.ts:36-40`). A `dropIn` member pays a part.
- `chargeDropIns` charges every present member billed `dropIn` the group's `dropInFee` (`packages/mocks/src/backend.ts:4473-4503`).
- The wrap step offers both, side by side, with nothing saying they are alternatives (`apps/web/src/routes/app/pelada/$sessionId/campo/-index/wrap-step.tsx:197` and `:241`). `finishSession` records the court split by itself when the actor may edit the caixa (`backend.ts:3441-3443`), so the first charge may already stand when the second card is tapped.
- The fees are the group's: `Group.dropInFee`, `Group.monthlyFee` (`packages/domain/src/group.ts:159-160`). A usual day and a pelada have no price of their own for a player.

Checked against the record: the court split was decided on 2026-12-08 (C20.5; architecture section 20, "Members and how they pay"): "the parts of those who pay per day are theirs". That sentence makes the court part the avulso's price for the day. The drop-in fee predates it and was never removed or reconciled; the architecture lists both ("drop-in fees and the court split charge those present"). So this is two decisions that overlap, not one decision.

### The right model

A group says once how someone who pays per day pays, and the day offers exactly that:

```ts
Group.perDay:
  | { kind: 'courtShare' }                    // their part of the day's court (today's split)
  | { kind: 'fixed'; fee: Centavos }          // a fixed fee; the court is the pot's
  | { kind: 'none' }

UsualSlot.perDayFee?: Centavos   // only with 'fixed': this weekday's own fee
Session.perDayFee?: Centavos     // copied when scheduled, editable, like the court cost
```

With `fixed`, the court expense is paid and carried by the pot, and those who pay per day are charged the fee (which is what a fixed fee means: the group prices the day, and the pot takes the risk). With `courtShare`, there is no drop-in fee and "Avulsos de hoje" does not exist. The wrap step shows one card.

### Cost

- **To change**: a new group field (rule 2), `setGroupFees` and the fees screen, `courtSplit` (leave out `dropIn` when the group is `fixed`), `chargeDropIns`, the wrap step, the group's "Sobre" fees text. No stored ledger entry changes: entries are append-only and stay as charged. Existing groups need a default: `courtShare` where `dropInFee` is 0, `fixed` otherwise, confirmed by each organizer.
- **To leave**: real people are overcharged in production whenever an organizer taps both cards, and the fix is five manual reversals. This is money, where the app's own rule is that nothing is guessed.

### Decision

Is someone who pays per day charged a part of the court, a fixed fee, or whichever the group chose (recommended), and may a usual day have its own fee?

---

## 3. After Person and Player, the contract still names people three ways

Person and Player was decided on 2026-12-10 and is being built (P3b is held on a branch; `docs/backlog.csv` C24.16). This finding is not about the transition: it is about what will still be wrong once P3 has dropped the old shape, unless it is fixed in that same step.

### Journey

Rita manages Arena Centro and makes her partner Jonas a manager too. The web app calls `addClubManager` with `playerId`. Jonas has Players in two groups and one Person. Which id goes in? The field's name and its branded type say a Player's; the handler compares it with the actor's Person id. An agent reading the contract (the app is meant to be driven by agents) sends one of Jonas's Player ids from `groupPlayers`: it is stored, and Jonas is not a manager, because he is recognised by his Person id.

Ana, meanwhile, rates Bruno. `setAttributes` asks for a `membershipId`. The glossary says a Membership is "derived from Players, never written from P2 on". She is editing a field of the Player, addressed by the id of a row that no longer exists.

### How it is today

- **`PlayerId` fields holding a Person.** `Club.managers` is `PlayerId[]` (`packages/domain/src/venue.ts:158`); `addClubManager` checks `club.managers.includes(actor)` where the actor is a Person (`backend.ts:2884-2889`). `inviteToGroup` stores `playerId: PlayerId.parse(person?.id ?? player.id)` with the comment "The invitee is a Person, whose id fills `playerId` too" (`backend.ts:5771-5776`). The design says rows outside any group "keep their field names and hold the Person's id from P2. P2 renames them" (`docs/design/person-player.md`, section 10a): the rename did not happen. The same holds for `inviteToCall`, `decideApplication`, `withdrawApplication` (`contract.ts:1736-1784`), `PlayerAvailability.playerId`, `Venue.addedBy`. The ids are branded exactly so "a PlayerId can never be passed" where another id belongs (`packages/domain/src/ids.ts:4`); here the brand is defeated with a `parse`.
- **`membershipId` on commands.** `createGroup`, `addPlayers`, `setAttributes`, `saveAttributes`, `setPlaystyles`, `joinByInvite`, `decideApplication`, `answerInvitation`, `inviteToGroup` (`contract.ts:433`, `:454`, `:610`, `:629`, `:645`, `:896`, `:1744`, `:1767`, `:2397`). The caller mints an id for a row that is now a field of the Player (`Player.membershipId`, `packages/domain/src/player.ts:233`).
- **`groupId` beside a Player.** A Player "belongs to one group for good" (architecture section 6), yet `reviewPlayer`, `vouchFor`, `addCharge`, `setTie`, `mergePlayers` take `groupId` and `playerId` (`contract.ts:1643`, `:1664`, `:1537`, `:648`, `:585`): the input carries what the server derives, and the two can disagree.
- **Three ids for "me"**: `whoAmI` answers `playerId`, and per group `membershipId` and `memberPlayerId` (`packages/domain/src/queries.ts:393-413`).
- **The reader of a Player's standing lives in the mock package**: the schema says "Read only through `@repo/mocks` `standing.ts`" (`packages/domain/src/player.ts:214`, `player-standing.ts:33`). A rule of the model outside `@repo/domain` contradicts architecture section 1 ("one TypeScript domain owns every rule").

### The right model

```ts
// Outside any group: a Person, named as one.
Club.managers: [PersonId, ...PersonId[]]
addClubManager({ clubId, personId })
inviteToGroup({ invitationId, groupId, personId, linkPlayerId? })
decideApplication({ callId, personId, ... })

// Inside a group: the Player, which says its group.
setAttributes({ playerId, changeId, attributes })
reviewPlayer({ reviewId, playerId, about?, overall, attributes })
addCharge({ entryId, playerId, amount, reason, ... })

whoAmI -> { personId, groups: [{ groupId, playerId, role }] }
```

### Cost

- **To change**: field renames across about twenty commands and six row shapes. Under rule 2 each rename is "accept both, then drop the old", which P3 is already doing for the old commands; riding with P3b and P3c costs one more pass through the same files, later it costs a second three-release cycle. Stored rows: a row upgrade for `clubs`, `groupInvitations`, `availabilities`, call applications (rename the key). `standing.ts` moves into `@repo/domain` with the handlers' planned move (section 17).
- **To leave**: every agent and every future engineer must know by heart which `playerId` is a Person. The branded ids, the contract's main type-safety device, stop meaning what they say exactly where a mistake gives someone the wrong rights.

### Decision

Should P3 also rename the person-naming fields (recommended, while the contract is open for it), be finished as planned with the renames as a later wave, or leave the names and document which `playerId` holds a Person?

---

## 4. `conflict` means four things and the screen gives one answer

### Journey

Ana invites Edu to Quinta. Edu said no two weeks ago, so the group may not ask again for 30 days. The API refuses with `conflict` and the message "They said no not long ago". The screen shows: "Isso mudou enquanto você olhava. Confira e tente de novo." Ana checks, sees nothing changed, tries again, and gets the same sentence. Nothing tells her that the answer is "wait until the 26th".

The same sentence appears when Rita removes the last manager of a club, when Ana saves one team draft too many, when Paulo cancels a pelada that is already live, and when two organizers really did edit the same team. Only the last one is what the sentence says.

### How it is today

- `ApiError` is a code and an English message (`contract.ts:2509-2523`); eight codes.
- The handlers refuse with `conflict` 219 times (against 121 `invalid`, 69 `forbidden`, 18 `notFound`). Under that one code there are four different things:

| What happened | Example | What the caller should do |
| --- | --- | --- |
| Someone else changed it (compare-and-set) | "Someone moved this match" (`backend.ts:3919`) | Read again, retry |
| The thing is in a state that never allows it | "Only a scheduled session can be cancelled" (`:3335`) | Stop; offer something else |
| A rule or a limit | "They said no not long ago" (`:5770`), "Too many drafts" (`:3582`), "A club keeps at least one manager" (`:2897`) | Explain; maybe wait |
| The caller's id is taken | "This match id is taken" (`:1170`) | Mint another id and resend |

- The web app shows one sentence per code (`apps/web/src/lib/data/errors.ts:9-20`; `packages/i18n/src/messages/pt-BR/common.ts:11`). It cannot do better: the reason exists only as English prose, which the no-literal-text rule forbids showing.
- The domain already knows how to do this well in a few places: `stagesProblem`, `slugProblem`, `gameDateProblem`, `matchTimesProblem` return typed codes. They stop at the wire.

Checked against the record: nothing in the architecture decides the error shape beyond "errors and permission denials" being answered; this is an omission.

### The right model

```ts
ApiError = {
  error: {
    code: 'invalid' | 'unauthenticated' | 'forbidden' | 'notFound'
        | 'stale'      // compare-and-set lost: read again
        | 'refused'    // a rule or a state says no: `reason` says which
        | 'idTaken' | 'simulated' | 'unavailable' | 'limited'
    reason?: RefusalReason     // a closed union, per command: 'declinedRecently' | 'lastManager' | ...
    detail?: { until?: Instant; limit?: number; field?: string }
    message: string            // for logs and agents, never shown
  }
}
```

Each command declares the reasons it may give, beside its permission in `command-permissions.ts`, so the typed client knows them and `@repo/i18n` has one message per reason, type-checked like every other id.

### Cost

- **To change**: additive on the wire (`reason` is new; `conflict` can stay as an alias of `stale` and `refused` for one release). The work is going through 219 refusals and naming each one: mechanical, large, and the best documentation the API could have. Screens gain a message per reason over time; the generic sentence stays as the fallback.
- **To leave**: every rule refusal lies to the person ("this changed"), invites a retry that cannot work, and makes an agent loop. It also hides real compare-and-set losses among rule refusals in the counts the roadmap wants from production ("refused replays").

### Decision

Should every refusal carry a typed reason with `conflict` split into "stale" and "refused" (recommended), only the split, or leave it?

---

## 5. One kick-off has three clocks

### Journey

Lia organizes a pelada in Manaus, an hour behind Sao Paulo. Her group's clock is Manaus (the Geral tab shows it; the command that sets it, `setGroupTimeZone`, is described in architecture section 21 for the release that writes it and is not in the contract on `staging` yet), and every screen of her group reads 20h. Then she opens the venue's agenda to see whether the court is free: her pelada sits at 21h. The price list charges her the 21h rate. She looks for the venue's time zone to fix it: there is no such setting, on any screen, for anyone. (The agenda and bookings are a closed area in production today, `apps/web/src/lib/unfinished.ts:23`; this is what opens with them.)

She creates a championship. Its dates are typed on the championship's own time zone, which a setting lets her change to anything; its games, though, are shown on the group's clock.

### How it is today

- `Venue.timeZone`: "times at the venue are its wall-clock times", default `America/Sao_Paulo` (`packages/domain/src/venue.ts:184`). `createVenue` writes the constant (`backend.ts:2726`); neither `createVenue` nor `editVenue` has the field (`contract.ts:728-760`). The agenda grid, bookings, weekly series and prices all read it (`apps/web/src/routes/app/campo/$venueId/agenda/-index/time-grid.tsx:181-206`, `booking-sheet.tsx:82-107`, `venue.ts:300-306`).
- `Group.timeZone` (`packages/domain/src/group.ts`, read through `groupTimeZone`): "every day boundary of the group follows it" (architecture section 21, "A group's clock"). Its command, `setGroupTimeZone`, is announced there and absent from the contract on `staging`.
- `Competition.timeZone`: its own, in its settings, the clock of `startsAt` and `endsAt` (`packages/domain/src/competition.ts:416`); yet "a championship's games follow its group's clock as its page does, not `Competition.timeZone`" (architecture section 21).
- `UsualSlot.startTime` is documented as "Local start time at the venue" (`group.ts:92`) and read on the group's clock (`apps/web/src/routes/app/-shared/schedule-sheet.tsx:50-62`).

Checked against the record: the group's clock was decided (C25.14, C25.16) and is right for what is the group's (the caixa's months, statistics periods). The venue's zone was never made settable, and the championship's zone predates the group's. Three fields now answer "what time is it where this is played".

### The right model

A place is in one time zone; that is a fact about the place, like its address. People who play there read its clock.

```ts
Venue.timeZone            // set from the pin when created, editable with the address
Group.timeZone            // kept: the group's calendar (caixa months, statistics, "this week")
Competition.timeZone      // removed: its dates are on its group's clock, or its main venue's for an open one

timeZoneOf(session)  = venue(session.venueId).timeZone ?? group.timeZone
timeZoneOf(match)    = venue of its place
```

For almost every group the two are the same and nothing changes. Where they differ (a group that travels, a venue across a zone line), a kick-off is shown on the clock of where it is played, which is what a person at the gate reads on their phone.

### Cost

- **To change**: `editVenue` gains `timeZone` (additive); a row upgrade sets each venue's zone from its pin or from the groups that play there (two live groups today, both Sao Paulo, so the upgrade is a no-op in production now and gets harder with every new city). `Competition.timeZone` stops being written, then stops being known (rule 2). `PageClock` and `ItemClock` take the zone from one reader.
- **To leave**: the first group outside Brasilia time sees a venue agenda and prices an hour or two wrong with no way to fix them. That is a production bug waiting for a city, not a matter of taste.

### Decision

Should the venue own the time zone of what is played there, with the group's kept for its calendar and the championship's removed (recommended); should the group's zone rule everything and the venue's be dropped; or keep three and only make the venue's settable?

---

## 6. A day has no way back, while seven restore commands have no caller

### Journey

Paulo runs the board. Between two matches he opens the pelada's home to check who is waiting and taps the button that ends the day; it is one tap with no question. The day is finished: the poll opens and the group is told; had Ana tapped it, the court expense would also be in the caixa. There is one more match to play. The app has no "reabrir": Paulo records the last match "afterwards", without the clock, the live board or the rotation.

On Wednesday Ana cancels Thursday's pelada because of rain; an hour later the sky clears. Fourteen people had answered. There is no un-cancel: she schedules a new pelada, and everyone answers again.

### How it is today

- `startSession`, `finishSession` and `cancelSession` have no opposite in the contract (`contract.ts:1041-1082`); no screen offers one (the only "Não dá para reabrir" texts are the polls'). The home's button calls `finishSession` at once, under the comment "Closing the day tells people and has no way back" (`apps/web/src/routes/app/pelada/$sessionId/-index/quick-actions.tsx:275-284`). `cancelSession` gives the court booking back, which is also not undone.
- A match has all of them: `reopenMatch`, `discardMatch` and `restoreMatch`, `resetGame` (`contract.ts:1240-1268`).
- The contract has ten restore commands. Three are the "Desfazer" of a one-tap removal and are called (`restoreMatch`, `restoreMedia`, `restoreTeamDraft`). Seven appear nowhere in `apps/web/src`: `restoreSession`, `restoreCompetition`, `restoreGroup`, `restoreVenue`, `restoreMember`, `restoreMediaNote`, `restoreVenueMedia`; architecture section 8 says of the first four "the app offers none, because a deletion is confirmed before it is made".
- Architecture section 9 already speaks of a day being "finished, reopened or corrected" when it lists what moves a group's history version. The read model expects a reopen that the write model lacks.

Checked against the record: section 19 decides "what cannot be put back by hand asks first", and names `reopenMatch` as kept because "'Fim de jogo' is one big unconfirmed tap". Finishing a day is a bigger tap with larger consequences (a poll, money), and cancelling loses fourteen answers. Neither was rejected; they were not considered.

### The right model

| Command | Allowed when | What it does |
| --- | --- | --- |
| `reopenSession({ sessionId })` | finished, by `board.operate` | Back to live. The poll stays open with its ballots; a court expense that stands stays (the caixa is the record) |
| `reinstateSession({ sessionId })` | cancelled, before its start, by `session.manage` | Back to scheduled with its answers. The court is not taken again (as with restore) and the screen says so |

And the reverse question for the deletions: a command no client calls is still a public promise, tested by nobody. Either the app offers "restaurar" somewhere (a group's deleted peladas, for 30 days), or the seven are operator tools and leave the public contract.

### Cost

- **To change**: two commands, two handlers, two buttons with a short question; the history version already moves on a reopen by design. No stored shape changes.
- **To leave**: a mis-tap ends the live day for everyone, and a cancelled day costs every answer. Both are one-tap losses of real work, the exact case section 19 keeps ways back for.

### Decision

Should a finished day be reopenable and a cancelled one reinstated (recommended), only reopened, or neither; and should the restore commands no screen calls stay in the public contract?

---

## 7. A pelada's settings are nine overlapping commands

### Journey

Ana opens the pelada's settings sheet, changes the start, the limit of places and the court, and taps "Salvar". The sheet sends three commands. The third is refused because Paulo moved the court a minute ago; the first two are already applied. The sheet says one part failed. Ana does not know which half of what she typed now stands for the group.

An agent asked to "move Thursday to court 2" finds two commands that do it: `updateSession` (`place`) and `setSessionPlaces`. The first overwrites whatever is there; the second refuses if someone changed it. It picks the first one listed.

### How it is today

| Fact | Commands that write it | Compare-and-set |
| --- | --- | --- |
| Start | `updateSession.startsAt`, `setSessionTiming`, `setSessionTimes` (previous release) | no / yes / yes |
| Places limit | `updateSession.capacity`, `setSessionRules.capacity` | no / no |
| Default place | `updateSession.place`, `setSessionPlaces` | no / yes |
| Players per team, match length, rotation | `setSessionRules` | no |
| Name | `renameSession` | no |
| Address | `setSessionAddress` | no |
| Description | `setSessionDescription` | no |
| Court cost | `setSessionCourtCost` | no |

(`contract.ts:940-1023`, `:2352`.) `updateSession` is still in the contract with a web wrapper (`apps/web/src/lib/data/commands.ts:462`) that no screen calls. The comment on `setSessionRules` says "How the day is played, places included", meaning the capacity; "places" two commands later means venues.

The verbs across the whole contract follow no rule: `set*` (32), `change*` (6), `edit*` (5), `update*` (6), `save*` (2), `record*` (13), `register*` (1), `add*` (7). `registerPayment`, `recordExpense` and `addCharge` are the three kinds of one ledger. `editVenue`, `updateCompetition` and `setGroupIdentity` are the same operation (only the fields sent change) with three verbs.

Checked against the record: section 18, "One settings sheet for a pelada", decides the sheet with its Save button and "each changed part goes as its own command; a refused part stays to try again". So the partial save is known and accepted. What was not decided is that the parts overlap and that only some are compare-and-set. Section 5 says "a change to a shared, contended thing is compare-and-set": by that rule the capacity (it decides who waits) should be, and is not.

### The right model

One command per fact, one verb per kind of write:

| Verb | Meaning | Example |
| --- | --- | --- |
| `set` | Replace one value; `before` and `after` when contended | `setSessionTiming`, `setSessionCapacity`, `setSessionPlaces` |
| `edit` | Only the fields sent change (labels nobody contends) | `editSession({ name?, description?, slug? })`, `editVenue`, `editCompetition` |
| `change` | A list of before and after, all or none | `changeTeams`, `changeStages` |
| `record` | Append to a log | `recordGoal`, `recordPayment`, `recordCharge`, `recordExpense` |

`updateSession` leaves; `capacity` leaves `setSessionRules`.

### Cost

- **To change**: renames are the expensive kind of contract change under version skew (each needs both names for a release). Removing `updateSession` and the duplicate `capacity` is cheap and can go first; the verb table can be adopted for new commands at no cost and applied to old ones when each is next touched.
- **To leave**: two ways to do one thing, one of them unsafe, in an API meant for agents; and every new command picks its verb by feel.

### Decision

Should `updateSession` and the duplicate capacity be removed now and the verb table become the rule for new commands (recommended), should the old commands also be renamed in one wave, or leave it?

---

## 8. An own goal's `teamId` means opposite things in two commands

### Journey

Thursday's second match was not logged live. Afterwards Ana types the result, 3-2 for Azul, and marks Azul's third goal as an own goal by Laranja's Tiago. The form sends `recordMatch` with `{ teamId: Azul, scorerId: Tiago, ownGoal: true }`. Next day she notices it was the second goal and edits the line: `amendEvent` now wants `{ type: 'ownGoal', teamId: Laranja, playerId: Tiago }`. An agent, or the future native app, that learned the first shape sends Azul again: the goal moves to Laranja's score and the result flips to 2-3.

### How it is today

- `recordMatch.goals[]`: "`teamId`: the team the goal counts for; `scorerId`: who scored, or with `ownGoal` who put it in their own net, of the other team" (`contract.ts:1212-1218`). The handler flips it before storing (`backend.ts:3662-3669`: "Stored on the team of whoever put it in: the other one").
- `recordOwnGoal`: "`teamId` is the team of whoever put it in; it counts for the other side" (`contract.ts:1372-1383`; `backend.ts:4098-4102`). The stored event and `amendEvent`'s `PlayContent` follow this one, as architecture section 23 decides ("`teamId` is the team of whoever put it in, like every line about a player").
- The player's field also changes name: `scorerId` in one, `playerId` in the other.

Checked against the record: section 23 decided the stored meaning. `recordMatch` is the one place that departs from it.

### The right model

`recordMatch` takes the same content the log stores, so a goal typed afterwards and a goal typed live are one shape:

```ts
recordMatch.goals: Array<
  | { eventId; type: 'goal';    teamId; scorerId?; minute?; extraTime? }
  | { eventId; type: 'ownGoal'; teamId /* of whoever put it in */; playerId?; minute?; extraTime? }
>
```

### Cost

- **To change**: one input shape, one handler branch, one form. Under version skew the old shape (`ownGoal: true`) is accepted for one release. No stored row changes: the log was always right.
- **To leave**: a silent wrong score for whoever writes the second client. It costs nothing today only because one web app wrote both forms.

### Decision

Should `recordMatch` take its goals in the log's own shape (recommended), keep its shape with the field renamed `scoringTeamId`, or leave it?

---

## 9. Commands that do several things and ask for ids "in case"

### Journey

Paulo (board, no caixa rights) ends Thursday: the day finishes and the poll opens. The following week Ana ends it: the day finishes, the poll opens, and R$ 280 of court expense is split among those present and written to the caixa. Same button, same day of the week; money moved once and not the other time, and neither of them was asked. On the first Thursday nobody notices the court was never charged until the pot comes up short.

Ana then accepts Carlos's application to keep goal. The app mints an attendance id, a membership id and a team id, and sends all three. Two are thrown away. For a team applying to a championship, a different two.

### How it is today

- `finishSession({ sessionId, pollId, courtEntryId })` (`contract.ts:1073-1082`): finishes the day, opens the poll, and records the court expense "unless one already stands or the actor may not edit the caixa" (`backend.ts:3437-3460`, the permission check at `:3441`). Three writes to three resources, one of them money, decided by who is holding the phone.
- `decideApplication` requires `attendanceId`, `membershipId` and `teamId`, each "used if" (`contract.ts:1736-1755`). `answerInvitation` requires `attendanceId` and `membershipId` (`:1762-1775`). The call's kind decides which is used; the input does not say.
- `startSessionMatch` also rewrites the day's teams when `keepAsTeams` is true (`contract.ts:343-353`, `:1197-1200`).
- `chargeDropIns` and `chargeMonthly` go the other way: the server mints the ledger ids (`backend.ts:4491`, `:4521`), against the rule that "ids are generated by the caller" (section 5). They are safe on a resend only through the command id.

Checked against the record: the court expense on finish was decided (section 20: "`finishSession` records it as the court split unless one already stands, nobody was present, or the actor may not edit the caixa"). The second look it deserves: section 9 says money is "confirmed first" and section 19 that money has "no way back but a new statement". A money write that happens or not depending on the actor's rights, inside a command whose button says "Encerrar", is confirmed by nobody. `keepAsTeams` was decided too (section 18) and is coherent: the client sends the resolved sheets; it stays.

### The right model

```ts
finishSession({ sessionId })              // the day's status, and its poll (the poll id derived from the session id)
splitCourt({ entryId, sessionId })        // money: its own tap in the wrap step, by who may edit the caixa

decideApplication({ callId, personId, decision, price?,
  admit?:                                  // says what accepting creates, by the call's kind
    | { kind: 'session'; attendanceId; playerId }
    | { kind: 'competitionTeam'; playerId }
    | { kind: 'competitionEntry'; teamId; playerId }
})

chargeDropIns({ sessionId, entries: [{ entryId, playerId }] })   // the caller names who and brings the ids
```

The wrap step already has the "Ratear no caixa" button; finishing would simply stop pressing it for Ana. If the owner wants the split to stay automatic, the alternative is that `finishSession` is refused for someone who cannot edit the caixa while a court cost waits, so the outcome never depends on the actor silently.

### Cost

- **To change**: `finishSession` loses a side effect (a behaviour change organizers will notice: the wrap step must make the split the obvious next tap). The union on `decideApplication` is a new optional field accepted beside the three ids for a release. `chargeDropIns` with entries also lets the screen show exactly who will be charged before it is sent, which finding 2 needs.
- **To leave**: the court is charged or not by accident of who ended the day; the contract teaches callers to mint ids that mean nothing.

### Decision

Should finishing a day stop writing money (recommended), keep writing it but refuse when the actor cannot, or stay as decided; and should the "in case" ids become a union?

---

## 10. Other people's rows live inside one row

### Journey

Thursday ends and fourteen people vote for the best player within the same ten minutes. Each ballot is a write to the same `polls` row: the whole row is read, a ballot appended, the row written. They are serialised by the group's lock, so none is lost, but each voter's phone then reads the whole row again, with all fourteen ballots in it, voter ids included. Bruno opens the browser's network tab and sees who ranked him last. The architecture says nobody should: "never who ranked whom".

Six goalkeepers apply to Ana's call the same evening. Each application rewrites the one `openCalls` row. Carlos withdraws his while Ana is accepting another: the two commands touch the same row for unrelated people.

### How it is today

- `Poll.ballots` and `Poll.votes` are arrays in the poll row (`packages/domain/src/community.ts:38-41`); `CompetitionPoll.ballots` likewise (`competition-awards.ts:26-31`).
- `OpenCall.applications` is an array in the call row (`community.ts:146-170`); `applyToCall`, `decideApplication`, `inviteToCall`, `answerInvitation`, `withdrawApplication` all `touch` `openCalls`.
- `Competition` is one row holding its `stages`, `teams` (with every lineup), `players`, settings, places and dates (`packages/domain/src/competition.ts:455-492`); `changeCompetitionTeams`, `changeStages`, `changeCompetitionSettings`, `setCompetitionDates` each rewrite it. A pelada's teams, by contrast, are rows of their own (`teams`).
- The architecture admits the leak as a gap: "Ballots: a person their own ballot, everyone the projection, never who ranked whom. Not cut by the API yet inside the group" (section 10, "What the mock fakes"). It is not cut because it cannot be, short of rewriting the row per reader.
- The same document applied the right principle once: "Notes are rows of their own, so two annotators never overwrite each other" (section 24), and rejected "notes inside the media row".

### The right model

What one person writes, and what is read by different people under different rules, is a row.

```ts
ballots:       { id, pollId, voterId, ranking, voice, at }             // scope: the voter and the projection
applications:  { id, callId, personId, status, asks?, decidedBy?, at } // scope: the applicant and the call's managers
competitionTeams: BoardTeam & { competitionId }                        // as `teams` is to a session
```

The poll row keeps what everyone reads (kind, status, deadline); `bestOf` is served as a projection. Group slots, a venue's courts and rates, and a club's managers are small lists edited by one kind of person: they can stay inside their row.

### Cost

- **To change**: three new tables and resources (migrations, watched), row upgrades that move the arrays out, read rules per row (which become one line each), and the subjects' membership (a ballot belongs to its day). The largest of the fifteen in work. Ballots are the urgent third: they are the ones with a privacy promise. It is cheapest before stage B rebuilds reads by subject, since subjects are defined by a row's own fields.
- **To leave**: the anonymity the vote promises on screen is not true on the wire; applications contend with each other; every team edit of a championship ships the whole championship to every reader.

### Decision

Should ballots and applications (and a championship's teams) become rows of their own (recommended: ballots first), only ballots, or stay inside their rows with the leak accepted until row security?

---

## 11. "The best of" is modelled twice

### Journey

Ana closes Thursday's poll early: a row is written, the history version moves, every phone learns the result. On Sunday her championship ends; its vote for best player closes "by itself" seven days later, and nothing is written: no row changes, no version moves, each device works it out from its own clock. For the pelada exactly this was changed on 2026-12-11, because an answer counted from a closed poll never learns of a close that no write made. The championship kept the old way: once reads move to served answers by version (stage B), its awards are the one result that can go stale with nothing to tell a device so.

### How it is today

| | A pelada's best | A championship's awards |
| --- | --- | --- |
| Resource | `polls` (`Poll`, `community.ts:38`) | `competitionPolls` (`CompetitionPoll`, `competition-awards.ts:26`) |
| Ballot | `RankedBallot`, `bestOf` | The same |
| Open and closed | `status` on the poll, `closesAt` stored (`community.ts:20`, `:27`) | No status; `finishedAt` and `voteClosedAt` on the championship (`competition.ts:490-492`), read by `awardVote` |
| Closes by itself | 48 hours, **written** by `closeDuePolls` ("the close is written, not derived: only a write moves the day's history", section 18) | 7 days, **derived**: "nothing is written when the days run out" (section 11) |
| Commands | `submitBallot`, `castVote`, `closePoll` | `submitCompetitionBallot`, `closeCompetitionVote` |
| Id | `PollId` | `PollId` |

Checked against the record: section 11 says the championship's is "separate from `Poll`, whose readers stay pelada-only": a decision made to avoid touching the pelada's readers. Section 18's later reasoning (a derived close never reaches a device that holds an answer) applies to the championship word for word and was not carried over. The two rules now contradict each other inside one document.

### The right model

```ts
Poll = {
  id: PollId
  about: { kind: 'session'; sessionId } | { kind: 'competition'; competitionId }
  award: 'bestPlayer' | 'bestGoal' | 'bestKeeper'
  status: 'open' | 'closed'
  closesAt: Instant          // 48 h or 7 days: a number of the context, stored when it opens
}
submitBallot({ pollId, about, award, ranking })   // one command
closePoll({ pollId })                              // one command; the close is always written
```

### Cost

- **To change**: fold `competitionPolls` into `polls` (a row upgrade; the pelada's readers filter by `about.kind`, which is the cost section 11 avoided), two commands become aliases for a release. Smaller alternative: keep two resources and only make the championship's close written, with a `status` on `CompetitionPoll`.
- **To leave**: one concept with two lifecycles, and a known stale-screen bug on the championship side that was already fixed on the pelada side.

### Decision

Should the two polls become one model (recommended with finding 10, since ballots move anyway), stay two with the championship's close written like the pelada's, or stay as they are?

---

## 12. "This belongs to a pelada or a championship" is spelled seven ways

### Journey

Ana asks her assistant (an agent on the MCP endpoint) to record R$ 60 of bibs bought for the championship's final, which is played during Thursday's pelada. The web form would make her choose one of the two (one select, `apps/web/src/routes/app/-shared/ledger/expense-sheet.tsx:339-369`); the contract does not, so the agent sends both ids and the handler takes both (`backend.ts:4425-4427`). The pelada's caixa card counts R$ 60; the championship's card counts R$ 60; the group's total counts it once. The two cards together say R$ 120 was spent on bibs.

### How it is today

The same idea, "what this is about", is modelled separately each time:

| Row | How it says it | File |
| --- | --- | --- |
| `Match` | `context: { kind: 'session' \| 'competition', ... }` | `match.ts:64` |
| `Review` | `about?: ReviewAbout` (`session`, `match`, `competition`, `day`) | `review.ts:50` |
| `Media` | `context: MediaContext` | `media.ts:107` |
| `TeamDraft` | `context: TeamDraftContext` | `team-draft.ts:50` |
| `Booking` | `purpose: BookingPurpose` (`session`, `competition`, `other`) | `booking.ts:31` |
| `OpenCall` | its own `kind` (`session`, `competitionTeam`, `competitionEntry`) | `community.ts:146` |
| `LedgerEntry`, `PaymentClaim` | `sessionId?` and `competitionId?`, both optional, nothing forbids both | `ledger.ts:104-106`, `:124-126`, `:146-148`; `contract.ts:1486-1487` |
| `Invite` | `sessionId?` beside a required `groupId` | `group.ts:285` |

Five are discriminated unions with five names (`context`, `about`, `purpose`, `kind`); the caixa, where a wrong sum matters most, is the one that uses two optional fields. `AGENTS.md` asks for exactly the opposite: "model states as discriminated unions, make invalid states unrepresentable".

### The right model

```ts
// One value, one name, everywhere something is about an occasion.
Occasion =
  | { kind: 'session'; sessionId: SessionId }
  | { kind: 'competition'; competitionId: CompetitionId }

LedgerEntry.about?: Occasion          // one or none, never both
Media.about: Occasion
TeamDraft.about: Occasion
Review.about?: Occasion | { kind: 'match'; matchId } | { kind: 'competitionDay'; competitionId; date }
```

If a real expense does belong to both (the bibs), the honest answer is two expenses or none attached; a sum that counts it twice is not.

### Cost

- **To change**: the caixa's two fields become one (`about`), accepted beside the old pair for a release and refused when both are sent; a row upgrade for stored entries that carry both needs the owner's rule for which wins (count them first: a read-only query). The renames of `context` and `purpose` to `about` are cosmetic and can wait for each row's next change.
- **To leave**: a per-occasion caixa that can double count, and a new spelling each time a row needs to say what it is about.

### Decision

Should the caixa take one `about` and refuse both (recommended, with one shared `Occasion` type for new rows), all seven be aligned now, or leave it?

---

## 13. Three invitations, three guests, two "hired"

### Journey

Edu gets a notification: "Você tem um convite". It may be: a link someone pasted (`Invite`), Quinta asking him to join (`GroupInvitation`), or Quinta asking him to keep goal on Thursday (an invited application on a call). He answers the third with `answerInvitation`, which is not the command that answers a group invitation (`answerGroupInvitation`), nor the one for a link (`joinByInvite`).

Ana reads Quinta's roster: Fabio is under "Convidados". The architecture, section 6, says "a guest is a Player nobody claimed"; section 20 says "a guest is only someone an organizer marked as one". Fabio has an account and was marked a guest; Tiago has no account and is a full member. Which one is "the guest" depends on which file is open.

### How it is today

| Word | Meaning 1 | Meaning 2 | Meaning 3 |
| --- | --- | --- | --- |
| invite, invitation | `Invite`: a link with a code (`group.ts:279`; `createInvite`, `joinByInvite`, `revokeInvite`) | `GroupInvitation`: a group asks an account holder (`people.ts:262`; `inviteToGroup`, `answerGroupInvitation`, `withdrawGroupInvitation`) | A call's invitation: an application with status `invited` (`community.ts:83-89`; `inviteToCall`, `answerInvitation`, taken back by `withdrawApplication`) |
| guest | `PlayerAccount.kind: 'guest'`: no account (`player.ts:115`) | `MemberRole: 'guest'`: a role an organizer marks, "Convidado" on screen (`player-standing.ts:9`; `packages/i18n/src/messages/pt-BR/group.ts:14`) | "Played as a guest": someone on a day without being a member (architecture section 10, rule 2) |
| hired | `Billing: 'hired'`: a member the group pays (`player-standing.ts:24`) | A keeper hired from outside through a call: `Attendance.booked`, standing `visitor` (`session.ts:228`, `player-standing.ts:47`) | |

The named queries already avoid the first clash: they say `hasAccount`, not guest (`queries.ts:473`).

The two "hired" are not only words. The court split leaves out "a hired goalkeeper (paid to come)", but tests the membership's billing: someone with no membership "pays their part" (`packages/domain/src/court-split.ts:10-14`, `:35-39`). Carlos, hired from outside through a call, has a booked place and no membership, so as the code reads he is charged a part of the court for the night he was paid to keep goal; a member billed `hired` is not.

Checked against the record: the glossary (section 13) defines `Invite` and `GroupInvitation` but not the call's invitation, and does not define guest at all. With Person and Player the account kind disappears by design (a Player is linked or not), which removes meaning 1 of "guest" for free if the field is dropped rather than kept "required for the previous release" for good.

### The right model

| Thing | One name in code and contract | On screen |
| --- | --- | --- |
| A link with a code | `InviteLink` (`createInviteLink`, `joinByLink`) | Link de convite |
| A group asks a person | `GroupInvitation` (kept) | Convite |
| A group asks a person for a call | `CallOffer` (`offerCall`, `answerCallOffer`, `withdrawCallOffer`) | Proposta |
| No account | `unlinked` (a Player with no Person) | Sem conta |
| The role | `guest` (kept) | Convidado |
| On a day without belonging | `visitor` (the standing that already exists) | Visitante |
| A member the group pays | `Billing: 'paid'` | Pago pelo grupo |
| Hired from outside | `visitor` with a booked place | Contratado |

### Cost

- **To change**: names only, but contract names (each needs an alias for a release). The cheap first step is free: fix the glossary and the two contradicting sentences of the architecture, and never add a fourth meaning. The command renames can ride with finding 3.
- **To leave**: no person on screen is harmed today; every reader of the code and every agent pays a little, each time.

### Decision

Should the words be made one-to-one in the contract (recommended with finding 3's renames), in the glossary and docs only for now, or left?

---

## 14. One championship has three names, a match two, and "campo" five

### Journey

An agent is asked for "the table of Copa Quinta". It finds commands named `*Competition*`, a query named `championship`, another named `callCompetitions`, a subject called `cup:<id>`, a command `resetGame` next to `discardMatch`, and a review that may be about a `day`, which is not what the `day:<id>` subject or the `sessionDay` query mean by a day.

Marcos, on his phone, taps "Campos" on a venue and sees courts. In the pelada he taps "Campo" and gets a pitch with dots. In a championship's settings "Campo" is the eleven-a-side format. In the caixa "Campo" is an expense. The address bar reads `/app/campo/...` on a venue's page, which the app calls "local", and `/app/pelada/.../campo` on the live screen.

### How it is today

- **Championship**: resource `competitions`, type `Competition`, commands `createCompetition`, `changeCompetitionTeams`; modules `competition.ts` and `championship.ts`, `championship-phases.ts`, `championship-game.ts`; query `championship` (`queries.ts:564`) with `groupOverview.championships`; subject kind `cup` and `cupsHead` (`packages/domain/src/subjects.ts:14`).
- **Match**: `Match`, `discardMatch`, `restoreMatch`, `planMatches`, `scheduleCompetitionMatch`; and `resetGame` (`contract.ts:1261`), `comingGames`, `careerNumbers.games`. The glossary says only what a Session is not ("never 'jogo', which is a match").
- **Day**: `Session` in the contract; `sessionDay` query and subject `day` for a session; `ReviewAbout.kind: 'day'` for a championship's games of one date (`review.ts:55`); "pelada" in comments and URLs.
- **Campo** on screen: courts (`'venue.courts': 'Campos'`, `network.ts:62`), a format (`'format.campo': 'Campo'`, `common.ts:87`), the pitch view (`'teams.view.pitch': 'Campo'`, `squad.ts:54`), players on the pitch (`'team.size': 'Em campo'`, `squad.ts:96`), an expense category (`'ledger.category.court': 'Campo'`, `group.ts:189`); in addresses, a venue (`routes/app/campo/$venueId`) and the live screen (`routes/app/pelada/$sessionId/campo`).

Checked against the record: section 13 sets the glossary (`Session`, `Match`, `Venue` is "a local in the UI; addresses stay `/app/campo/...`", `Court` is "a campo in the UI"). So "campo" for a court is decided, and the venue's address is a kept legacy. The second look: the glossary fixes one word per thing in code and then the code does not follow it for the championship, and on screen one word was given to five things.

### The right model

| Thing | Code and API | Screen | Address |
| --- | --- | --- | --- |
| Championship | `competition` everywhere: query `competition`, subject `competition` | Campeonato | `/c/`, `/app/campeonatos/` (kept) |
| One game | `match` everywhere: `resetMatch`, `comingMatches` | Jogo | |
| A pelada | `session`; a championship's date is `competitionDay` | Pelada | `/p/` (kept) |
| Venue | `venue` | Local | `/app/local/...` (old `/app/campo/...` redirects, as section 11 does for areas) |
| Court | `court` | Quadra (futsal) or Campo (society, campo), by format | |
| The 11-a-side format | `campo` | Campo (11) | |
| Pitch view | | Posições (already the tab's word in section 18) | |

### Cost

- **To change**: query and subject names are wire names (aliases for a release; subjects are not built on the client yet, so `cup` is free to rename today and will not be after stage B). Screen words are `@repo/i18n` edits. The address change needs redirects, which the app already does elsewhere.
- **To leave**: the API reads as written by three hands; on screen "Campo" is ambiguous in the one place (the pelada's own bar) where a venue, a court and a view are all a tap away.

### Decision

Should the API settle on `competition` and `match` and the screen give "campo" one meaning (recommended; `cup` before stage B ships), only the screen words, or leave it?

---

## 15. Two generations with no mark, and two query APIs under one name

### Journey

A developer (or an agent) lists the contract's commands to schedule a day. They find `setSessionTiming` and `setSessionTimes`, with almost the same input; `createSession` takes `durationMinutes` and `endsAt`; the `Session` row has `startsAt`, `durationMinutes`, `endsAt`, `startedAt`, `endedAt`. `addExistingPlayer` is there too, with a full input schema and a permission entry; its comment says it "answers `notFound` always". Nothing machine-readable says which of these is current. The MCP endpoint offers them all as tools.

Then the queries. `groupPlayers` answers ids as plain strings and a `position` as any string; `groupForm` answers branded ids and has a `revision: 2`. One is "written for a model", the other is "asked by the web app's own pages" and shaped for one screen (`groupFacts`, `reviewOptions`, `startFromCandidates`). Both sit in one object under one path.

### How it is today

- Kept for the previous release, with only a comment to say so: `setSessionTimes` (`contract.ts:960-968`), `createSession.endsAt` (`:929-933`), `Session.endsAt`, `startedAt`, `endedAt` (`session.ts:71-73`), `SessionTimes`; `updateMember`, `updatePlayerDetails`, `setPlayerCode`, `addExistingPlayer` (`contract.ts:498`, `:523`, `:2433`, `:2371`); `Player.account`, `ageBand`, `adultFrom` ("nothing writes it", `player.ts:186-190`); `billingOf` and `storedBilling`, now identity functions "kept as the one reader" (`group.ts:228-235`); the `memberships` resource, derived.
- `CommandSpec` has `input`, `touches`, `anonymous` (`contract.ts:355-361`): no field for a command's standing. `touches` itself is decided to be replaced (section 5).
- `QuerySpec` has `forPages`, `public`, `revision`, `reads`, `days` (`queries.ts:68-110`). 19 of the 36 queries are `forPages`. The agent queries type their outputs loosely (`z.string()` ids, `type: z.string()` at `queries.ts:398-560`); the page queries use the branded schemas. `match` answers `sessionId?` and `competitionId?` with the comment "exactly one of the two" (`:537-539`).

Checked against the record: `docs/backend.md` rule 2 is the reason both generations exist, and it is right. What is missing is not the rule but its trace in the contract: when something may be removed is known only to whoever remembers the release it came from.

### The right model

```ts
command({
  input, touches,
  deprecated?: { replacedBy: CommandName | null; since: ReleaseId; removeAfter: ReleaseId },
})

// A field kept for the previous release is declared in one place, not by comment.
legacy(Session, { endsAt: Instant.optional(), startedAt: ..., endedAt: ... }, { removeAfter: 'r14' })
```

- The OpenAPI document marks them `deprecated`; the MCP tool list leaves them out; a lint fails once `removeAfter` is past, so "stop knowing" cannot be forgotten.
- Queries become two declared sets: `agentQueries` (stable, described, typed with the same branded schemas as everything else) and `pageQueries` (the web app's own, free to change with it, versioned by `revision`). An agent query is a promise to outsiders; a page query is an implementation detail of one screen and should say so by where it lives.

### Cost

- **To change**: additive metadata and a lint; no wire change. Splitting the query object is a rename in `@repo/domain` and the two clients. Tightening the agent queries' output types changes no bytes on the wire.
- **To leave**: the contract grows a sediment of things nobody dares remove, agents are offered dead commands, and the page queries quietly become public API because nothing says they are not.

### Decision

Should the contract mark what is kept for the previous release with a removal release, enforced by lint (recommended), and should agent and page queries be two declared sets?

---

## Further candidates

Not in the fifteen: smaller, already known, or decided with reasons that still hold.

- **A match has four times, a day has two.** The owner decided on 2026-12-11 that a day is "a start and a duration, never a start and an end"; `Match` keeps `scheduledAt`, `scheduledEndAt`, `startedAt`, `endedAt` (`match.ts:134-139`). A match's real times feed minutes played, so it may be right; the planned pair could still be a start and a length.
- **Zero stands in for "none" in money settings**: `Session.courtCost` ("Zero means no cost", `contract.ts:2348-2351`), `Group.monthlyFee`, `Group.dropInFee`. Elsewhere the rule is "an unknown is `null`, never 0". A court that is free and a court whose price nobody typed are the same row.
- **A booking's price and the pelada's court cost are two numbers** for the same court and hour, with no link (section 25 lists it as not built).
- **`Competition` stores `format` and `playersPerTeam`; a pelada derives its format from the court.** Decided ("what stores its own keeps it", section 21). A championship that uses courts of two formats has the same problem as finding 1.
- **The day's default place is `venueId` and `courtId` plus `places`, where `places` may name the main venue again to narrow its courts** (`storedUses`, `place.ts`). Decided (a list replacing `venueId` was rejected for the number of readers); it is still two places to say which courts.
- **Reforcos are stored in six places** (the table of section 18). Decided, with a reader that tolerates stale marks; noted because it is the model's largest "one concept, many homes".
- **The client sends `seq` for match events and asks the `match` query for `nextSeq`**: decided for offline logging; an agent online has to read before every write.
- **An invite's id is its secret code** (`inviteCodeFrom`, `group.ts`): the id appears in every row that names the invite, so the secret travels wherever the row does.
- **`Attendance.present` is `boolean | null` with "a confirmed answer counts as present until marked absent"**: three stored values, two meanings on read.
- **`Session.capacity` is `min(2)` on the commands and `positive()` on the row** (`contract.ts:935`, `session.ts:88`).
- **Resource names**: `teams` holds only a pelada's teams; `ledger`, `competitionLog` and `noticesSeen` are singular among plurals; `nextMatches` holds plans.
- **`Poll` is defined in `community.ts`**, beside open calls, not with sessions or awards.
- **"Rating" is the Nota, but the permission `ratings.edit` gates attributes** (`addPlayers` comment, `contract.ts:474`); "overall" is the derived number of the attributes and also a review's main score (`Review.overall`).
- **`setPlayerCode`: "the caller brings the code as it brings ids; the real API should mint it itself"** (`contract.ts:2427-2432`): a note to self in the contract, still open.
- **`matchMinutes` is `null` for "no limit" on a pelada and defaults to 40 on a championship**: one field name, two ranges and two defaults.
- **Two matches at once in one session** and **the handlers living in `@repo/mocks`** are already on the open list (section 17); finding 1 and finding 3 each touch one.
