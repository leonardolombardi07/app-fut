# Person and Player (design D8)

Backlog row C24.1. Written on 2026-12-10 from the owner's decision of the same day (`docs/roadmap.md`, "Decided by the owner on 2026-12-10") and from the code on local `main` at `a2ae10b2`. **Built, in P1 to P3e** (section 6.3; `docs/release-plan.md`, releases 9 to 21): sections 1 and Appendix A describe the code before it, the rest what it became. `docs/architecture.md` section 6 carries the principle; where the two differ, architecture.md wins. Stage B (C22.3, [data-loading.md](data-loading.md)) waits for this design.

The owner decided the model; this file designs it in full, says where it costs something, and answers each hole. The owner settled its eight questions on 2026-12-10 (section 10).

## 1. What exists today

Read from `packages/domain`, `packages/mocks` and `apps/api`, not guessed.

| Thing | How it works now | Where |
| --- | --- | --- |
| A player | One global row per human (`Player`): names, display name, position and other positions, foot, weak foot, skill moves, birth date or `adultFrom`, age band, country, height, weight, club, contact, photo, person code and `account` (`guest` or `claimed`, with `identityVerified`) | `packages/domain/src/player.ts` |
| A membership | One row per player and group: role (`admin`, `member`, `guest`), billing, attributes, playstyles, who brought them, when | `group.ts`, `Membership` |
| Leaving | `removeMember` moves the membership into a separate archive (`removed_memberships` in the API, `archiveMembership` in the mock) with `leftAt`; `restoreMember` puts it back as it was. The player row stays | `backend.ts` `removeMember`, `typed-tables.ts` |
| An account | `auth_user.player_id` points at one player, unique. The viewer cookie and `ctx.actor` are that player's id: **the actor is a Player** | `apps/api/src/account.ts`, `auth-schema.ts` |
| Signing up | `createProfile` makes a new player marked `claimed` and binds the account to it | `account.ts` |
| Claiming a profile | An organizer of the guest's home group (the group of their earliest membership) makes a claim link (one use, a week, kept as a hash); opening it signed in binds the account to that player and runs `claimProfile`. An account that already has a player is refused (merging is not built). The operator can move a player to another account (`rebind`) | `account.ts` |
| Who edits a player | The player, or an organizer of any group they are in (`mayEditPlayer`), even after they have an account. `updateMember` writes `nickname` and `position` on the global row, so one group's organizer renames or repositions a person for every group | `backend.ts` |
| Joining by a link | `joinByInvite` always makes a new guest player and membership, even for someone signed in who already has a player (known gap 3 of section 6) | `backend.ts` |
| Bringing someone already in the app | `addExistingPlayer` adds a guest of another group at once; `inviteToGroup` asks an account holder, who accepts with `answerGroupInvitation`. Both need reach: a group in common, or the person's code (`reachOf`) | `people.ts`, `backend.ts` |
| The person code | On the player row; set only by its owner, account holders only (`setPlayerCode`) | `player.ts`, `people.ts` |
| A hired keeper | Approved from a call: an attendance on the session with `booked`, naming their global player id, and **no membership**. Someone accepted into a championship team from a call gets a guest membership (`ensureGuest`) | `admitPlayer` in `backend.ts` |
| The career | Groups left come from the archive (`careerOutside`), groups now from memberships; a person reads only their own | `queries.ts`, `career-outside.ts` |
| The network card | Counted from attendances, vouches and the global row (position, foot, account, contact) | `network.ts` |
| Read scoping | `scope.ts` computes the reader's groups from memberships of the actor; a person is visible to teammates and to whoever sees a row naming them | `apps/api/src/scope.ts` |
| A championship with no group | Since C27.2 (decision 5): created with `newGroup` and an address, it gets a group made for it, with the creator as its organizer, and is published from the start. One with neither a group nor `newGroup` is refused. Rows from before, of no group, are still operated by nobody | `backend.ts`, `createCompetition`, `foundGroup` |

Every append-only row names people by today's global player id: match events and lineups, tallies, attendances, ledger parties, reviews (subject and author), attribute changes (with the membership id too), ballots, ties, vouches, rulings, the championship log. So do rows outside any group: availabilities, call applications, club managers, who added a venue, who asked for a booking, venue changes.

Production holds one real group (the owner's rule until stage D2: no second group, sign-up by invitation only), with its 26 imported guests kept as guests.

## 2. The model

### 2.1 Person

A Person is who someone is: the same in every group, made by the person when they sign up, edited only by them. A Person exists only for someone with an account; there is no Person nobody owns. It holds who they are (names, face, birth, nationality, body, club), how they say they play (positions, foot), how to reach them, their code, and their account's standing (verified or not). It holds nothing any group said about them.

### 2.2 Player

A Player is how one group sees and records someone. An organizer makes it (adding a guest), or the group makes it when someone comes in (creating the group, accepting an invitation, joining by a link, being approved from a call). Only the group edits it. Every Player belongs to exactly one group, for good.

It absorbs today's Membership, and it is also the anchor of that group's history, so it is never deleted. Its **standing** in the group is one of three:

- **member**, with a role (admin, member, guest), billing, and since when: today's membership;
- **visitor**: named in the group's rows without being a member: a hired keeper, someone from a call who played one day;
- **left**: was a member; keeps when they left, and the role and billing they had, so putting the removal back is exact.

Everything the group thinks of someone sits on the Player or in rows keyed by it: attributes, playstyles, reviews, ratings, ties, vouches, money.

### 2.3 The link

A Player has an optional link to a Person. At most one Player per group and Person. Linking and unlinking change only the link: no row of history, money or opinion moves, and no id changes.

- **Linking takes both sides.** The group offers (an organizer with `roster.edit` makes a claim link for that Player, or invites the Person naming that Player) and the person accepts. Neither side links alone, because a link opens the Player's history and money to the person (read rule 2) and the Person's profile to the group (read rule 4).
- **Before accepting, the person sees what comes with it**: the group, the name it uses, the days played, the balance owed.
- **On accepting, what the group knew may complete the Person**: each of the Person's empty fields that the Player's record fills is offered, and only what the person ticks is copied. After that the Person rules those fields.
- **Unlinking takes one side**: the person, at any time ("this is not me", or ending it); an organizer with `roster.edit`, only within 30 days of the link (the window in which a wrong link shows), so no organizer can later take a person's history in the group away. Every link and unlink is kept in the group's audit log (who, when, which Player, which Person), and the person is told.

### 2.4 Traits

A trait sits where its meaning lives. Three kinds:

1. **Who someone is** (names, face, birth, nationality, body, club, contact, code, account). The Person's. While a Player is linked, the group shows the Person's value and cannot edit it. A Player with no link holds the group's own record of these, typed by an organizer.
2. **How someone plays and what the group calls them** (positions, foot, weak foot, skill moves, display name). At both levels. The Person's value is the default; a value on the Player applies inside that group only, and overrides.
3. **What the group thinks and does** (standing, role, billing, attributes, playstyles, ties, reviews, ratings, money). The Player's alone, never shown outside the group and never copied to the Person. One exception, by choice: an organizer of two groups may copy it when starting a Player in the other (section 3.10).

A **vouch** is none of these: it is a statement a member makes for the network, only ever in favour, and shown on the network card with who made it (section 3.7).

Two rules make the levels safe:

- **A Player always holds a name of its own.** When it is made for a Person, it starts with the Person's names as they were then. While linked, the Person's current name shows; after an unlink or an account deletion, the group's recorded name shows again. No other trait of who someone is is copied into a Player: after an unlink, a Player that never had a photo of its own shows initials.
- **Reading a trait goes through one function** (the shown value: the Player's override, else the linked Person's value, else the Player's own record). Every screen, the balancer and the seating rule read the shown value (`shownPlayer` in `@repo/domain`): the server's lists and named queries make it from the store; a subject carries Players as stored with their People beside them, and the web makes it from the two (`useShown`), so a renamed Person reaches every Player of theirs (C27.17). Cross-group reads (the network card, Descobrir, search) read the Person alone, never a group's override.

The list of today's fields sorted into the three kinds is Appendix A.

### 2.5 Ids

- **Inside a group's rows, a person is named by their Player there. Outside any group, by their Person.** A goal, an answer, a lineup, a ledger party, a review and its author, a ballot, a tie, a vouch, an invite's maker: a Player. An availability, a call application, a club manager, who added a venue or asked for a booking, a venue change, a group invitation's invitee: a Person. Appendix B sorts every field.
- **The actor is the Person.** An account binds to a Person. A command acting inside a group resolves the actor's Player there (at most one) and checks its standing and role; that Player is what the rows record.
- **Ids are opaque and never reused across kinds by design**, with one exception made by the migration (section 6): for someone who has an account today, the Person takes today's player id as its id, and their Player in their one group keeps it too. That is why no stored row changes. The two are told apart by the field's type, never by the value.

### 2.6 What this reverses

Section 6 of architecture.md rejected "a `Player` per group linked to an account" for two reasons:

- **"Every cross-group read needs the link."** True, and accepted. The cross-group reads are few and named (the career, the network card, Descobrir, the person code, search, a hired keeper), all served by the API as named queries (stage B), each a lookup of the Person's links. Against it, the global row forced every group's view onto one row: the known gaps (1) and (2) of section 6, a group renaming or repositioning someone everywhere and organizers editing someone else's profile, cannot be fixed in that model without inventing per-group overrides, which is this model by another name.
- **"Merging becomes the normal case."** Linking replaces merging. A group's guest record never has to be folded into anything: it becomes linked. What is left is two Players of one person in one group, which section 3.9 answers.

## 3. Journeys

The people of C24.6 (architecture.md section 10): **Ana** organizes the group Quinta; **Bruno** is a member of Quinta; **Carlos** is an outside keeper; **Duda** left Quinta; **Edu** is signed in and shares no group with them. Added here: **Fabio**, whom Ana knows only by name; **Gil**, who organizes the group Sexta.

### 3.1 Ana adds a guest

Ana adds "Fabio" to Quinta with his position (VOL) and a birth year she guessed.

| Who | Sees | May change |
| --- | --- | --- |
| Ana | Fabio in Quinta's roster, with what she typed | Everything of Fabio's Player: his record, role, billing, attributes |
| Bruno | Fabio in the roster, the day's lists and stats | Nothing of Fabio |
| Edu | Nothing: Fabio is Quinta's data and has no Person | - |
| Fabio | Nothing: he has no account | - |

Fabio's goals, answers and debts are recorded under his Player. Nobody outside Quinta can find him: there is no Person to find.

### 3.2 Fabio gets an account and is linked

Ana sends Fabio a claim link. He signs up through it and is shown: "Quinta knows you as Fabio, 14 days played, you owe R$ 40. Is this you?" He accepts. The screen offers what Quinta knew that his new Person lacks: VOL as his position (he ticks it), the birth year (he leaves it, it is wrong).

| Who | Sees | May change |
| --- | --- | --- |
| Fabio | His Person; in Quinta, his days, numbers and balance (rule 2), and Quinta's data as a member (rule 1) | His Person; nothing of Quinta's view of him |
| Ana | Fabio's full profile (a group-mate, rule 4); his name and face now come from his Person | Quinta's view: role, billing, attributes, his position in Quinta. No longer his names, photo or birth date |
| Bruno | Fabio's full profile | Nothing |
| Edu | Fabio's minimal card if he looks him up (rule 4) | Nothing |

Quinta's guessed birth year stays in the Player's record, unseen while linked. Nothing in Quinta's history changed.

### 3.3 Bruno joins a second group

Gil finds Bruno in Sexta's "add" sheet by his code and invites him. Bruno accepts: Sexta gets a Player linked to his Person. In Sexta he plays in goal, so Gil sets GOL on Sexta's Player; in Quinta he stays ZAG from his Person.

| Who | Sees | May change |
| --- | --- | --- |
| Bruno | Both groups; his career sums both (rule 2) | His Person: a change of his positions shows in Quinta at once, not in Sexta, where Gil's GOL overrides |
| Gil | Bruno's full profile; Sexta's history and view of him | Sexta's Player. Never Quinta's attributes, reviews, ratings or money |
| Ana | Bruno's full profile; Quinta's view of him | Quinta's Player. Nothing of Sexta's |

Quinta and Sexta never see each other's opinion of Bruno. The network card counts his days in both.

### 3.4 Duda leaves and returns

Ana removes Duda from Quinta. Her Player's standing becomes left; the link stays.

| Who | Sees | May change |
| --- | --- | --- |
| Duda | Her days and numbers in Quinta in her career, and the days she played (rule 2); not Quinta's other data, attributes or reviews of her | Her Person |
| Ana | Duda in past days and stats under her name and face (the minimal card), no longer her full profile | Putting the removal back |
| Bruno | The same as Ana, without the action | Nothing |

A month later Ana adds Duda back. Duda already has a Player in Quinta (one per group and Person), so it is the same Player, member again, with Quinta's attributes and history as they were. Ana may change them.

### 3.5 Ana edits Bruno's Player and Bruno disagrees

Ana sets Bruno's display name in Quinta to "Tatu", his position to VOL, and lowers his attributes. Bruno calls himself "Bruno" and plays ZAG.

| Who | Sees | May change |
| --- | --- | --- |
| Bruno | "Tatu, VOL" in Quinta's roster, as every member does; his Person still "Bruno, ZAG" everywhere else; his attributes only as the field rules show them to a member | His Person. He cannot change Quinta's override; he can ask Ana, or leave |
| Ana | Beside each override, what Bruno says of himself ("Bruno says ZAG"), and one tap to drop the override and follow him again | Quinta's Player |
| Gil | Nothing of Quinta's choice | - |

If Bruno later changes his Person to MC, Quinta still shows VOL until Ana drops the override.

### 3.6 Unlinking a wrong link

Ana had sent the claim link for Quinta's guest "Hugo Lima" (owes R$ 60) to the wrong Hugo, who accepted without reading. He sees the debt and taps "this is not me".

| Who | Sees | May change |
| --- | --- | --- |
| The wrong Hugo | Quinta's Player and its debt leave his account at once; his Person keeps any field he ticked at the link (his to clear) | His Person |
| Ana | The Player is unlinked again, under the name Quinta recorded, debt unchanged; the audit log says who unlinked and when | Offering the Player to the right person |

Money never moved: it was the Player's, before and after.

### 3.7 A hired keeper

Quinta opens a goalkeeper call; Carlos (a Person who posted his availability) applies and Ana approves. Quinta gets a visitor Player linked to Carlos's Person, and the booked attendance names it.

| Who | Sees | May change |
| --- | --- | --- |
| Carlos | That day: its overview, matches and team lists, his own lines (rule 2). Not Quinta's other days, ratings or roster | His Person, his application |
| Ana and Bruno | Carlos's minimal card on the day; not his full profile (one day as a keeper opens no profiles, rule 4) | Ana: the day's lines naming Carlos, the pay as an expense of the pot |

If Carlos plays again next month, it is the same visitor Player. If Quinta later invites him as a member, the same Player becomes a member. His network card counts both days. Before approving, Ana read that card: days played, show-up, and the vouches in his favour with who made them ("Gil, Sexta"); Gil was told, when he vouched, that his name and group would show there.

### 3.8 Bruno deletes his account

| Who | Sees | May change |
| --- | --- | --- |
| Bruno | Nothing more: his Person is erased | - |
| Ana | Bruno's Player in Quinta, unlinked, under the name Quinta recorded when he joined; his days, numbers and any debt as they were | Quinta's Player |
| Gil | The same in Sexta | Sexta's Player |

No row of history or money changes, and the groups keep the name they recorded: as in a shared-expenses app, the person's profile goes and the shared record stays (decision 4). The app offers no option to erase the name from the groups.

### 3.9 Two Players of one person in one group

Before Ana sent Fabio his claim link, Fabio opened Quinta's group link with a new account and got a second Player, linked to his Person. Ana now tries to offer him the guest Player with his 14 days: refused, he already has a Player in Quinta.

Ana uses **"join"** on the two (`mergePlayers`, `roster.edit`):

- In one write, every row of Quinta that names the second Player is made to name the first: goals, lines, answers, teams, money, reviews, attribute changes, ballots, ties, vouches. The second is deleted (a tombstone). It is logged (who, when, which two) and the group's versions move like any write.
- **It is the one write allowed to rewrite append-only rows.** It changes who a line is about, never what happened, and only inside one group. Nothing reads through an alias afterwards: every reader sees one Player, as if it had been so from the start.
- **When either Player is linked, the person confirms**, having seen what they take on (days, balance). If each is linked to a different Person, the join is refused: unlink the wrong one first.
- **Refused when the two meet on the same day** (both answered one pelada, both in one match, both in one poll), since one human cannot be both: Ana corrects that day first.
- After D2 a device may still hold a queued command naming the deleted Player: it is refused like any command naming something deleted.

The doors make this rare: when Ana adds someone, the sheet suggests a Person she can reach with a similar name; when someone signed in opens a group link, they are asked whether the group already knows them, and the group's organizers see a new Player that resembles an unlinked one ("may be Fabio").

### 3.10 A guest in two groups

Ana organizes Quinta and Terca; the guest Fabio (no account) plays in both. In Terca's "add" sheet, Ana picks "start from someone in another of my groups" and chooses Quinta's Fabio. She ticks what to copy, from nothing to everything of Quinta's record and view of him: names, photo, positions, foot, birth year, and also attributes and playstyles.

| Who | Sees | May change |
| --- | --- | --- |
| Ana | Before copying attributes or playstyles: "Terca's organizers will see Quinta's ratings of Fabio" (some may be another organizer's) | Each group's Fabio apart: after the copy they share nothing |
| Terca's other organizers | Terca's Fabio, with what was copied | Terca's Fabio |
| Quinta | Nothing of Terca | - |

Never copied: days, goals, money, reviews, ties: they are Quinta's facts. The two records meet in one Person only when Fabio gets an account and links in each. Only someone who organizes both groups can copy, so no group's data reaches anyone who could not read it already, except what the warning names.

## 4. Commands and named queries

Today's contract, command by command where identity is involved. Everything else (match events, attendance, money, reviews, ties, votes) keeps naming Players and does not change, except that the actor is resolved through the Person.

| Today | Becomes |
| --- | --- |
| `createGroup` | Makes the group and the creator's Player (admin, linked to them, their names recorded). Takes the Player's id instead of a membership id |
| `addPlayers` | Makes unlinked Players with the group's record of them. Takes no membership id |
| `updateMember` and the organizer's half of `updatePlayerDetails` | `updatePlayer`: role, billing, display name, playing traits (overrides), and the record of who someone is while unlinked (photo included). Refuses identity fields on a linked Player |
| The person's half of `updatePlayerDetails` | `updatePerson`, by the person only |
| `removeMember`, `restoreMember` | Same names, naming the Player: standing member to left and back |
| `setAttributes`, `saveAttributes`, `setPlaystyles` | Name the Player instead of the membership |
| `claimProfile` | `linkPlayer`, run as the person when a claim link is used, with the fields they chose to take |
| (none) | `unlinkPlayer`, by the person or an organizer with `roster.edit` |
| `inviteToGroup` | Invites a Person; may name an unlinked Player of the group to link on accepting |
| `answerGroupInvitation` | Accepting makes a member Player, or links the named one, with the fields chosen |
| `withdrawGroupInvitation` | Unchanged |
| `addExistingPlayer` | Removed in P3. A guest is a group's record and is never shared (decision 6). From P2 it answers "not found" in every case, as it answers today for someone out of reach |
| `addPlayers` from another group | Takes an optional source Player and the parts to copy; allowed only when the actor organizes both groups (section 3.10) |
| (none) | `mergePlayers`: two Players of one group become one (section 3.9) |
| `joinByInvite` | Signed in: the person's Player in that group if there is one (member again if left), else a new member Player linked to them; never a second. Anonymous, while C21.15 keeps that path: an unlinked Player, as today |
| `setPlayerCode` | `setPersonCode`: the Person's |
| `setContact`, `verifyIdentity` | On the Person; inputs unchanged |
| `postAvailability`, `withdrawAvailability`, `applyToCall`, `answerInvitation`, `withdrawApplication` | The Person posts and applies |
| `inviteToCall` | Invites a Person |
| `decideApplication` | Approving makes or reuses the group's Player for that Person and names it: a visitor on the session's booked attendance; for a championship (a team's place, or a whole team's entry, whose applicant goes on its bench) a member with the role guest, as `ensureGuest` makes today |
| `vouchFor` | Unchanged in input: in favour only, never against. The form says the voucher's name and group will show on the person's network card |
| `reviewPlayer`, `withdrawReview`, `setTie` | Unchanged: about a Player, by the actor's Player in that group |
| `changeCompetitionPlayers`, `changeCompetitionTeams` | Unchanged: the group's Players |
| `createCompetition` with no group | Refused: every championship has a group; the creation flow makes one when none is picked (decision 5) |
| Account flows (`account.ts`): sign-up, claim link, rebind | Sign-up makes a Person. The claim link offers a Player and runs `linkPlayer`. Rebind moves a Person to another account |

Named queries (`packages/domain/src/queries.ts`, and stage B's):

| Query | Becomes |
| --- | --- |
| `whoAmI` | The reader's Person and their Players |
| `groupPlayers`, `groupOverview`, `playerProfile` | A group's Players with their shown traits; a profile adds the Person, cut by rule 4 |
| `findPeople` | Persons only, as minimal cards; the group's own unlinked Players are in its core already |
| `search` | Its people are the Players of the reader's groups, by shown name, each with its group, as today |
| `networkCards` | By Person, counted over the Person's linked Players; vouches listed with who made them (their minimal card) and their group |
| `careerOutside` and stage B's `career` | One query, `career`, by Person: every linked Player in any standing |
| `invite` | Who is going: minimal cards for linked Players, the recorded name for the others |
| `keeperJob`, `myCalls`, `discoverFeed`, `freePlayers` | By Person |
| `myGroups` | The reader's member Players |
| `groupSessions`, `sessionDay`, `match`, `championship`, `groupMoney`, `groupTies`, `sessionAt`, `callSessions`, `venueAgenda`, `callCompetitions` | Unchanged: they name Players, shown by their shown name; the public ones (`championship`, `sessionAt`) never show a Person's profile |

## 5. History stays valid

- **Ids.** No stored row changes id. Rows name Players; today's player id becomes the Player's id in its group, and for account holders the Person's id as well (section 6).
- **Match events, lineups, attendances, tallies, ballots, rulings.** Keyed by Player, untouched, except by a join of two Players of one group (section 3.9), which rewrites who a row names inside that group, in one logged write. A group's projections (scores, tables, statistics, rankings, records, ratings) read Players and never look at links, so linking or unlinking moves no number in a group.
- **The career and the network card** are projections over the Person's current links. Nothing is stored, so a link adds that group's history at once and an unlink takes it away at once; relinking brings it back. History follows the current link, never a past one.
- **Ledger.** A party is a Player. A debt stays with the Player through any link change; the person sees it only while linked, and sees it before accepting (section 3.2). A Player later linked to a different Person carries its balance to that Person: it was always the Player's.
- **Reviews and ratings.** About a Player, by a Player, in one group; never part of the Person or the career.
- **Attribute changes.** Old rows carry a membership id beside the player id; readers use the player id, and the membership id stays on old rows unread.
- **Photos.** A photo belongs to a Person (their face) or to an unlinked Player (the group's picture of them). Photo ids never change.

## 6. Migration

### 6.1 The rules it follows

`docs/backend.md`, "Migrations and rollback", rules 1 to 3: a table change only adds until the release that needed the old shape is no longer a rollback target; a row field ships in two releases (learn it, then write it), raising `rowShape`; old rows are reshaped by row upgrades in `upgrades.ts`, run through the store. The API only adds between releases, so the web app of release N-1 keeps working against release N.

This is not a temporary measure. Expand and contract is the standing discipline every contract change follows; no product state in it is interim, and nothing it builds is thrown away except, by design, the old shape once nothing reads it.

### 6.2 The precondition

The migration keeps every id by giving each existing player row exactly one group. That holds when nobody is a member, former member or visitor of two groups. The owner's rule (one group in production until D2) should make it true; it is checked, not assumed:

- before the build, a read-only count on production: groups; players with a membership or a removal in more than one group; players named in a group's rows without a membership there; actor fields naming a player with no account;
- the row upgrade checks the same, and **fails, writing nothing,** if any count is above zero. The release then does not promote (rule 3).

If the count is not zero, the design is reopened by name for those people (their other groups' Players need new ids and their rows re-pointed); nothing is guessed.

Seed data, previews and local databases are made again from the seed, which is rewritten in the new shape.

**Decided on 2026-12-11 (C24.14): one account holder in two live groups.** The owner deletes one small production group (Teste) with `deleteGroup` before P2 and keeps the other (Idish Fut), so one account holder is a member of two live groups: the main group and Idish Fut, an organizer in both. Idish Fut has only memberships: no day, attendance or ledger rows. The row upgrade resolves this by the rule of section 3.3 (one person, two groups), never by a group's name or id:

- **Which Player keeps today's id.** An account holder becomes one Person, keeping today's id. Their Player in the group they joined first (the earliest `joinedAt`; on a tie, the group with more rows naming them) also keeps today's id. Live groups come before deleted ones.
- **The other groups.** In each other group they get a new Player, linked to the Person, holding that group's standing. The new id is derived from today's id and the group's id, so a second run of the upgrade makes the same id.
- **Re-pointing.** In each such group, only rows in that group's scope that name today's id are re-pointed: for Idish Fut, today, the membership alone. Rows outside any group (applications, availabilities, venues) keep naming the Person by today's id.
- **A deleted group's memberships (Teste).** They fold like any group's: the group row stays, marked deleted, and its members get Players with their standing, by the same rule. `restoreGroup` after P2 then needs nothing more, since it only clears the mark and the Players are already there. Should a deleted group's memberships be left unfolded instead, P2 still reads a membership row as a member standing, and P3's second fold takes them.
- **The count check.** It stays and still **fails, writing nothing**, but only for what the rule cannot resolve:
  - someone with no account who is in two live groups (a guest is never shared, and copying a group's record is an organizer's choice, section 3.10);
  - a group's rows naming someone with no membership, removal or attendance there;
  - a row naming someone whose scope is not one group;
  - a derived id that is already taken.
- **The production count** (C24.13) passes this check as it stands.

P1 already reads this shape: an actor that is a Person acts in each group as their Player there, and `players_person_once` allows one Player per Person and group (proved with the organizer's Players under new ids in three groups).

### 6.3 The releases

| Release | Contract and rows | Tables | The web app |
| --- | --- | --- | --- |
| **P1, learn** | The contract knows the Person (`people`, empty), the Player's new optional parts (its group, its link, its standing with the absorbed membership, its kept membership id), a photo's owner, an invitation naming a Person and a Player. **P1 also reads the new shape whole**: the actor from `auth_user.person_id` when set (else `player_id`), standing from a Player's own standing when present (else its membership), in the handlers, `scope.ts` and the account flows. `reads` raised. It writes only the old shape | Additions: the `people` table, `auth_user.person_id`, indexes | Unchanged |
| **P2, write** | The row upgrade: each player row with one group becomes that group's Player, its membership (or removal) folded in; each account holder gets a Person with today's id, linked, with who they are and how they play; their Player keeps only names of who they are and the playing values that differ (none, at first); account holders in no group become a Person only; `auth_user.person_id` filled. The actor is the Person. New commands; old ones still accepted and translated; `memberships` and the old player fields still answered, derived from the new rows, for P1's web app. P2 still reads a membership row as a member standing, should one appear. `writes` raised | None new | Reads and writes the new shape |
| **P3a, the web lets go** (C24.16) | The second fold, an upgrade entry of its own (`20261211_person_player_second`: a recorded upgrade never runs again), for what P1 wrote during a rollback. `auth_user.person_id` written with `player_id` on every sign-up and claim. The API still answers everything P2 answers | None | Reads memberships derived from the Players (`membershipOfPlayer`), never `/memberships`; sends `updatePlayer`, `updatePerson`, `setPersonCode` instead of `updateMember`, `updatePlayerDetails`, `setPlayerCode`, and never `addExistingPlayer`; search finds only people with an account |
| **P3b, the API lets go** (C24.16) | A migration first fills `auth_user.person_id` from `player_id` where empty; from then the API reads `person_id` alone and still writes both. `memberships` stays stored but is no longer served (`retiredResources`: no path, no `touches`); nothing reads a membership row or the archive but the fold; `updateMember`, `updatePlayerDetails`, `setPlayerCode` and `addExistingPlayer` are gone; an actor with no Person is refused. The upgrade `20261212_person_player_settled` folds anything left and stops the release if a Player lacks its group or standing | None added; the tables stay, unread | - |
| **P3c, stop writing** | `auth_user.player_id` no longer written, nor declared to the running build; the Player's `account` optional (shape 12, `reads`) and read nowhere, still written for P3b (who someone is, verified or not, is the Person's: `accountFactsOf`) | Drops the unique index `auth_user_player` (section 10d) | Reads the Person's account facts, never a Player's `account` |
| **P3d, the Player forgets `account`** | The Player stops writing, then knowing, `account` (shape 12, `writes`); `memberships` leaves `resources` and the archive leaves the store, with the fold; the seed is written in the new shape (`seed-people.ts`) | Drops `auth_user.player_id` (section 10e) | - |
| **P3e, the tables go** | - | Drops `memberships` and `removed_memberships`, alone (section 10d) | - |

Why P3 is several releases (C24.16): a release migrates before its deploy and runs its row upgrades after it, so a drop shipped with the second fold would delete the rows before the fold reads them; the API serves the previous web app (`docs/backend.md`, "The version-skew rule"), so it removes only what that web app no longer uses; and a field ships its removal the other way round from its arrival (stop writing, then stop knowing). Each of P3a to P3e goes out alone, and only once the one before it is live and no longer a rollback target:

- **P3a** after P2 has been live long enough that nobody rolls back to P1. Shipped with P2, a rollback to P1 would write membership rows that no recorded upgrade folds again.
- **P3b** after P3a has been live and is no longer a rollback target: no open tab reads `/memberships` or sends an old command, and the second fold has run (`/api/health` lists no pending upgrade). Before it, read-only on production: no `memberships` or `removed_memberships` row, no Player without a group or a standing, no account with `player_id` and no `person_id` after its backfill.
- **P3c** after P3b has been live and is no longer a rollback target. P3b cannot stop writing `player_id` or a Player's `account`: P3a, its rollback target, reads both, so a row or account without them would break it.
- **P3d** after P3c has been live and is no longer a rollback target; with its rehearsal on a copy of production, and "restore" as its way back.
- **P3e** after P3d has been live and is no longer a rollback target; "restore" is its way back.

A Player's group and standing stay optional in the contract: they are required of every stored Player (`storedPlayerProblem`, checked by P3b's upgrade), but a reader outside the group is served a Player without its standing, and a stranger one with a name only.

P3c, P3d and P3e are built ahead and merged into `staging` in order (the owner's decision of 2026-12-12: everything is finished and tested here, then released in sequence): `staging`'s merge order is the release cut order, so each still goes out alone, and only once the release before it is no longer a rollback target, with an observation interval and a snapshot before each of 18, P3c, P3d and P3e.

Going back:

- **The API from P2 to P1** (Instant Rollback, rule 1): P1 reads the new shape, so members, roles and the actor stay right. P1 writes the old shape (a membership row for a new member), which P2 reads when it is put back again and P3 folds before removing. Nothing is lost and no row is read wrongly; the row shape guard keeps P1 writable because P1's `reads` already covers P2's `writes`.
- **The web app from P2 to P1**: P1's web app reads the old shape, which P2's API still answers.
- **A P1 tab open across the release**: right for every account that existed at the upgrade, since their Person and their Player keep today's id. Someone who signs up or accepts a link after the upgrade, in a tab opened before it, is shown as before (no profile, or not yet linked) until that tab is reloaded; the API judges every command by the new rules, so nothing is written wrong.
- **Restore** (rule 5) stays the way back from a wrong row upgrade: Neon's branch taken before the production run.
- **From P3c to P3b, P3d to P3c, P3e to P3d** (rehearsed on PGlite, `docs/release-plan.md`, releases 19 to 21): each build runs on the database its successor left, healthy and writable: an account from before the chain reads itself and writes (its contact, and a group's guest Player, read back through the players' list), the accounts signed up earlier read themselves, and someone new signs up. None names what its successor dropped: P3c no longer declares `auth_user.player_id`, and P3d no longer declares the membership tables. Past one release back, restore.

Notes:

- **Existing account holders are not asked to confirm** what moves to their Person: today those values are already shown and edited as theirs (decision 2).
- **Commands whose input changes** (`removeMember` naming a Player, the attribute commands) widen in P2 (either the old or the new input) and narrow in P3. That is allowed because no device keeps an outbox before D2 ([data-loading.md](data-loading.md), section 6). If P3 ships after D2, those commands take new names instead. Not done in P2: those inputs still name a membership, and from P2 a membership id is a member Player's key (its kept `membershipId`, else its own id), so they keep working. Renaming them to `playerId` is left out of P3a and P3b: a rename is a new optional input in one release, the web on it in the next, the old input gone in a third, and P3b can carry the first step (C24.16, for the owner).
- **The viewer cookie and every actor field keep their values**: for an account holder, the Person's id is today's player id.
- **`subject_changes`** (stage B) does not exist before P2 if P2 precedes B; if it comes after, the row upgrade writes it or moves the epoch (data-loading.md, section 16).
- **The money and trust suite** changes in P2: who may move money is resolved through the Person's Player; claiming becomes linking; one test per rule of section 2.3 (both sides to link, one to unlink, no money moves).

## 7. Stage B

How the model lands in [data-loading.md](data-loading.md) sections 3, 14 and 15:

- **Resources.** `players` replaces `memberships` in the core: `core:<group>` holds the group's member Players (by their group column). Visitor and left Players travel as named rows beside the subjects whose rows name them, as people do today. `people` is never in a group's subject.
- **`me:<person>`** (the key is the Person): the reader's Person whole, every Player linked to them in any standing (each cut by the field rules of its group), their invitations, link offers, availabilities and applications.
- **Named rows, two kinds.** A field typed as a Player id names a Player; a field typed as a Person id names a Person; both found from the schemas, as section 14 says. A named Player brings its Person, cut by read rule 4 (the full profile to a group-mate, else the minimal card).
- **Versions.** A Player's write moves its group's core (or history) and its Person's `me`. A Person's own edit moves their `me` and the core of each group where they have a member Player. A link or unlink moves the group's core and the `me` of the Person before and after, and changes that person's `access` digest in the group.
- **`access`** adds the reader's standing in the group (member, visitor of that day, linked and left), since that decides rules 1 and 2.
- **Queries.** `career` takes a Person; its `ETag` is the Person's `me` version (the links) with the history of each linked group and championship. `myGroups`, `networkCards`, `findPeople` by Person.
- **Order.** P1 and P2 land before stage B's migration, so no subject or table is ever defined over memberships. B's other work (the four projections moving into `@repo/domain`, the read API's shape) can start beside P1. P3 may ride with B.

## 8. The four read rules

The model is what makes C24.6's rules precise.

1. **A group's data is read only by its members**: Persons whose Player in that group is a member. An unlinked Player reads nothing (nobody is behind it); a visitor or someone who left is not a member.
2. **What is about you is yours**: the rows naming any Player linked to you, in any standing (your days, lines, answers, applications and your own money position), and your Person. That covers a career in groups you left and days as a guest or hired keeper. A group's opinions of you (attributes, reviews, ratings, ties) are not "about you" in this sense: they are the group's (rule 1, field rules). Because rule 2 follows the link, a link needs both sides (section 2.3).
3. **What an organizer published is everyone's**: unchanged. A public page shows a Player's shown name, never a Person's profile.
4. **A Person's minimal card is any signed-in person's; the full profile only a group-mate's**: a group-mate is someone with a member Player in a group where you also have one. A visitor or someone who left is not a group-mate, in either direction.

The rule that no group's opinion leaves the group is the Player's boundary: it never travels through a link.

## 9. Holes found, and their answers

| Hole | Answer |
| --- | --- |
| The same human as two Players in one group | Kept rare at the doors; joined by the organizer, the person confirming when linked (section 3.9) |
| Statistics across a link and an unlink | Never stored: the career follows the current link; a group's numbers never depend on links (section 5) |
| A Person-level trait the group overrides, then the person changes | The override stands; the organizer sees the person's value beside it and drops the override with one tap (section 3.5) |
| Money owed by a Player later linked to a different Person | Money is the Player's; the person sees it before accepting and only while linked; a wrong link is undone by either side (sections 3.2, 3.6) |
| A Player blank after an unlink or a deletion | A Player always keeps a name of its own (section 2.4) |
| A hired keeper or a call guest has no membership today | A visitor Player (section 3.7) |
| A wrong link opens someone else's history (rule 2) | Two sides to link, one to unlink, all logged, the person told |
| A spiteful organizer unlinks a real member to take their career away | An organizer unlinks only within 30 days of the link (section 2.3) |
| A group-chosen display name the person dislikes | The group's to choose, shown only in that group (section 3.5) |
| A guest known to two groups | Each group keeps its own record, started by copy if the organizer runs both (section 3.10); they meet in one Person when he links in each |
| A championship with no group has no Players to name | Every championship belongs to a group (section 10, decision 5) |
| `joinByInvite` making a second Player for someone signed in | Fixed by the new rule: their Player there, never a second (section 4) |
| Age | Ignored for now (C24.2). Birth and age are the Person's; a group's recorded birth year never decides anything about a linked person. When minors' rules return they read the Person |

## 10. Decided by the owner on 2026-12-10

The eight questions this design asked, as answered.

1. **Two Players of one person in one group are joined** (section 3.9): one logged write that makes the group's rows name one Player, the person confirming when linked. Duplicates come from the doors, not from today's data, so this is needed. Rejected: leaving two records (a person's history split for good); a join read through an alias (every reader would have to resolve it, and one that forgot would count a person twice).
2. **Today's account holders** get their Person from their current profile without being asked.
3. **Unlinking**: the person at any time; an organizer within 30 days of the link. Rejected: an organizer at any time (could take a person's history away); the person only (a group could not undo its own wrong link).
4. **Deleting an account** erases the Person and ends its links; each group keeps its Player under the name it recorded, with history and money, as shared-expense apps keep a departed member's shared expenses. No option to erase the name from the groups. For the lawyer: that this holds under LGPD, debts included.
5. **Every championship belongs to a group**; creating one without picking a group makes a group for it. Stage B's `k:` scope is unaffected: it says who may read an open championship, not who owns its rows.
6. **A guest is never shared between groups** (`addExistingPlayer` goes). An organizer of both groups may start a Player from the other group's, copying anything from nothing to all of its record and view, with a warning before attributes or playstyles; never history, money, reviews or ties (section 3.10).
7. **Vouches are in favour only and show who made them** (their minimal card and group) on the network card; the form says so before vouching. Not an assessment: a statement made for the network. Rejected: vouching against (an opinion nobody can answer, while the card's facts, such as show-up, already carry the bad news); counts without names (less credible, and nobody answers for a vouch).
8. **Someone who comes back** gets their same Player, with the group's view as it was.

## 10a. Added on 2026-12-11, while building P1 (C24.14)

Conservative choices made in P1, for the owner to confirm. None changes what anyone sees today.

- **The new shapes.** A Player's standing is a member's (with what a membership holds today), a visitor's, or a former member's (the same, and when they left). A Person holds who someone is and how they play, plus whether their identity is verified; never an account kind or a group. A photo and a group invitation keep naming a player, required, so the previous release reads every row; from P2 they may also name the Person, whose id then fills the player field too, and an invitation may name the Player it would link. P2 always fills the player field on both.
- **A Player keeps `account` and `ageBand` in P2** (they stay required): the previous release reads them on every player.
- **Rows outside any group keep their field names** (`playerId` on an application, an availability, a venue's `addedBy`) and hold the Person's id from P2. P2 renames them; P1 reads either id there.
- **A Player that says its group is that group's scope** (`g:`), not its own: it holds the group's view, read only by the group. To anyone outside the group, its standing and the group's ratings are taken off (`playersAsRead`).
- **A code is the Person's.** `players_code` and `people_code` are each unique, so the row upgrade keeps a code on the Person and on their first Player only, never on a second Player of the same person (the P1 proof hit this).
- **P1 never writes a Person's id where today's shape names a Player.** After a rollback from P2, a Person whose id is not also a Player's id is refused (`notFound`) when they would be written into a group (founding one, being admitted from a call) or when they edit their own contact or code. With the ids of section 6.3 (a Person keeps today's player id) this never happens to an existing account holder; it only touches someone who became a Person in P2 with no Player of today's id.
- **P1 serves `memberships` derived from Players** (`listedRows`): after a rollback, the previous web app still sees every member. A membership row wins over a Player's own standing for the same Player and group (only P1 writes one).
- **Uploads**: a photo is uploaded by its Player's group's member Player or by the Person; group media by the uploader's Player in that group; a venue's media by the Person.
- **Squawk**: the migrator sets `lock_timeout` and `statement_timeout` on its connection, so `.squawk.toml` leaves out the two rules that ask each file to set them.
- **After a rollback to P1**, someone whose Person and Player share an id edits their contact or code on the Player row, while their own reads prefer the Person: the edit does not show until P2 is back. When P2 is put back, its row upgrade (written to run twice) must carry such newer personal values from the Player into the Person.
- **Still for P2** (found in P1): the named queries' refresh lists (`apps/web/src/lib/data/named-queries.ts`) must add `players` and `people` wherever they list `memberships`; `simulated.ts` counts a verified identity on the Person as well as on a Player, so the row upgrade must not leave it on both; a command naming a P2 Player of another group locks that group's scope (`typed-store.ts`, the scopes an input names); the order of groups on one's own profile follows the rows, so it may change for an account in several groups.

## 10b. Added on 2026-12-11, while building P2 (C24.15)

Choices made in P2, for the owner to confirm.

- **A link records when it was made** (`linkedAt`), so an organizer's 30-day window to unlink is counted from the link, not from the Player.
- **The Player that keeps a Person's id is never unlinked.** An account holder's first Player holds today's id and the Person's history in that group; unlinking it would leave the Person with an id that names a Player of someone else's group. The person leaves the group instead. Every other Player of theirs unlinks as decided (the person at any time, an organizer within 30 days).
- **A claim starts a Person.** Claiming a profile makes the claimant's Person from the Player's record, and links that Player. A sign-up makes a Person only; their first group makes their first Player (founding, an invite, an invitation answered).
- **Linking goes through an invitation.** An organizer invites a Person naming the Player to link; the Person's answer links it, joining the Players if the Person already had one there. Nobody links a Person without their word.
- **Joining two Players re-points the group's rows**, money included, so the joining commands (`mergePlayers`, `linkPlayer`, `answerGroupInvitation`) write with the store's `merge` rewrite, the one exception to rows that are never edited. Refused when both played on one day (the day's rows would count one person twice) or when either is linked (the person decides that, through an invitation).
- **After a rollback to P1**, a derived Player (`${id}~${groupId}`) is shown by its own name and record: P1 reads no Person on a Player whose id differs. Nothing is lost; the Person's identity shows again once P2 is back.
- **Returning to P2 after a rollback needs a new upgrade entry.** A recorded upgrade never runs again, so what P1 wrote meanwhile (membership rows, personal edits on a same-id Player) stays as P1 left it: still read, but not folded. The re-release appends an entry (`<date>_person_player_again`) whose `run` is the same fold; the fold carries those rows over (proven on PGlite, C24.15).
- **One person sees one group differently in an open tab of the previous release.** That tab knows the viewer by today's id, and in the group joined second their Player now has a derived id, so it takes them for someone outside that group until reloaded (in production: the one account holder in both live groups, in Idish Fut). The same holds after a rollback to P1.

## 10c. Decided by the owner on 2026-12-12, for P3b (C24.16)

- **The groupless Player P2 left beside an account in no group is dropped** by P3b's row upgrade, once its Person exists, when it shares the Person's id and nothing names it; any other Player without a group or a standing refuses the release. Such a person stays a Person only, as every sign-up from P3b, and the network reads the Person (`networkSubjectOf`): they answer calls, have a card and are vouched for.
- **The rollback limit is accepted.** After a rollback of P3b's release, such a person signs in and saves their contact and availability, but answering a call is refused and their card is missing until P3b is back, as anyone who signed up on the previous release. The other choice, allowing a Player without a group, was not taken.
- Still open: a read-only count of such people in production, on the owner's word.

## 10d. Added on 2026-12-12, while building P3c (C24.16)

Choices made while the owner was away, for the owner to confirm.

- **Who has an account is read from the Person, everywhere** (`accountFactsOf`): a Player with a Person behind it (`personId`) is someone with an account, and whether they verified who they are is their Person's `identityVerified`. A Player's own `account` is read nowhere, not even as a fallback, so a stale value P2 left on a row (claimed, or verified) changes nothing. The fold and the old row upgrades still read it: they are the old shape's readers, and go with P3d.
- **The served Player keeps `account` in P3c**, derived from the Person (`shownPlayer`), because P3b's web app reads it. P3c's own web app reads `personId` and the Person instead (`useAccountFacts`), so P3d may stop serving it.
- **The running build no longer declares `auth_user.player_id`.** Better Auth's adapter selects every column its table declares, so a build that only stopped writing the column would still name it on every session read and break once P3d drops it. `auth-schema.ts` keeps the column for Drizzle Kit only (`authUser`); the server's table is made of `authUserColumns`.
- **P3c drops the unique index `auth_user_player`.** An account that gives its Person up (a rebind) keeps a stale `player_id`, since P3c no longer writes the column; after a rollback, P3b writes `player_id` for the account that takes that Person, and the index would refuse it. Nothing reads the column since P3b, and one account per Person stays by `auth_user_person`.
- **The export still carries `playerId`, as `null`**, so P3b's import reads an export made by P3c; the import fills `person_id` from `playerId` for an export made before P2, as P3b's backfill does.
- **`verifyIdentity` writes the Person only**: every actor has one since P3b.
- **A guest is a Player nobody stands behind, as served too** (`isGuest`): no Person, and not a card that withholds who they are (`ageBand` `withheld`, a stranger's card or a group's view of someone linked, which names no Person). Without the second half a linked visitor of the group would read as a guest and be offered a claim link.
- **The membership tables are dropped one release after P3d, not with it.** P3c's build still reads `memberships` and `removed_memberships` (every stored resource is loaded, the archive with them), so a P3d migration that dropped them would break P3c in the minutes between migrate and deploy, and on a rollback to it. P3d stops reading them and drops only `auth_user.player_id`, which P3c no longer names; the release after it (P3e) drops the two tables, which nothing names by then. Moving the reads into P3c instead would take the fold and the seed with them.

## 10e. Added on 2026-12-12, while building P3d (C24.16)

Choices made while the owner was away, for the owner to confirm.

- **The fold's row upgrades stay, as checks.** A shipped entry is never removed or renamed, so `20261209_billing_unset`, `20261210_identity_unverified` and the three fold entries keep their names. Their rows and field are gone, so each now changes nothing on a store of the new shape and refuses, writing nothing, one that still holds a Player without its group or standing: such a store (a copy from before P3b) is brought forward through P3c first, which still has the fold.
- **The seed is written as Players and People, from who is in which group** (`seed-people.ts`). A seed still says, for each person, the groups they are in and how; that is written straight as a Player of each group (the first, by when they joined, keeps their id; any other is `<id>~<group>`) and a Person for each account. It was proved equal to what the fold made of the old seed, row for row and in order, `account` aside.
- **The live helpers the fold held move out of it**: re-pointing a group's rows (`repoint.ts`, for linking and joining two Players), and starting a Person from a Player (`personFrom`, `recordOfLinked`, in `person-player.ts`). A Person starts unverified.
- **The web keeps its memberships**, derived from the Players, as a collection of its own (`CollectionName`); what a named query is answered from names the Players instead.
- **The stored overall's row upgrade (`20261211_stored_overall`) keeps its name and now stores on the Players alone**: the membership rows it also filled are gone, and production ran it on them in release 17.
- **The store's move from `store_rows` leaves the membership rows behind**, and its digest leaves them out too, so the two digests still agree by construction.
- **A confirmed phone on an invite link is no account**: the Player it makes is the group's own, linked to no Person. Before P3d it said `claimed`, which nothing read since P3c.

## 10f. Added on 2026-12-12, while building P3e (C24.16)

- **P3e is one migration** (`20261212110545_membership_tables`): it drops `memberships` and `removed_memberships` and their declarations, nothing else. Its rows in `store_rows` (the mirror the typed store keeps until its own N+1 release, `docs/backend.md`) stay: nothing reads them, and the move and the digest leave them out since P3d.
- **The rehearsal signs in at every step from 18** (`scripts/rehearse/probe.mjs`): on each release and on its rollback, the accounts signed in earlier read themselves, the organizer writes (their contact and a guest Player, read back through the players' list), and someone new signs up. The Player write is what makes a rollback read a row the newer build wrote, so it proves a row shape as well as a dropped column. `health` alone would not see a build that still names a dropped column, since only the account flows read `auth_user`.

## 11. What changes elsewhere

- **architecture.md section 6**: the owner's principle, marked built in P1 to P3e; "One person, many groups" rewritten for the Person and the Player (done with P3e).
- **Glossary (section 13)**: `Person` added; `Player` becomes "how one group sees and records someone"; `Membership` is a member Player's standing, derived and never stored (done).
- **Section 10**: the "Personal data" and "A person's history across groups" items read the Person; the examples of C24.6 use the journeys of section 3.
- **Section 17**: "Merging two profiles of one person" is replaced by this design.
- **Section 20**, "Members and how they pay": every way into a group makes a member Player; a hired keeper is a visitor.
- **Section 22**: availability, applications and contact are the Person's.
- **Section 5**: a join of two Players of one group is the one write that rewrites who append-only rows name.
- **Section 10**, "The network card": vouches show who made them.
- **Section 26**: unchanged in substance; "both are in the group" reads "both have member Players there".

## Appendix A. Today's player fields, sorted

| Field (today) | Kind | Where it lives |
| --- | --- | --- |
| First name, last name | Who someone is | Person; every Player keeps a recorded name |
| Display name (`nickname`) | Both | Person's own; the group's overrides there |
| Photo | Who someone is | Person; an unlinked Player's own picture |
| Birth date, `adultFrom`, age band | Who someone is | Person; an unlinked Player's record |
| Country | Who someone is | Person; an unlinked Player's record |
| Height, weight | Who someone is | Person; an unlinked Player's record |
| Club | Who someone is | Person; an unlinked Player's record |
| Contact | Who someone is | Person only |
| Person code | Who someone is | Person only |
| Account, identity verified | Who someone is | Person only (an unlinked Player has no account) |
| Main position, other positions | Both | Person's default; the group's override |
| Foot, weak foot, skill moves | Both | Person's default; the group's override |
| Role, billing, joined, brought by, left | The group's | Player (its standing) |
| Attributes, playstyles | The group's | Player |

## Appendix B. Fields that name a person, sorted

| Names a Player (inside a group) | Names a Person (outside any group) |
| --- | --- |
| Match events (scorer, assist, card, kick, recorder), lineups, sides, reinforcements | Availabilities |
| Attendances, tallies, teams, drafts, the next-match plan | Call applications and invitations to a call |
| Ledger parties, pools, attachments' uploader | Club managers |
| Reviews (subject and author), attribute changes (subject and author) | Who added a venue, venue changes, who asked for or decided a booking, a venue's media and its files' uploader |
| Ties, vouches | A group invitation's invitee |
| Ballots of a pelada's and a championship's polls | The account (`auth_user`) and claim links' maker when it is the operator |
| Invites' maker, group invitations' inviter | A Person's photo |
| Rulings, the championship log, notices seen | |
| A group's media (author, uploader, people tagged), notes on it | |
| An unlinked Player's photo and its uploader | |

## Appendix C. The build, in order

1. **Read-only count on production** (section 6.2), by the owner or the coordinator.
2. **P1**: the contract learns and every reader reads the new shape (the actor, standing); the tables are added (a migration, watched alone: Squawk and the rehearsal).
3. **P2**: the row upgrade, the actor as Person, the new commands and named queries, the web app on the new shape, the seed rewritten, the money and trust suite updated. The largest piece; it is one release because the web app switches with it.
4. **Stage B** (C22.3) on the new resources.
5. **P3a to P3e**: the old shape removed, one release at a time, each once the one before is no longer a rollback target (section 6.3).
6. **C24.3, C24.5, C24.6** read through the model (rule 2 by link, rule 4 by member Players).
