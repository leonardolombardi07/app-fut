# Person and Player

The model of who someone is and how each group sees them, with its rules. Built and in production. `docs/architecture.md` section 6 carries the principle; where the two differ, architecture.md wins. Deleting an account is [notes/erasure.md](notes/erasure.md).

## 2. The model

### 2.1 Person

A Person is who someone is: the same in every group, made by the person when they sign up, edited only by them. Only someone with an account has a Person; there is no Person nobody owns. It holds who they are (names, face, birth, nationality, body, club), how they say they play (positions, foot), how to reach them, their code, and whether they verified who they are. It holds nothing any group said about them. Whether someone has an account is read from the Person alone (`accountFactsOf`); a Player carries no account facts of its own.

A sign-up makes a Person only; their first group makes their first Player. Someone in no group stays a Person: the network reads the Person (`networkSubjectOf`), so they answer calls, have a card and can be vouched for.

### 2.2 Player

A Player is how one group sees and records someone. An organizer makes it (adding a guest), or the group makes it when someone comes in (creating the group, accepting an invitation, joining by a link, being approved from a call). Only the group edits it. Every Player belongs to exactly one group, for good, and anchors that group's history, so it is never deleted (a join of two, section 3.9, is the one exception).

It holds the membership as its **standing**, one of three:

- **member**, with a role (admin, member, guest), billing, and since when;
- **visitor**: named in the group's rows without being a member (a hired keeper, someone from a call who played one day);
- **left**: was a member; keeps when they left and the role and billing they had, so putting the removal back is exact.

Group and standing are required of every stored Player (`storedPlayerProblem`) but optional in the contract: a reader outside the group gets a Player without its standing or the group's ratings (`playersAsRead`), a stranger a name only. A Player is in its group's scope (`g:`).

Everything the group thinks of someone sits on the Player or in rows keyed by it: attributes, playstyles, reviews, ratings, ties, vouches, money. A **guest** is a Player no Person stands behind (`isGuest`); a card that withholds who someone is is not a guest. A confirmed phone on an invite link makes no account: the Player is the group's own, linked to no one.

### 2.3 The link

A Player has an optional link to a Person, with when it was made (`linkedAt`). At most one Player per group and Person. Linking and unlinking change only the link: no row of history, money or opinion moves, and no id changes.

- **Linking takes both sides.** The group offers (a claim link for that Player, or an invitation to the Person naming that Player, by an organizer with `roster.edit`) and the person accepts. A link opens the Player's history and money to the person (read rule 2) and the Person's profile to the group (rule 4), so neither side links alone.
- **Before accepting, the person sees what comes with it** (section 3.2). A claim by someone with no Person yet starts their Person from the Player's record.
- **Unlinking takes one side**: the person at any time; an organizer with `roster.edit` only within 30 days of `linkedAt`, so no organizer can later take a person's history away. A wrong link undone leaves the debt with the Player, where it always was.
- **The Player that shares its Person's id is never unlinked** (section 2.5).
- **Every link and unlink is kept** in the group's log of links (`playerLinks`, append-only), and the person is told of an organizer's unlink.
- **Deleting an account** ends its links; each group keeps its Player under the name it recorded, with history and money (decision 4).

### 2.4 Traits

A trait sits where its meaning lives:

1. **Who someone is** (names, face, birth, nationality, body, club, contact, code, account). The Person's. While a Player is linked, the group shows the Person's value and cannot edit it. An unlinked Player holds the group's own record, typed by an organizer.
2. **How someone plays and what the group calls them** (positions, foot, weak foot, skill moves, display name). At both levels: the Person's value is the default, a value on the Player overrides it inside that group only. The person cannot change a group's override; the organizer sees what the person says beside it and drops it with one tap (section 3.5).
3. **What the group thinks and does** (standing, role, billing, attributes, playstyles, ties, reviews, ratings, money). The Player's alone, never shown outside the group, never copied to the Person, except by an organizer of two groups starting a Player from the other (section 3.10).

A **vouch** is none of these: a statement a member makes for the network, only ever in favour, shown on the network card with who made it and their group (decision 7).

Two rules make the levels safe:

- **A Player always holds a name of its own.** A Player made for a Person starts with the Person's names as they were then. While linked, the Person's current name shows; after an unlink or an account deletion, the group's recorded name shows again. Nothing else of who someone is is copied: a Player that never had a photo of its own shows initials.
- **A trait is read through one function**, the shown value: the Player's override, else the linked Person's value, else the Player's own record (`shownPlayer` in `@repo/domain`). Every screen, the balancer and the seating rule read it. Server lists and named queries make it from the store; a subject carries Players as stored with their People beside them and the web makes it from the two (`useShown`), so a renamed Person reaches every Player of theirs. Cross-group reads (the network card, Descobrir, search) read the Person alone, never a group's override.

Birth and age are the Person's: a group's recorded birth year never decides anything about a linked person.

### 2.5 Ids

- **Inside a group's rows a person is named by their Player there; outside any group, by their Person.** Match events, lineups, attendances, ledger parties, reviews and their authors, ballots, ties, vouches, an invite's maker: a Player. Availabilities, call applications, club managers, venue edits and bookings, a group invitation's invitee, a Person's photo: a Person.
- **The actor is the Person.** An account binds to a Person (`auth_user.person_id`). A command acting inside a group resolves the actor's Player there (at most one, `playerIn`) and checks its standing and role; that Player is what the rows record.
- **Ids are opaque and never reused across kinds**, with one exception from the migration (section 6.2): an account holder from before it has a Person and a first Player with the same id. The two are told apart by the field's type, never by the value (`sameId`).
- **The Player that shares its Person's id is never unlinked**: unlinking it would leave the Person's id naming someone else's Player. That person leaves the group instead.
- **Rows outside any group still name the Person in fields called `playerId`** (an application, an availability, a venue's `addedBy`, `Club.managers`). Open: renaming them to a Person's id, a contract change in steps (an optional new input, the web on it, the old one gone).
- **`removeMember`, `restoreMember` and the attribute commands still take a `membershipId`**: a member Player's key (its kept membership id, else its own id). Renaming the input to `playerId` follows the same steps.

### 2.6 What this reverses

architecture.md section 6 once rejected "a `Player` per group linked to an account". Every cross-group read does need the link, but those reads are few and named (career, network card, Descobrir, code, search, a hired keeper). And linking replaces merging: a group's guest record is linked, never folded into anything.

## 3. Journeys

People: **Ana** organizes the group Quinta (and Terca); **Bruno** is a member of Quinta; **Carlos** is an outside keeper; **Duda** left Quinta; **Fabio** is a guest Ana added; **Gil** organizes Sexta. Only the journeys that state a rule are kept.

### 3.2 Fabio is linked

Ana offers Fabio his guest Player. Before accepting he sees the group, the name it uses, the days played and what he owes. On accepting, each empty field of his Person that the Player's record fills is offered, and only what he ticks is copied; after that the Person rules those fields. If he already had a Player in Quinta, accepting joins the two (section 3.9). The group's guessed birth year stays in the Player's record, unseen while linked.

### 3.4 Duda leaves and returns

Ana removes Duda: her Player's standing becomes left; the link stays. Duda keeps her days and numbers in Quinta (rule 2), not Quinta's other data; Quinta sees her only by her minimal card. When she comes back it is the same Player (one per group and Person), member again, with the group's view as it was (decision 8). The same holds for a visitor who becomes a member.

### 3.5 A group's override

Ana sets Bruno's display name in Quinta to "Tatu" and his position to VOL; Bruno's Person says "Bruno, ZAG". Quinta shows "Tatu, VOL"; everywhere else shows his Person. Ana sees "Bruno says ZAG" beside the override and can drop it to follow him again. If Bruno later changes his Person, Quinta keeps its override until Ana drops it.

### 3.7 A hired keeper

Carlos applies to Quinta's keeper call and Ana approves: Quinta gets a visitor Player linked to his Person, and the booked attendance names it. Carlos reads that day and his own lines (rule 2), nothing else of Quinta; Quinta sees his minimal card, not his profile (one day as a keeper opens no profiles). Next time it is the same visitor Player; invited as a member, the same Player becomes one. His network card counts both days and lists vouches with who made them.

### 3.9 Two Players of one person in one group

Joining makes the group's rows name one Player:

- **In one write**, every row of the group naming the second Player is re-pointed to the first (goals, lines, answers, teams, money, reviews, attribute changes, ballots, ties, vouches) and the second is deleted. It is the one write allowed to rewrite append-only rows (the store's `merge`, `repoint.ts`): it changes who a line is about, never what happened, and only inside one group. Nothing reads through an alias afterwards.
- **Refused when the two met on one day** (one pelada, match or poll): one human cannot be both; the day is corrected first.
- **An organizer joins only unlinked Players** (`mergePlayers`, `roster.edit`). When either is linked, the join goes through the person: the organizer offers the other Player and the person's acceptance joins them (`linkPlayer`, `answerGroupInvitation`), having seen what they take on. Two Players linked to different Persons are never joined: unlink the wrong one first.
- A queued command naming the deleted Player is refused like any command naming something deleted.

Duplicates are kept rare at the doors: adding someone suggests a group member with a close name (`add-person-sheet.tsx`).

### 3.10 A guest in two groups

A guest is never shared between groups (decision 6). An organizer of both groups may start a Player from the other group's, ticking what to copy, from nothing to all of its record and view (names, photo, positions, foot, birth year, attributes, playstyles). Before attributes or playstyles the screen warns that the other group's organizers will see those ratings. Never copied: days, goals, money, reviews, ties. After the copy the two share nothing; they meet in one Person only when the guest gets an account and links in each.

## 4. Commands and named queries

The contract (`packages/domain/src/contract.ts`) is the list. The rules it follows:

- Group rows (events, attendance, money, reviews, ties, votes) name Players; the actor is resolved through the Person.
- The person edits their Person (`updatePerson`, `setPersonCode`, `setContact`, `verifyIdentity`); the group edits its Player (`updatePlayer`), which refuses who-someone-is fields on a linked Player.
- Every way into a group makes or reuses the group's Player for that Person, never a second: joining by a link while signed in takes their Player there if there is one (member again if left); approving from a call makes a visitor on the booked attendance, or for a championship a member with the role guest.
- Availabilities, applications and invitations to a call are the Person's.
- Every championship has a group: creating one without picking a group makes one, with the creator as its organizer (decision 5).
- Cross-group named queries (`whoAmI`, `findPeople`, `networkCards`, the career, `myCalls`, `discoverFeed`, `freePlayers`) go by Person. Group queries name Players by their shown name; the public ones never show a Person's profile.

## 5. History stays valid

- **No stored row changes id**, except by a join (section 3.9).
- **A group's projections** (scores, tables, statistics, rankings, ratings) read Players and never look at links, so linking or unlinking moves no number in a group.
- **The career and the network card** are projections over the Person's current links, never stored: a link adds that group's history at once, an unlink takes it away, a relink brings it back.
- **Money is the Player's.** A debt stays with the Player through any link change; the person sees it only while linked, and before accepting.
- **Reviews and ratings** are about a Player, by a Player, in one group; never part of the Person or the career.
- **Attribute changes** from before the model carry a membership id beside the player id; readers use the player id.
- **A photo** belongs to a Person (their face) or to an unlinked Player (the group's picture). Photo ids never change. A Player's photo is uploaded by a member of its group or by its Person; group media by the uploader's Player there; a venue's media by the Person.

## 6. Migration

Done: every player row became a Player of one group, each account holder a Person. The old shape (memberships, the global player, `auth_user.player_id`) is gone from the code and the database.

### 6.2 The precondition

Each existing player row became exactly one group's Player and kept its id. An account holder's Person kept their old player id, and so did their Player in the group they joined first; in any other group they got a Player with a derived id (`<id>~<group>`), and only that group's rows were re-pointed. A guest is never in two groups. The seed is written the same way (`seed-people.ts`).

### 6.3 The releases

The model shipped in released steps, each one alone and only once the one before was no longer a rollback target (expand and contract: `docs/backend.md`, "Migrations and rollback"). Code comments name them:

- **P1, learn**: the contract knows the Person and the Player's new parts; the `people` table and `auth_user.person_id` added; readers read the new shape.
- **P2, write**: the row upgrade (the fold, section 6.2); the actor is the Person; the new commands; the web on the new shape.
- **P3a, the web lets go** of memberships and the old commands; a second fold for what a rollback wrote.
- **P3b, the API lets go**: `auth_user.person_id` backfilled and read alone; `memberships` no longer served; old commands gone; an actor with no Person refused.
- **P3c, stop writing** `auth_user.player_id` and a Player's `account` (account facts are the Person's); its unique index dropped.
- **P3d, stop knowing**: `auth_user.player_id` dropped; memberships leave the resources; the seed written in the new shape (section 6.2).
- **P3e**: the `memberships` and `removed_memberships` tables dropped.

What the code must still respect:

- **A shipped row upgrade is never removed or renamed.** The fold's entries stay as checks: on a store of the new shape they change nothing; one that still holds a Player without its group or standing (a copy from before P3b) is refused, writing nothing. Such a copy is brought forward through the P3c build first, which still has the fold.
- **An export from before P2** names only the player: the import fills `person_id` from `playerId` (`transfer.ts`), which the fold made the Person's id.
- **The money and trust suite** carries the rules of section 2.3 (both sides to link, one to unlink, no money moves) and of section 3.9.

## 7. Stage B

How the model sits in subjects (`packages/domain/src/subjects.ts`, [data-loading.md](data-loading.md)):

- `core:<group>` holds the group's member Players. Visitor and left Players travel as named rows beside the subjects whose rows name them. A Person is never in a group's subject.
- `me:<person>`: the reader's Person whole, every Player linked to them in any standing (each cut by its group's field rules), their invitations, link offers, availabilities and applications.
- A field typed as a Player id names a Player, one typed as a Person id names a Person. A named Player brings its Person, cut by read rule 4.
- A Player's write moves its group's subject and its Person's `me`; a Person's edit moves their `me` and the core of each group where they have a member Player; a link or unlink moves the group's core and the `me` of the Person before and after, and their `access` in the group.

## 8. The four read rules

1. **A group's data is read only by its members**: Persons whose Player there is a member. An unlinked Player reads nothing; a visitor or someone who left is not a member.
2. **What is about you is yours**: the rows naming any Player linked to you, in any standing, and your Person. That covers a career in groups you left and days as a guest or hired keeper. A group's opinions of you (attributes, reviews, ratings, ties) are the group's, not "about you". Because this rule follows the link, a link needs both sides.
3. **What an organizer published is everyone's.** A public page shows a Player's shown name, never a Person's profile.
4. **A Person's minimal card is any signed-in person's; the full profile only a group-mate's**: someone with a member Player in a group where you have one too. A visitor or someone who left is not a group-mate, either way.

No group's opinion leaves the group: it never travels through a link.

## 10. Decisions in force

1. **Two Players of one person in one group are joined** (section 3.9). Rejected: leaving two records (a history split for good); a join read through an alias (a reader that forgot would count a person twice).
2. **Account holders from before the model** got their Person from their profile without being asked.
3. **Unlinking**: the person at any time; an organizer within 30 days of the link. Rejected: an organizer at any time (could take a history away); the person only (a group could not undo its own wrong link).
4. **Deleting an account** erases the Person and ends its links; each group keeps its Player under the name it recorded, with history and money, as shared-expense apps keep a departed member's expenses. No option to erase the name from the groups (a guest may be forgotten by the group: [notes/erasure.md](notes/erasure.md)). Open, for the lawyer: that this holds under LGPD, debts included.
5. **Every championship belongs to a group**; creating one without picking a group makes a group for it.
6. **A guest is never shared between groups.** An organizer of both may start a Player from the other group's (section 3.10).
7. **Vouches are in favour only and show who made them** (minimal card and group); the form says so before vouching. Rejected: vouching against (an opinion nobody can answer, while facts such as show-up already carry bad news); counts without names (less credible, nobody answers for a vouch).
8. **Someone who comes back** gets their same Player, with the group's view as it was.

## 10a. Choices made while building

Folded into sections 2 to 6. The rename of `playerId` fields outside any group did not happen (section 2.5).

## 10b. Choices made while building the links

Folded into sections 2.3 and 3.9: linking goes through the person's acceptance; an organizer joins only unlinked Players.

## Open

- Renaming the `playerId` fields that hold a Person (section 2.5).
- The tick list on accepting names what the profile lacks, without the group's values (showing them needs a new read rule).
- For the owner to confirm: declining an offer ("Nao sou eu") blocks a new invitation from that group for 30 days (`invitationBlock`, built).
- The other doors against duplicates: asking someone who opens a group link whether the group already knows them, and showing organizers a new Player that resembles an unlinked one.
- For the lawyer: decision 4 under LGPD.
