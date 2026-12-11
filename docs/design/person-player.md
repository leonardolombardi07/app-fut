# Person and Player (design D8)

Backlog row C24.1. Written on 2026-12-10 from the owner's decision of the same day (`docs/roadmap.md`, "Decided by the owner on 2026-12-10") and from the code on local `main` at `a2ae10b2`. Nothing here is built. `docs/architecture.md` section 6 carries the principle; where the two differ, architecture.md wins. Stage B (C22.3, [data-loading.md](data-loading.md)) waits for this design.

The owner decided the model; this file designs it in full, says where it costs something, and proposes an answer to each hole. Section 10 lists what is still the owner's to decide.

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
| A championship with no group | Can be created by anyone signed in, but its games cannot be operated (the handlers refuse a competition with no organizer; roadmap, "Backend, no date") | `backend.ts`, `createCompetition` |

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
- **Unlinking takes one side**: the person ("this is not me", or ending it) or an organizer with `roster.edit` (a wrong link). Every link and unlink is kept in the group's audit log (who, when, which Player, which Person), and the person is told.

### 2.4 Traits

A trait sits where its meaning lives. Three kinds:

1. **Who someone is** (names, face, birth, nationality, body, club, contact, code, account). The Person's. While a Player is linked, the group shows the Person's value and cannot edit it. A Player with no link holds the group's own record of these, typed by an organizer.
2. **How someone plays and what the group calls them** (positions, foot, weak foot, skill moves, display name). At both levels. The Person's value is the default; a value on the Player applies inside that group only, and overrides.
3. **What the group thinks and does** (standing, role, billing, attributes, playstyles, ties, reviews, ratings, money, vouches). The Player's alone, never shown outside the group, never copied to the Person or to another group.

Two rules make the levels safe:

- **A Player always holds a name of its own.** When it is made for a Person, it starts with the Person's names as they were then. While linked, the Person's current name shows; after an unlink or an account deletion, the group's recorded name shows again. No other trait of who someone is is copied into a Player: after an unlink, a Player that never had a photo of its own shows initials.
- **Reading a trait goes through one function** (the shown value: the Player's override, else the linked Person's value, else the Player's own record). Every screen, the balancer and the seating rule read the shown value. Cross-group reads (the network card, Descobrir, search) read the Person alone, never a group's override.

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

If Carlos plays again next month, it is the same visitor Player. If Quinta later invites him as a member, the same Player becomes a member. His network card counts both days.

### 3.8 Bruno deletes his account

| Who | Sees | May change |
| --- | --- | --- |
| Bruno | Nothing more: his Person is erased | - |
| Ana | Bruno's Player in Quinta, unlinked, under the name Quinta recorded when he joined; his days, numbers and any debt as they were | Quinta's Player |
| Gil | The same in Sexta | Sexta's Player |

No row of history or money changes. Whether the groups keep the name they recorded is question 4.

### 3.9 Two Players of one person in one group

Before Ana sent Fabio his claim link, Fabio opened Quinta's group link with a new account and got a second Player, linked to his Person. Ana now tries to offer him the guest Player with his 14 days: refused, he already has a Player in Quinta.

- **If one of the two has no history** (nothing in the append-only logs and no finished day), Ana uses "join with": the empty one is deleted (a tombstone), its open answers are answered again on the other by ordinary commands, and the other is linked. Nothing is rewritten.
- **If both have history**, both stay: Quinta's records of Fabio are two, and only one is linked. Fabio's career shows the linked one. Whether a merge inside a group is ever built is question 1.

The doors make this rare: when Ana adds someone, the sheet suggests a Person she can reach with a similar name; when someone signed in opens a group link, they are asked whether the group already knows them, and the group's organizers see a new Player that resembles an unlinked one ("may be Fabio").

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
| `addExistingPlayer` | Removed in P3. A guest is a group's record: another group cannot add it (question 6). From P2 it answers "not found" in every case, as it answers today for someone out of reach |
| `joinByInvite` | Signed in: the person's Player in that group if there is one (member again if left), else a new member Player linked to them; never a second. Anonymous, while C21.15 keeps that path: an unlinked Player, as today |
| `setPlayerCode` | `setPersonCode`: the Person's |
| `setContact`, `verifyIdentity` | On the Person; inputs unchanged |
| `postAvailability`, `withdrawAvailability`, `applyToCall`, `answerInvitation`, `withdrawApplication` | The Person posts and applies |
| `inviteToCall` | Invites a Person |
| `decideApplication` | Approving makes or reuses the group's Player for that Person and names it: a visitor on the session's booked attendance; for a championship (a team's place, or a whole team's entry, whose applicant goes on its bench) a member with the role guest, as `ensureGuest` makes today |
| `vouchFor`, `reviewPlayer`, `withdrawReview`, `setTie` | Unchanged: about a Player, by the actor's Player in that group |
| `changeCompetitionPlayers`, `changeCompetitionTeams` | Unchanged: the group's Players |
| `createCompetition` with no group | Question 5 |
| Account flows (`account.ts`): sign-up, claim link, rebind | Sign-up makes a Person. The claim link offers a Player and runs `linkPlayer`. Rebind moves a Person to another account |

Named queries (`packages/domain/src/queries.ts`, and stage B's):

| Query | Becomes |
| --- | --- |
| `whoAmI` | The reader's Person and their Players |
| `groupPlayers`, `groupOverview`, `playerProfile` | A group's Players with their shown traits; a profile adds the Person, cut by rule 4 |
| `findPeople` | Persons only, as minimal cards; the group's own unlinked Players are in its core already |
| `search` | Its people are the Players of the reader's groups, by shown name, each with its group, as today |
| `networkCards` | By Person, counted over the Person's linked Players |
| `careerOutside` and stage B's `career` | One query, `career`, by Person: every linked Player in any standing |
| `invite` | Who is going: minimal cards for linked Players, the recorded name for the others |
| `keeperJob`, `myCalls`, `discoverFeed` | By Person |
| `myGroups` | The reader's member Players |
| `groupSessions`, `sessionDay`, `match`, `championship`, `groupMoney`, `groupTies`, `sessionAt`, `callSessions`, `venueAgenda`, `callCompetitions` | Unchanged: they name Players, shown by their shown name; the public ones (`championship`, `sessionAt`) never show a Person's profile |

## 5. History stays valid

- **Ids.** No stored row changes id. Rows name Players; today's player id becomes the Player's id in its group, and for account holders the Person's id as well (section 6).
- **Match events, lineups, attendances, tallies, ballots, rulings.** Keyed by Player, untouched. A group's projections (scores, tables, statistics, rankings, records, ratings) read Players and never look at links, so linking or unlinking moves no number in a group.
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

### 6.3 Three releases

| Release | Contract and rows | Tables | The web app |
| --- | --- | --- | --- |
| **P1, learn** | The contract knows the Person (`people`, empty), the Player's new optional parts (its group, its link, its standing with the absorbed membership, its kept membership id), a photo's owner, an invitation naming a Person and a Player. **P1 also reads the new shape whole**: the actor from `auth_user.person_id` when set (else `player_id`), standing from a Player's own standing when present (else its membership), in the handlers, `scope.ts` and the account flows. `reads` raised. It writes only the old shape | Additions: the `people` table, `auth_user.person_id`, indexes | Unchanged |
| **P2, write** | The row upgrade: each player row with one group becomes that group's Player, its membership (or removal) folded in; each account holder gets a Person with today's id, linked, with who they are and how they play; their Player keeps only names of who they are and the playing values that differ (none, at first); account holders in no group become a Person only; `auth_user.person_id` filled. The actor is the Person. New commands; old ones still accepted and translated; `memberships` and the old player fields still answered, derived from the new rows, for P1's web app. P2 still reads a membership row as a member standing, should one appear. `writes` raised | None new | Reads and writes the new shape |
| **P3, contract** | First a second fold (the same row upgrade, run again: it is written to run twice) for any membership row written meanwhile; then `memberships`, the archive and the old commands removed; the Player's group and standing required; the old fields gone | Drops: `removed_memberships`, `memberships`, `auth_user.player_id` (each once P2 is no longer a rollback target) | - |

Going back:

- **The API from P2 to P1** (Instant Rollback, rule 1): P1 reads the new shape, so members, roles and the actor stay right. P1 writes the old shape (a membership row for a new member), which P2 reads when it is put back again and P3 folds before removing. Nothing is lost and no row is read wrongly; the row shape guard keeps P1 writable because P1's `reads` already covers P2's `writes`.
- **The web app from P2 to P1**: P1's web app reads the old shape, which P2's API still answers.
- **A P1 tab open across the release**: right for every account that existed at the upgrade, since their Person and their Player keep today's id. Someone who signs up or accepts a link after the upgrade, in a tab opened before it, is shown as before (no profile, or not yet linked) until that tab is reloaded; the API judges every command by the new rules, so nothing is written wrong.
- **Restore** (rule 5) stays the way back from a wrong row upgrade: Neon's branch taken before the production run.

Notes:

- **Existing account holders are not asked to confirm** what moves to their Person: today those values are already shown and edited as theirs. Question 2.
- **Commands whose input changes** (`removeMember` naming a Player, the attribute commands) widen in P2 (either the old or the new input) and narrow in P3. That is allowed because no device keeps an outbox before D2 ([data-loading.md](data-loading.md), section 6). If P3 ships after D2, those commands take new names instead.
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
| The same human as two Players in one group before linking | Prevented at the doors (section 3.9); "join with" when one is empty; otherwise both stay. Question 1 |
| Statistics across a link and an unlink | Never stored: the career follows the current link; a group's numbers never depend on links (section 5) |
| A Person-level trait the group overrides, then the person changes | The override stands; the organizer sees the person's value beside it and drops the override with one tap (section 3.5) |
| Money owed by a Player later linked to a different Person | Money is the Player's; the person sees it before accepting and only while linked; a wrong link is undone by either side (sections 3.2, 3.6) |
| A Player blank after an unlink or a deletion | A Player always keeps a name of its own (section 2.4) |
| A hired keeper or a call guest has no membership today | A visitor Player (section 3.7) |
| A wrong link opens someone else's history (rule 2) | Two sides to link, one to unlink, all logged, the person told |
| A spiteful organizer unlinks a real member to take their career away | Logged and told; the person keeps their Person; question 3 |
| A group-chosen display name the person dislikes | The group's to choose, shown only in that group (section 3.5) |
| A guest known to two groups | Each group keeps its own record; they meet in one Person when he links in both. Question 6 |
| A championship with no group has no Players to name | Question 5 |
| `joinByInvite` making a second Player for someone signed in | Fixed by the new rule: their Player there, never a second (section 4) |
| Age | Ignored for now (C24.2). Birth and age are the Person's; a group's recorded birth year never decides anything about a linked person. When minors' rules return they read the Person |

## 10. Open questions for the owner

Each with the recommendation and the alternative rejected.

1. **Two Players of one person in one group, both with history.** Recommended: no merge; both stay, one linked, and the doors keep it rare. Rejected: a merge inside a group that resolves one Player to the other when read; every reader would pay for it forever, which is what dropping merges was for.
2. **Today's account holders.** Recommended: their Person is made from their current profile without asking, since they already see and edit it as theirs. Rejected: asking each to confirm, friction for a handful of people with nothing to gain.
3. **Who may unlink.** Recommended: the person, or an organizer with `roster.edit`, logged and the person told. Rejected: the person only, leaving a group with no way to undo a wrong link it made.
4. **Deleting an account.** Recommended: the Person is erased and its links end; each group keeps its Player under the name it recorded, for history and money; the person may ask the operator to anonymise those records too (the erasure command of section 8). Rejected: erasing the name in every group at once, leaving debts nobody recognises.
5. **A championship with no group.** Recommended: every championship belongs to a group; creating one without picking a group makes a group for it. Today such a championship cannot even be operated. Stage B's `k:` scope is unaffected: it says who may read an open championship (any signed-in person, what its public page shows), not who owns its rows, which are its group's. Rejected: a championship as a second kind of recording context, which every rule about Players would have to know.
6. **Guests across groups.** Recommended: `addExistingPlayer` goes; a guest is one group's record, and another group types its own; they meet in one Person when the guest links in each. Rejected: letting a guest record be read by two groups, a Person nobody owns.
7. **Vouches on the network card.** Recommended: they stay. The rule is "facts and statements made for the network rise as counts; opinions never", and a vouch is made for the network. Rejected: dropping vouches, which removes the only trust signal an outsider earns from a group.
8. **Coming back.** Recommended: someone who left and comes back gets their same Player, with the group's view of them as it was. Rejected: a fresh start (today's rule), which would need a second Player per group and person.

## 11. What changes elsewhere

- **architecture.md section 6**: the owner's principle, marked decided and not built, and this design's recommendations, marked as awaiting the owner (done with this file). "One person, many groups" stays as what is true now, and the rejected entry it reverses is marked reversed, standing until built; both are rewritten when P3 ships.
- **Glossary (section 13)**: `Person` added; `Player` becomes "how one group sees and records someone"; `Membership` goes in P3 (a Player's standing).
- **Section 10**: the "Personal data" and "A person's history across groups" items read the Person; the examples of C24.6 use the journeys of section 3.
- **Section 17**: "Merging two profiles of one person" is replaced by this design.
- **Section 20**, "Members and how they pay": every way into a group makes a member Player; a hired keeper is a visitor.
- **Section 22**: availability, applications and contact are the Person's.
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
5. **P3**: the old shape removed, once P2 is no longer a rollback target; may ride with B.
6. **C24.3, C24.5, C24.6** read through the model (rule 2 by link, rule 4 by member Players).
