# Erasure (LGPD): a person can have their data erased

The rules in force. Built and in production, but shut until the owner sets `ERASURES=on` (`docs/owner-setup.md`, item 15). How to run it, read a red run, and handle requests by email, from a guardian or from a family: `docs/operations.md`, "Erasures" (and "Export and import" for old files). The model it starts from: architecture.md section 6 and [design/person-player.md](../person-player.md), decision 4.

## 1. The rule in one paragraph

**What is someone's alone leaves. What a group's books need stays, under the name the group gave, linked to no account.**

- **Someone's alone:** their account, ways of signing in, their Person (names, face, birth, body, contact, code), their photos, what they connected, the vouches they gave, their open invitations and applications, their tags in media.
- **What a group's books need:** money rows, match records, attendance, and the opinions a group formed. Rows of a group name a Player by id, and the Player stays.

Afterwards nothing in the app leads from a group's record back to a human outside that group: no Person, no account, no search result, no network card. What a group recorded is its own record, like a club's paper scoresheet. Append-only rows stay append-only: erasure rewrites only what a row says about the person, never what happened.

## 2. The journeys

### 2.1 An account holder

Bruno owes R$ 40 in one of his two groups and asks on `/entrar/apagar` (the account page only; never through `/commands`, MCP or a batch). Before confirming he reads what leaves, what stays in each group under the group's name, that **a balance stays owed to the group** (its organizers may still contact him outside the app), that photos he appears in stay with the group, how long copies take (section 5), and that it cannot be undone after the grace.

- **What leaves:** as in section 1. Vouches are withdrawn, not shown as anonymous: a vouch needs someone who answers for it (decision 7).
- **What stays:** every row of each group that names his Player there, reviews he wrote and received included. Each Player shows the name the group recorded; the face falls back to the group's own photo, else initials. The link log gets one `unlinked` line marked `erased` per group.
- **What organizers see:** the Player unlinked. For 30 days a line on the roster says an account linked to a player was deleted, naming no one. Balances settle by hand as for anyone.

### 2.2 The only organizer (decision C)

A group with no organizer can do nothing. In the app, a person who is a group's only organizer cannot ask until they hand it over (another member made organizer) or delete the group (the usual tombstone; it hides everyone's history of it, so handing over is the first button).

By email, the operator still erases them if they will not choose: the law gives the right and the group cannot hold it hostage. The group stays read-only with no organizer, and every member sees a calm block on its home saying so, with one way out: write to the contact to take it over, and the operator makes them organizer (`restoreOrganizer`, server only). An erasure ends the organizer role with the link, so the member who takes over is the only organizer, under the usual guard.

### 2.3 A guest with no account (decision D)

A Player with no Person has nothing app-wide to erase: everything about them is the group's record. An organizer chooses "Esquecer este jogador" (`forgetPlayer`, `roster.edit`), asked first, irreversible:

- the name becomes "Jogador N", numbered per group and never reused, so a day's lines stay readable and a Player keeps a name of its own (person-player.md, section 2.4);
- what identifies them goes (other names, photo, contact, birth, body, country, club, code, and their photos' rows); what the group judged and what history reads stays (positions, attributes, playstyles, standing);
- every game, money row, review, tie and media tag stays. A balance still owed stays on "Jogador N", where nobody can tell whose it was; the sheet says so.
- Refused for a Player a person holds (linked, or held for that person's erasure) and for one already forgotten. It does not close an offer already sent, and does not stop an organizer typing a name again: the record is the group's.

A family asking by the contact: the operator cannot verify them and the data is not theirs, so the request goes to the group's organizers (named by role); the family may go to the ANPD. With no organizer acting, the operator forgets the Player.

### 2.4 A minor's guardian

Age is not modelled yet (`isMinorOn` answers no for everyone) and there are no guardian links, so a guardian asks by the contact. With proof of guardianship (looked at, never kept), the guardian's word stands even against the minor's account: LGPD article 14 puts a child's or adolescent's data in the parents' hands. The operator erases with no grace, so the minor cannot cancel. A minor with no account is 2.3. Guardian links become a product feature when an age rule returns.

### 2.5 Signing up again

A new account and a new Person; nothing joins them to the old one. The app keeps no list of erased emails: that would keep the email the erasure promised to remove. A group may offer the old Player to the new Person (`linkPlayer`) and the history comes back because the group kept it. A Player that shares the erased person's id (a profile from before Person and Player) can never be claimed, since a claim would bring that id back for someone else (`idErased` refuses the link when made, shown and used); the group offers it instead. Old vouches, photos and code do not come back.

## 3. Other people's devices

Erasure adds no mechanism to devices. It is one write that moves the version of every subject the person's rows sit in (their own, the core of each group they were linked in, every day and championship naming their Players); the signal goes out after commit.

- A phone that is on catches up within seconds; one away catches up at its next open with a connection ("since" for 30 days, whole after). Old values are replaced before a screen shows them.
- A photo is immutable by id: an erased one is a removed id, the photo route answers 404 and the faces cache drops it.
- A phone that never comes back keeps what it had until its browser clears the site. No app can reach it; the privacy policy says so in generic words.
- The person's own devices are signed out at once and wipe their store at next open. The outbox is theirs and never touched.

## 4. Decisions

- **A. Grace:** 7 days. At once every session ends and the person is hidden; signing in within 7 days cancels with everything as it was; on day 8 the irreversible part runs. No grace for a guardian's request or an operator's erasure after verification.
- **B. Who asks:** the person in the app, with a sign-in in the last 10 minutes; by email, the operator never acts on the address alone (runbook); a guardian by the contact with proof. An organizer can never erase an account holder.
- **C. The only organizer:** section 2.2. Rejected: handing the group to the longest member automatically (a role nobody asked for); deleting it with its last organizer (takes everyone's history).
- **D. A Player with no Person:** section 2.3. Rejected: removal only (the name stays); deleting its rows (changes others' scores and the caixa).
- **E. The recorded name (decision 4):** kept by default. The proposed basis, unconfirmed, is the group's legitimate interest and exercise of rights (LGPD article 7, VI and IX; article 16). Open for the lawyer: whether this holds, debts included; who controls a group's record; how long `store_commands` may keep an erased person's Player ids. If it does not hold, the fallback is `forgetPlayer` on every Player of the erased Person, money unnamed.
- **F. Media:** the person's tags go, the media stays: photos of a pelada are the group's and the uploader's. What they uploaded that no row uses goes; an upload a group's row still uses stays the group's.

## 5. Copies and how long each takes

The clock starts on day 8. **What the person is promised:** gone from the app at once; backups we keep delete themselves within 30 days; other people's devices drop it at their next connection. That holds only under item 15's settings (`docs/owner-setup.md`): Neon history and `pre-release/` branches under 30 days, exports expired at 28 days, the S3 rule `erased` (tag `erased=1`) expiring current and old versions, and the kept branch of a restore emptied (`docs/operations.md`, "Restoring", step 10). Never keep a copy of production past 30 days.

- **Live rows:** deleted or rewritten at once (section 6).
- **`store_commands`:** kept for ever; the person's own words are rewritten out, ids stay.
- **`store_events`, API logs, Sentry:** ids only, which name nobody once the account is gone; they age out on their own clocks.
- **S3:** the API never deletes; it tags, and the bucket's rule expires. Nothing is erased from S3 until that rule exists.
- **Outside our control:** the email provider's own retention; the person's Google grant (theirs to revoke).

## 6. How the rewrite stays safe

- **Only what is about the person and came from the person** is rewritten: the Person row, the inputs of their own profile, code, contact and availability commands, their photos. Rows of a group are not.
- **Free text typed by others is not searched** (a payee typed as "Bruno", a note): a search would never be complete and would edit other people's words. A stated edge.
- **The audit trail keeps its shape:** a rewritten input keeps its command, actor id, time and ids, so the log still parses and replays (`erasedCommandInput`). A replay recreates nothing of the person, because `erasePerson` is later in the same log; a restore to before an erasure comes back erased.
- **`erasePerson` is a command:** logged, its id derived from the request's so a rerun is acknowledged, refused for a Person already erased.
- **The money and trust suite owns it:** money rows unchanged byte for byte, balances equal before and after, a refusal writes nothing, a resend is acknowledged.

## 7. The switch

Asking, forgetting and the operator's door are all shut unless `ERASURES=on` on the API, on a build that writes row shape 14; the web shows them with `VITE_SHOW_ERASURES`. Shut, `/entrar/apagar` points to the privacy policy's contact and the API refuses to ask (503). A request the app takes must be carried out, so the switch opens only with the job (`erasures.yml`) and the S3 rule in place (item 15). Shape 14: the hold, the request, `forgotten` and the `erased` line are fields an older build would drop on write; from shape 14's writes, a rollback to such a build is refused writes (`outdated`).

## 8. Still open

Decision E for the lawyer (section 4). Unverified: Sentry's retention on its plan, the email provider's, and the ANPD's current response-time rules (LGPD articles 18 and 19: 15 days for a full answer).

## 9. Asking and the grace

**The hold.** Asking writes, reversibly: each Player linked to the Person moves its link aside (`erasureHold`), and the Person's code moves into the request (`Person.erasure`). Every read then sees those Players as a guest's and nobody finds the person by code; no read rule had to learn erasure (the hold and the request are server-only). Money rows are not touched. A held Player cannot be offered, merged, linked or claimed. Pending invitations to the person are withdrawn and their ids kept. A Person waiting to be erased reads to themself alone, and inviting them finds nobody. No new code is minted while they wait.

**Asking** needs a sign-in in the last 10 minutes, no group where they are the only organizer, and erasures open. Sessions end first, then the command runs: cut in between, the person is only signed out. A stale sign-in is answered on the page with a button to sign in again that returns to it.

**Cancelling.** Any sign-in cancels a waiting request before the session exists (`cancelWaitingErasure`): links and invitations come back, the code too if nobody took it. If the cancel fails, the sign-in fails and an `erasureCancelFailed` event is kept.

**(b) Day 8, resumable and loud.** The store's command `erasePerson` first, then `auth_user` (which cascades sessions, providers and grants). A run cut after the command finds it done and only finishes; one cut before starts again. The other order would leave a Person with no account, which no sign-in could cancel or finish. The job refuses, and fails, for a request with a session or an `erasureCancelFailed` event after it, and exits non-zero on any failure so GitHub emails the owner.

## 10. Day 8

The daily job (`erasures.yml`, `apps/api/src/erasure.ts`; steps in `docs/operations.md`, "Erasures") runs two passes: each request past its grace by the command, then every `erasePerson` in the log, each later step safe to repeat. Finishing from the log, not the request, is what lets a cut run or a replay after a restore be finished: the request is gone with the Person once the command commits. It stops looking at an erasure once its account is gone and 40 days have passed (a restore reaches back 7 at most and brings the account back with it). Before the account goes it reads the store whole and stops if anything still names the person.

- **The log is rewritten in its own transaction**, touching only `store_commands`, because the database's guard (`app.rewrite`) would open the money rows too.
- **A removed row keeps only its ids:** the typed tables keep a removed row's body beside its `gone` mark, so the Person, photos, availability and vouches (removed now or long before) are cut to `id` and their `...Id` fields.
- **Between the command and the account, nobody signs in to it:** the sign-in hook finds the Person gone with an `erasePerson` logged and refuses the link (403).
- **A held Player is in its person's own subject (`me`)**, so the scoped runner sees every group a cancel must name. The run deletes only the account the command named.

**The link log names a Person that may no longer exist** (migration `20261215003946_erased_person_links` dropped its key to `people`). The log is history: each line says what was true when written, as the command log's `actor` does, and an import of an export (which carries no removed row) would otherwise fail on it. While a Person exists every line is still written by a handler in the transaction that reads them, and only `erasePerson` removes a Person. The keys to `groups` and `players` stay.

- **Rollback of that migration** (not in the runbook): add the key back `NOT VALID`, which leaves the erased lines and checks only new ones. While rolled back, that build does not refuse a claim of a Player that shares an erased id; the job then stops with "Still theirs" and deletes nothing (`docs/operations.md`, "Erasures", a red run).

## 11. Forgetting a guest

The rule is section 2.3. The daily job finishes a forget for 40 days after the command: the `addPlayers` and `updatePlayer` commands that named the Player (or one joined into it) keep only the label (`forgottenCommandInput`), so a replay adds "Jogador N" and forgets it again; tombstones of Players joined into it keep only their ids; the photos' bytes go as an erasure's do. A Player joined into another keeps its number on the link line. Shut with erasures: a forget the job never finished would leave the name in the log and the face in the bucket.

## 12. The operator's door

Commands and procedures: `docs/operations.md`, "The operator's door". Each runs as the person it concerns, on the operator's channel. Not in the runbook: `erase` uses a request already waiting as it is, and run again after a cut only finishes the steps after the command; `organizer` also covers a guardian's request where the minor is the only organizer. The `reason` is kept in the log for good and says what kind of request came, from where and how it was checked, never a name, an email or the proof; a `reason` from anyone but the operator is refused, so a client's free text never stays in the log.

## 13. Erasures outlive an old export

An export writes beside it a list of the erasures and forgets it holds, read from the command log (ids and times; an erasure names the account by id, `erasePerson`'s `accountId`, never by email). An import re-applies every line with its original id, no grace, even for an only organizer (the person already asked). Procedure: `docs/operations.md`, "Export and import". Still waiting for the bucket: keeping the list there beside each export.
