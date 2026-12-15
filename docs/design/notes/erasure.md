# Erasure (LGPD): a person can have their data erased

C27.14, a design for the owner to read before anything is built. Nothing here is built, and nothing that cannot be undone is built before the owner has read it. Written on 2026-12-13 on the base `claude/c22-7-offline-f5ea7e`.

What it starts from:

- **Person and Player** (architecture.md, section 6; [design/person-player.md](../person-player.md), decision 4).
  - Deleting an account erases the Person and ends its links.
  - Each group keeps its Player under the name it recorded, with its history and money.
  - Decision 4 left one question "for the lawyer": does this hold under LGPD, debts included? This note keeps decision 4 as the default and lists the questions the lawyer must answer.
- **Append-only rows** (section 5): match events, the ledger and the logs are never edited.
  - The one rewrite allowed today is joining two Players (`mergePlayers`).
  - Erasure adds a second, narrower one: it rewrites what a row *says about a person*, never what happened.
- **Today** (roadmap, "Not built"): `/privacidade` says erasure is asked for by email and done by hand. Article 8 of the architecture plans it as "a separate anonymisation command".

## 1. The rule in one paragraph

**What is someone's alone leaves. What a group's books need stays, under the name the group gave, linked to no account.**

- **Someone's alone** means their account, their ways of signing in, their Person (names, face, birth, body, contact, code), their photo and what they connected.
- **What a group's books need** means money rows, match records, attendance, and the opinions a group formed.

After erasure:

- Nothing in the app leads from a group's record back to a human outside that group. There is no Person, no account, no search result and no network card.
- What a group recorded is the group's own record of its games and its caixa, the same as a club's paper scoresheet.
- Copies the app does not control (other phones, backups, logs, the error tracker) each lose the person on a stated clock. The longest is about 31 days (section 5).

## 2. The journeys

### 2.1 Bruno plays in two groups and owes money in one

Bruno plays on Thursdays in Quinta and on Fridays in Sexta. He owes R$ 40 in Sexta's caixa. He opens Você, then Conta, then "Apagar minha conta".

**What he reads before confirming**, in the calm register with no volt (money and trust):

- What leaves: his account, his photo, his profile, his code and his connected assistants.
- What stays in each group: Quinta keeps 14 days under "Bruno S."; Sexta keeps 9 days under "Bruninho" and **his balance of R$ 40, which stays owed to Sexta**.
- That the groups' organizers may still contact him about it outside the app.
- How long the copies take to go (section 5).
- That the erasure cannot be undone after the grace period (section 4, choice A).
- He confirms with a fresh sign-in: a link to his email, or Google. A session left open on a borrowed phone cannot erase him.

**What leaves:**

- His Person row: names, photo, birth date, body, contact, position as the default, his code, whether he verified who he is.
- His account: the sign-in rows, the Google link, every session (all devices are signed out at once), pending sign-in links, claim links, and the OAuth grants of any assistant he connected.
- His own photo file (section 6).
- His pending group invitations, open keeper applications and offers to link.
- The vouches he made. They show on other people's network cards with his name and group, and decision 7 says a vouch needs someone who answers for it. With no one left to answer, a vouch is withdrawn, not shown as anonymous.

**What stays, without naming him to anyone outside the group:**

- Every row of Quinta and Sexta that names his Player there, as decision 4 says:
  - goals, cards and lineups;
  - answers and attendance;
  - ledger entries, including the R$ 40 charge and its payments;
  - reviews and ratings about him, and reviews he wrote (they are the group's opinions and never left it);
  - attribute changes, ballots and ties.
- Each Player shows the name the group recorded. Shown values fall back to what the group holds: the group's own photo of him if it has one, otherwise initials.
- The `playerLinks` log gets one line per group, "link ended by erasure". No person is named on it, because the Person is gone.

**What Ana (Quinta) and Gil (Sexta) see afterwards:**

- Bruno's Player is unlinked, with no "has an account" mark. His history and Sexta's balance are as they were.
- Each organizer's Você shows a notice for 30 days: "Bruno's account was deleted; his Player stays with the group's record." This is the same channel as an organizer's unlink.
- Other members see the recorded name in lists and on the board. Nothing in the UI says why.
- Gil can still settle the R$ 40 by hand with a payment or a write-off. Sexta's books close the same way.

**If Bruno later regrets it:** within the grace period he signs in, and the erasure is cancelled with everything as it was. After that, see 2.5.

### 2.2 Ana is the only organizer of a group

Ana is the only organizer of Quinta. She asks to be erased.

A group with no organizer can do nothing: no day, no caixa, no roster change. So the app does not let her self-service erasure leave Quinta behind with nobody in charge. The erasure screen lists Quinta first, with two ways forward:

1. **Hand over.** She names another member organizer. This is the usual action (`roster.edit`), and that member is told.
2. **Delete Quinta.** This is the usual tombstone (section 8, "Deleting"), confirmed as it is today. Its caixa leaves sight with it, untouched.
   - The cost for everyone else: deleting the group hides every other member's history of it.
   - The screen says so. Handing over is the first button.

Only when no group would be left without an organizer can she confirm. From then on she is Bruno in 2.1.

If Ana asks by email instead of in the app, the operator asks her the same question. If she will not answer, the operator still erases her, because the law gives her the right and the group cannot hold it hostage. Quinta then stays:

- with no organizer, its records intact and read-only;
- with a line on its home saying it has no organizer;
- until a member asks, by the contact, to take it over. The operator makes them organizer, a logged operator action.

(Choice C.)

### 2.3 A guest who never signed in, asked about by their family

Seu Zé played Saturdays in Sábado for years. Mário, the organizer, added him by name; he never had an account, so he is a Player with no Person. His daughter Lúcia writes to the contact: please remove my father from the app.

There is no Person and no account, so there is nothing app-wide to erase. Everything about Seu Zé is Sábado's record. Two doors:

- **The organizer, in the app.** Mário opens Seu Zé's Player and chooses "Esquecer este jogador". This is a new organizer action, `forgetPlayer`, gated like `roster.edit`. It:
  - replaces his names with a neutral label ("Jogador 7", numbered per group so a day's lines stay readable);
  - drops his photo, contact, birth date, body, nickname, club and code;
  - keeps his position, attributes and playstyles, which are the group's opinions, as the history reads them;
  - leaves every row of history and money as it was.
  - A balance he still owes stays on "Jogador 7". The confirm sheet says so, because once forgotten nobody in the app can tell who owed it.
  - It cannot be undone. It asks first, as every irreversible action does (section 19).
- **Lúcia by the contact.** The operator cannot verify that she is family, and the data is not hers. So the operator forwards her request to Sábado's organizers, tells her who they are by role, not by name, and tells her that she may ask the ANPD if they refuse. If there is no organizer, the operator applies `forgetPlayer` as the operator.

(Choice D.)

Why the label instead of an empty name: a day's lines must stay readable ("Jogador 7 marcou"), and a Player always keeps a name of its own (person-player.md, section 2.4).

### 2.4 A minor's guardian

Lucas is 15 and plays in Sub-17 with an account. His mother Marta writes asking for his data to be erased.

Today age is ignored: `isMinorOn` answers no for everyone (C24.2), and there are no guardian links. So the app cannot know Lucas is a minor or that Marta is his guardian. The only way in is the contact, and the operator:

1. Asks Marta for proof that she is Lucas's guardian, such as a document showing her as the parent. It is looked at and not kept: the reply says that it was checked, never the document.
2. Asks Lucas's account for the same confirmation 2.1 uses, if Lucas can be reached. If Lucas cannot, or refuses, the guardian's word stands: LGPD article 14 puts a child's or adolescent's data in the parents' hands.
3. Runs the erasure as an operator command with a logged reason ("guardian request"). It is 2.1, without the grace period: the guardian asked, and the minor's account must not be able to cancel it.

If Lucas had no account (a guest), it is 2.3: the organizer forgets the Player, and the operator does it if no organizer acts within the legal time.

When the legal consultation brings an age rule back (`isMinorOn`), guardian links become a product feature of their own, and the guardian gets a button. Until then it is operator-only.

### 2.5 Someone erased signs up again

Six months later Bruno signs in again with the same email.

- He gets a **new account and a new Person**. Nothing joins it to the old one: the app keeps no list of erased emails. Keeping one would be keeping his email, which the erasure promised to remove.
- Quinta and Sexta still hold his old Players under the recorded names, now unlinked. If Ana wants him back with his history, she offers the old Player to his new Person, as with any guest Player (`linkPlayer`). Bruno reads the summary (days, balance) and accepts. His 14 days come back to his career because the group kept them, not because the app remembered him.
- If a group had forgotten his Player (`forgetPlayer`, 2.3), there is no name to recognise. The group can still offer the "Jogador 7" Player if someone knows it was him.
- His old vouches, photo and code are not coming back.

## 3. What other members' devices hold, and how a name leaves a phone that is away

The app keeps data on devices (architecture.md, section 9, "Kept on the device"; [design/offline-day.md](../offline-day.md)):

- the reader's subjects and named answers, in the device store;
- the faces of the players of held days, in the worker's cache;
- what a person queued, in the outbox.

Nothing is kept that the reader could not already see, and nothing is encrypted in the browser. Erasure uses the paths that already exist. It adds no new mechanism to devices.

- **The erasure is one write, like any command.** It moves the version of every subject the person's rows sit in:
  - their own (`me`);
  - the core of every group where they were linked, since the Player's shown name, face and account mark change;
  - every day and championship that names their Players.

  The signal goes out after commit.
- **A phone that is on** hears the signal and asks "what changed since". It gets the Player rows with their new shown values within a second. Kept named answers (career, network card, group facts) carry an `ETag` from before; the version moved, so the next ask gets the new answer.
- **A phone that is away** learns at its next open with a connection.
  - If it was away for under 30 days, the "since" read brings the changed rows (`subject_changes` is kept for 30 days).
  - If it was away longer, it reads its subjects whole.
  - Either way the old values are replaced before a screen shows them. The keeper's review (`confirmKept`) already asks again about answers read from a subject that moved.
- **Faces.** A photo is immutable by id, so an erased photo is a removed id.
  - The worker's faces cache drops a face once no held day names it. After the catch-up no row names it.
  - The photo route answers "not found" for an erased id, and the worker never keeps a failed photo.
- **A phone that never comes back online** keeps what it had until its browser clears the site:
  - Safari after seven days without a visit, unless installed;
  - otherwise when its owner clears it or signs out.

  The app cannot reach a device that never connects. No app can. The privacy policy should say this in generic words (piece 1).
- **Bruno's own devices** are signed out at once, because every session ended. At their next open the app finds no session and removes kept answers, held days and the device store, as a sign-out does today.
  - The outbox is never touched (offline-day.md), so anything Bruno queued stays on his own phone. Its sends are refused (no session), and after 30 days it is shown as not sent (owner decision 4 of 2026-12-13).
  - It is his own data on his own device. The erasure screen says to open the app once with a connection first if anything is waiting.

## 4. Choices for the owner

Each choice has a recommendation, marked **(recommended)**.

### A. Immediate, or a grace period

Journey: Bruno taps "Apagar" at 1 a.m. after a bad game, or someone who got into his email does it.

1. Immediate and final. Simple, but nothing protects against regret or a stolen session.
2. **(recommended) A 7-day grace period.**
   - At once: every session ends, his Person is hidden (no search, no network card, no code, no cross-group card), and the groups see him unlinked as in 2.1.
   - Signing in within 7 days cancels it, and everything is as it was.
   - On day 8 the irreversible part runs: rows rewritten, account deleted, photo tagged. The clocks in section 5 start then.
   - The person is told by email at both ends.
3. 30 days of grace. A common length, but it leaves data longer than a person who asked would expect.

A guardian's request (2.4) and an operator's request after verification have no grace period.

### B. Who can ask, and how they prove it

1. **(recommended) The person, in the app**, with a fresh sign-in, meaning a sign-in in the last 10 minutes, the same proof that protects money actions. This is the default door.
2. **(recommended) By email to the contact.** The operator never acts on the sender's address alone. They reply asking the person to sign in and confirm in the app. If the person cannot sign in (lost email), the operator asks for what only the account holder knows (groups, days) and decides, logged with a reason.
3. **A guardian**, by the contact only, with proof (2.4).
4. **A group's organizer for an account holder: never.** An organizer can unlink or remove a member, not erase a person.

### C. The only organizer

1. **(recommended) In the app: hand over or delete before erasure. By email: erase anyway**, leaving the group read-only with no organizer until a member asks to take it over (2.2).
2. Hand the group to the longest-standing member automatically. Fast, but it gives a role to someone who never asked.
3. Delete the group with its last organizer. This takes everyone else's history with it.

### D. What an organizer may do for a Player with no Person

1. **(recommended) Forget the Player** (`forgetPlayer`, 2.3): names become a neutral label, and photo and contact go. History, money and the group's opinions stay. The organizer does it, asked first, irreversibly.
2. Remove only (today's `removeMember`): the name stays. This does not answer a request to erase.
3. Delete the Player's rows: refused, because it would change other people's scores and the caixa.

### E. Decision 4 and the lawyer: the name the group recorded

Decision 4 keeps each group's recorded name for an erased account holder. This note keeps it, so the owner need not decide again unless the lawyer says otherwise. The lawyer is asked:

1. Does keeping the recorded name, history and an open debt in each group stand on the group's legitimate interest and its exercise of rights (LGPD article 7, IX and VI; article 16)? Who is the controller of a group's record: the app, the organizers, or both?
2. If not, the fallback comes from choice D: `forgetPlayer` applied to every Player of the erased Person, so each becomes "Jogador N". The only change would be running it as part of the erasure. Money stays, unnamed.
3. How long the audit trail (`store_commands`) may keep the ids of an erased person's Players, given that the rows it rewrites drop the person's own words (section 6).
4. The legal deadlines: article 18 and article 19's 15 days for a full answer. **Unverified**: the ANPD's current rules on response times.

### F. Media where the person appears

Photos and videos of a pelada belong to the group and the uploader.

1. **(recommended)** Erasure removes the person's tags, and the media stays. The confirm screen says "fotos em que você aparece ficam com o grupo; peça ao organizador para removê-las".
2. Erasure also deletes any media the person is tagged in. That removes other people's memories without their say.

## 5. Where copies live, and how long each takes

The clock starts when the irreversible part runs (day 8 under choice A).

| Where | What of the person it holds | What erasure does | Gone after |
| --- | --- | --- | --- |
| The database's live rows | Person, account, sign-in rows, grants, photo row, links | Deleted, or rewritten without the person (section 6) | At once |
| Other people's phones, online | Rows and answers naming the Person, faces | Caught up through the signal and "since" (section 3) | Seconds |
| Other people's phones, away | The same | Caught up at the next open with a connection | Their next open; never for a phone that never returns (section 3) |
| The person's own phones | Everything kept for them | Signed out; the next open wipes the store | Their next open; the outbox stays theirs |
| The database's history (Neon point-in-time) | Everything before the erasure | Ages out; a restore past it re-applies the erasure (piece 8) | 6 hours on Free, 7 days on Launch |
| The nightly export | Everything, including emails (operations.md, "Export and import") | Ages out by the bucket's lifecycle; an import re-applies erasures (piece 8) | The lifecycle's age. **Recommend 30 days.** Not set up yet: no bucket is chosen |
| `store_commands` (kept for ever) | Inputs of the person's own commands, such as the profile they typed | The person's own words are rewritten out of the inputs; ids stay (section 6) | At once |
| `store_events` | Account events with ids; refusals' messages | Nothing: ids now name nobody | 30 days, as today |
| API logs (Vercel runtime logs) | The actor's id; never names, emails or IP addresses | Nothing | 1 hour on Hobby (operations.md) |
| Sentry | `user.id` (the account's random id); never names or emails | Nothing: the id names nobody once `auth_user` is gone | Sentry's retention for the plan. **Unverified** (the Developer plan's own page). Deleting the user's events in Sentry is possible but not needed |
| Files in S3 | The person's photo, and copies of it the person owns | Tagged `erased`; a lifecycle rule expires it (section 6) | About 1 day for the live object. Old versions: 30 days today, sooner with a rule for tagged old versions (**Unverified** that a tag filter applies to noncurrent versions) |
| Files still in Postgres (`store_files`) | The same, before the move to S3 | Bytes deleted with the row | At once, then the database's history |
| The email provider | Sign-in emails sent to the address | Nothing we control | Its own retention. **Unverified** |
| Google | The person's grant to the app | The person revokes it in their Google account; erasure deletes our side | On their action |

So the person is told: **gone from the app at once; from every copy we hold within 31 days; from other people's phones at their next connection**.

## 6. How the rewrite stays safe

These are principles, not a field list. The pieces in section 7 name the fields.

- **What is rewritten.** Only values that are *about the person and came from the person*:
  - the Person row;
  - the inputs of commands the person sent to set their own profile, code or contact, in `store_commands`;
  - the person's own photo.

  Rows of the group (events, ledger, answers, reviews) are not rewritten. They name a Player by id, and the Player stays.
- **Free text typed by others is not searched.** That includes a payee typed as "Bruno", a moment's line, a note. A search would never be complete and would edit other people's words. An organizer edits what is editable, and the erasure screen says so. This is a stated edge.
- **The audit trail keeps its shape.** A rewritten `store_commands` input keeps its command, actor id, time and ids. Its personal fields become a marker. A replay of a rewritten command recreates nothing of the person, because the erasure command is later in the same log and is replayed too. Restore (operations.md, "Restoring") replays the log, so a restore to before an erasure comes back erased.
- **The erasure is a command** (`erasePerson`). It is logged, idempotent on its command id, and refused for a Person already erased. It is shaped so that replaying it twice changes nothing.
- **Erasures outlive an old export.** Importing an export from before an erasure would bring the person back. The store keeps a small list of erasures: Person ids, account ids and times, no names, no emails. That list is written to the bucket beside each export, and `import` applies every erasure on the list that its file predates (piece 8).
- **Files are never deleted by the API.** The API's key has no delete right, and keeps none. Erasure tags the object, and a lifecycle rule (an owner setting in AWS, like the `pending` rule today) expires tagged objects.
- **The money suite owns it.** Erasure checks trust and moves who a money row names, so it enters `packages/mocks/money-trust/` in the same change (AGENTS.md):
  - money rows are unchanged, byte for byte;
  - a refused erasure writes nothing;
  - a resent command is acknowledged;
  - a group's balances are equal before and after.

## 7. The plan in pieces

Each piece ships alone, in this order. "Reversible" means it can be rolled back with no data lost.

| # | Piece | Reversible |
| --- | --- | --- |
| 1 | **The texts.** `/privacidade` and `/termos`: erasure is in the app; what stays with a group; copies age out within a stated time; phones that never reconnect. Generic words, as the owner decided for legal texts. After the lawyer (choice E) | Yes: text |
| 2 | **The plan as a pure rule.** `erasurePlanOf` in `@repo/domain`: given a Person and their rows, what leaves, what is rewritten and what stays. Also `forgetPlayer`'s plan. Proven in the money and trust suite on the fixture, on throwaway PGlite through the real store if useful | Yes: code only, no write |
| 3 | **Asking, and the grace period.** `requestErasure` and `cancelErasure`: sessions end, the Person is hidden, the groups see him unlinked; signing in cancels. The Você screen with the sole-organizer step (2.2). Contract adds only | Yes: cancel restores everything; hiding is a flag |
| 4 | **The bucket rule for erased files** (the owner, in AWS): a lifecycle rule on tag `erased=1`, and one for its old versions if a tag filter applies to them (to verify first). Nothing tags yet | Yes: a setting |
| 5 | **The irreversible part.** `erasePerson`, run on day 8 or by the operator: the Person and account deleted, links ended with a line each, vouches withdrawn, invitations and applications closed, the person's own command inputs rewritten, the photo tagged, the erasure listed. Signals out. **The owner reads it on staging with sample data before it is released** | **No** |
| 6 | **`forgetPlayer`**, the organizer's action for a Player with no Person (2.3), and the operator's | **No** (per Player) |
| 7 | **The operator's door.** `backend.mjs erase <person> --reason ...` and `forget <player>`, the email procedure, and the guardian procedure in `docs/operations.md` | The script yes; each run no |
| 8 | **Erasures outlive restores and imports.** The erasure list beside each export; `import` and the restore runbook re-apply it. The export bucket's lifecycle (30 days) when the bucket is chosen | Yes |

Pieces 1 to 4 and 8 can go in any release. Pieces 5 and 6 go only after the owner has read them working on staging, and after the lawyer's answer to choice E. The question there is not whether to erase but what stays named, which only changes what piece 5 calls.

## 8. Not done here

- No spike. The note follows the code's existing paths:
  - the "since" read and `confirmKept` for devices;
  - the faces cache's eviction;
  - the export, import and restore runbooks.

  Piece 2 is where the rule is first proven on throwaway PGlite.
- **Unverified items:**
  - Sentry's retention for the Developer plan;
  - the email provider's retention;
  - whether an S3 lifecycle tag filter applies to noncurrent versions;
  - the ANPD's current response-time rules.

## 9. Asking and the grace, as built (C27.14 P1 and P2, 2026-12-14)

The owner's decision 65 is built up to the irreversible part, on branch `claude/c27-14-erasure-build`. Section 7's pieces 2 and 3 became this: the rule module (`@repo/domain` `erasure.ts`) and the ask with its grace. `erasurePlanOf` moves to piece 5, where its plan is used.

**The hold.** Asking does not set a flag that every read must remember. It writes, reversibly:

- each Player linked to the Person moves its link aside, into `erasureHold`, in the same place in the row;
- the Person's code moves into the request (`Person.erasure`: id, asked, due, the code).

So every read already in the app sees each of those Players as a guest's, and nobody finds the person by their code. No read rule had to learn erasure: the read rules only strip the hold and the request, which are server-only. Money rows are not touched. A held Player cannot be offered, merged, linked or claimed. A cancel moves each link back and gives the code back if nobody took it meanwhile; the rows are then exactly what they were. The money and trust suite proves it on the fixture, for whole reads and "since" (`erasure.spec.ts`, `subjects.spec.ts`).

**Asking.** Asking happens on the account page only (`/entrar/apagar`, `POST /api/account/erasure`). `requestErasure` and `cancelErasure` are refused on `/commands`, MCP and batches. Asking needs three things:

- a sign-in in the last 10 minutes (the session's start, since sessions are never extended);
- no group where the person is the only organizer;
- the app offering it (below).

Sessions end first, then the command runs: cut in between, the person is only signed out.

**Cancelling.** Any way of signing in makes a session, and making one cancels a waiting request, before the session exists (`auth.ts`, `cancelWaitingErasure`). If the cancel fails, the sign-in fails, and an `erasureCancelFailed` event is kept. Piece 5 refuses to erase anyone with such an event, or with any session, after their request. The landing then opens `/entrar/apagar?cancelado=1`, which says the request was cancelled.

### The six questions settled before piece 5

**(a) A fresh sign-in.** Bruno has been signed in for weeks. He opens "Apagar meus dados" (`/entrar`, signed in). The page shows everything, then in place of the button:
- "Para confirmar que é você, entre de novo";
- one button per way of signing in (Google today).

The button keeps `/entrar/apagar` as the page to return to, then starts Google. Google may not ask him anything if he is signed in there, and he lands back on the same page, now with the button. A refusal for staleness (the 10 minutes ran out on the page) says the same and offers the same buttons. Signing in with someone else's account is one tap away ("Trocar de conta"), and it also comes back.

**(b) Day 8, resumable and loud** (built in piece 5). The order of the writes:

1. The store writes, as one command (`erasePerson`): each held Player is unlinked for good, with a line each; the Person is deleted; the person's own command inputs are rewritten. Its command id is derived from the request id, so a rerun is acknowledged, not repeated.
2. Then `auth_user` is deleted, which cascades sessions, accounts and grants.

A run cut after step 1 finds the request done and only deletes the account. A run cut before it starts again. The other order would leave a store Person with no account, which a sign-in can never cancel or finish. The job lists the due requests, runs each, and exits non-zero if any failed, so GitHub emails the owner. It also refuses, and fails, for a request with a session or an `erasureCancelFailed` event after it.

**(c) The face.** Tagging the photo `erased=1` deletes nothing by itself. The object goes when a bucket lifecycle rule on that tag expires it. **That rule is a setting the owner makes in AWS (section 7, piece 4), and nothing is erased until it exists.** The app stops serving the photo at once, whatever the bucket does: from piece 5, the photo route answers 404 for an erased person's photo. During the grace the photo stays: nothing links it to the held Players, and a cancel must find it.

**(d) Copies.** The confirm screen promises exactly this:
- the account and profile are erased from the date shown;
- the backups we keep delete themselves within 30 days;
- other people's devices drop the data when they next connect.

The 30 days hold because:
- Neon keeps 6 hours of history;
- a `pre-release` branch expires 7 days after it is made;
- S3's old versions go in 30 days;
- the export has no bucket yet. When one is chosen, its lifecycle must be 30 days or less for this sentence to stay true (decision 65: 30 days).

The runbook (piece 7) says the same and no more.

**(e) The switch.** A request the app takes must be carried out, so the app takes one only while `ERASURES=on` on the API. Until then `/entrar/apagar` says to write to the privacy policy's contact, as `/privacidade` does, and the API refuses to ask (503). The owner turns it on once three things are in place:
- piece 5 is released;
- the S3 rule is set (c);
- `erasures.yml` is on.

A request is never left waiting with nothing to finish it.

**(f) The notice to organizers.** For 30 days after day 8, each group the person played in shows its organizers one line on the roster: "Uma conta ligada a um jogador do grupo foi apagada. O jogador continua no grupo com o nome que vocês registraram." It names no one: the group still knows the Player by its own name, and the notice does not say which one. It is built in piece 5.

**`/privacidade`** gains one sentence in "Seus direitos", naming no channel that could stop being true: "Você também pode pedir que sua conta e seus dados pessoais sejam apagados. O contato no começo desta página atende esse pedido."


## 10. Day 8, as built (C27.14 P3, 2026-12-14)

The daily job (`erasures.yml`, `backend.mjs erasures run`, `POST /api/admin/erasures/run`; `apps/api/src/erasure.ts`) refines (b) in three ways.

**The rest is finished from the log, not from the request.** Once `erasePerson` commits, the request is gone with the Person, so a list of due requests never finds a run cut after it. So the job runs in two passes. The first carries out each request past its grace with the command. The second takes every `erasePerson` the log holds and finishes it, each step safe to repeat:
1. the rows the command removed;
2. the log;
3. the files;
4. the sign-in rows;
5. the account, last.

The same pass finishes an erasure that a replay applied again after a restore. It stops looking at an erasure once its account is gone and 40 days have passed: a restore reaches back 7 at most, and brings the account back with it. Before the account goes, the job reads the store whole and stops if anything still names the person.

**The log is rewritten in a step of its own.** It is not part of the command, and it runs in a transaction that touches only `store_commands`, because the database's guard (`app.rewrite`) opens the money rows too. It covers the person's own commands that say who they are: profile, code, contact, availability. Their shape stays, so the log still parses and can be replayed (`erasedCommandInput`). What a group recorded of its Players is the group's and stays, names included (decision 4).

**A removed row keeps only its ids.** The typed tables keep a removed row's body beside its `gone` mark: the keys and scope checks read it. So the Person, their photos, availability and vouches (removed by the command, or by them long before) still said what they said. That step leaves each only `id` and its `...Id` fields.

**Between the command and the account, nobody signs in to it.** The sign-in hook finds the account's Person gone with an `erasePerson` in the log, and refuses the link as used (403, the page asks for a new one).

What the command takes, in every group where something of theirs is (the API names them by reading the store whole):
- the link of each held Player, ended with an `unlinked` line marked `erased`;
- their Person, photos and availability;
- the vouches they gave;
- open invitations to them (withdrawn) and their pending applications (withdrawn, or gone for a team's);
- their tags in media, while the media stays;
- what they uploaded that no row uses (a face for a player never added, a receipt no entry took, a picture nothing shows), rows and bytes, by the same route as their photo. An upload a row of a group still uses stays the group's (decision F).

A face the group showed through the link goes with it.

Three findings fixed on the way:
- **An import of a store with an erasure in it stopped the typed tables.** The link log keeps the erased person's id (it is what refuses a claim of a Player that shared it), and its key to `people` failed once the export, which carries no removed row, was read back. Migration `20261215003946_erased_person_links` drops that key: a line may name a person who is no longer kept.
  - **Why this is the model, not a shortcut.** The link log is history: each line says what was true when it was written, and history outlives the people in it, as the command log's `actor` does. A key says the Person exists now, which a line cannot promise. The other ways keep a removed person in every copy: the export would have to carry the Person's tombstone (the copy that outlives everything, saying someone with this id existed), or the import would have to make tombstones up.
  - **What still holds while a Person exists.** Every line is written by a handler, in the transaction that reads the acting Person (a claim, an invitation, a link), and a Person is removed only by `erasePerson`, which writes their last line. The keys to `groups` and `players` stay.
  - **Rollback.** Production's build runs on a store with it applied (its health reads `ahead`, as in any release), after an erasure too, and imports an export taken after one. Undoing it adds the key back `NOT VALID`, which leaves the erased lines and checks only new ones. While rolled back, that build does not refuse a claim of a Player that shares an erased id; the job then stops with "Still theirs" and deletes nothing (`docs/operations.md`, "Erasures").
- **A held Player is now in its person's own subject** (`me`). Before, the scoped runner could not see a group the API left out of a cancel, so the check that every group is named passed when it should not have. The person's extent now loads held Players, which never act as them.
- **A Player that shares the erased person's id** (a profile from before Person and Player) can no longer be claimed. A claim starts a Person with the Player's id, which would bring that id back for someone else. The group offers the Player instead. The look before the switch (2026-12-15) found that only the store's handler refused it: an organizer could still make a claim link, and using it bound the new account to the erased id before the command was refused, so the next daily run deleted that account as the erased person's. Now one rule (`idErased` in `@repo/domain`) refuses the link when it is made (by an organizer or the operator), shown and used, and hides the profile's "Link de vínculo"; a claim the store refuses unbinds the account; and the run deletes only the account the command named, failing at `sign-in` on any other.

(d) under the real settings: the export bucket kept exports 180 days, so the owner's item 15 sets it to 28. A restore keeps the replaced state as a branch Neon will not delete, so `docs/operations.md`, "Restoring", step 10 empties it. The page's sentence on copies is true under exactly item 15's settings.

## 11. Forgetting a guest, as built (C27.14 P4, 2026-12-14)

Mário opens Seu Zé's Player, then "..." and "Esquecer este jogador". The sheet says what goes, what stays, that a balance still owed stays on "Jogador N" where nobody can tell whose it was, and that it cannot be undone. On confirming:

- **The command** `forgetPlayer { groupId, playerId }` (`roster.edit`) rewrites the Player as `forgottenPlayer` in `@repo/domain`: the name "Jogador N" with `forgotten: N`. N is one past the highest forgotten number in the group, so it is never reused. The Player keeps its id, group, standing, age band, positions, foot, skill moves, attributes and playstyles. Everything else goes: last name, nickname, photo, contact, birth date, height, weight, country, club and code. Its photos' rows go too. The Players joined into it earlier were the same person, so the group's log of links names them by the label too; a forgotten Player joined into another keeps its number given (`mergedForgotten` on the line). Nothing else is written: every game, money row, review, tie and media tag stays as it was. It is refused for a Player a person holds (linked, or held for that person's erasure) and for one already forgotten.
- **The daily job** (`erasures run`) finishes it for 40 days after the command, safe to repeat:
  - the `addPlayers` and `updatePlayer` commands that named that Player, or a Player joined into it, keep their shape with only the label (`forgottenCommandInput`), so a replay adds "Jogador N" and forgets it again;
  - the tombstones of the Players joined into it keep only their ids;
  - the photos' bytes go as an erasure's do.
- **Closed until erasures open.** The command is refused `unavailable` until the API's `ERASURES=on` on a build that writes shape 14, and the menu shows it with the web's `VITE_SHOW_ERASURES`. The job that finishes it runs only then, and a forget it never finished would leave the name in the log and the face in the bucket.
- **Shape 14.** `forgotten`, like the hold, the request and the `erased` line, is a field an older build drops when it writes the row. This release learns it (`rowShape.reads` 14). Erasures stay shut until a later release raises `writes` to 14, after shape 13's write half. From then on, a rollback to a build that would strip them is refused writes (`outdated`) instead.
- **f849ab12's web on the new API** reads `forgotten` as an unknown field and shows "Jogador N" as the name.
- **What it does not do:**
  - It does not close an offer already sent for that Player. A group can still offer "Jogador N" to someone it knows was him (2.5).
  - It does not stop an organizer from typing a name again: the record is the group's, and the person is not there to ask.
- **Proven** in the money and trust suite:
  - the label and what goes (domain);
  - the numbering per group;
  - money unchanged and nothing appended (handlers);
  - organizers only, never a held Player, and once, with a resent id acknowledged.


## 12. The operator's door, as built (C27.14 P5, 2026-12-15)

The requests that come by the contact are handled with four `backend.mjs` commands. Each one runs as the person it concerns, on the operator's channel. The procedures are in `docs/operations.md`, "Erasures".

- **`erasures`**: who is waiting and when they are due, and the erasures and forgotten guests the daily run is still finishing. It shows ids and times only.
- **`erase <person> --reason`**: erases now, with no grace (2.4, and B.2 when the person cannot sign in).
  - Their sessions end first.
  - A request already waiting is used as it is; otherwise the request is sent.
  - Then `erasePerson` runs with `early` and the reason, and the steps after it run at once.
  - Run again after a cut, it only finishes the steps after the command.
  - It is refused for the only organizer of a group unless `--leave-groups` (decision C). That sends the group in `requestErasure`'s `orphaning`, a field only the server may send.
- **`organizer <group> <player> --reason`**: the command `restoreOrganizer`, server only. The member linked to that Player becomes an organizer. It covers a group left with none, and a guardian's request where the minor is the only organizer.
- **`forget <player> --as <person> --reason`**: `forgetPlayer` as an organizer who agreed. Its `reason` is refused from anyone but the operator, so free text from a client never stays in the log.

Further rules:
- **An erasure ends the organizer role with the link.** The erased Players stay members and are counted as no organizer. So a group left with none has none, and the member who takes it over is its only organizer, with the usual guard.
- **The reason is kept in the log for good.** It says what kind of request came, from where, and how it was checked. It never names a person, an email or the proof.
- **All of it is shut with erasures** (`erasuresWritable`).

**The line on the home (2.2), built 2026-12-15.** Rafa plays in Quinta. Ana, its only organizer, was erased by email. Rafa opens Quinta and, above everything else, reads that the group has no organizer:
- what that means: everything recorded is still there to see, but no one can schedule a game or touch the caixa or the roster;
- the one way out: a button that writes to the app's contact, where he asks to take it over and the operator runs `organizer`.

Every member sees the same block, so nobody meets a silent dead end. It shows only after the erasure: during the grace, Ana may still cancel, and her held Player keeps the role (`inCharge` already counts it as no organizer, so nobody can be erased leaning on her). Once a member takes the group over, the block is gone. The block is calm, never volt, since this is about trust.

## 13. Erasures outlive an old export, as built (C27.14 P6, 2026-12-15)

- **The list.** `backend.mjs export --out f` also writes `f.erasures.ndjson`: one line per erasure and forget in the export.
  - Each line holds ids and times only: the person, or the player with its group and the organizer who forgot it.
  - It is read from the command log, so no table holds it, and any export can serve as the list.
  - It names the person's account by id (`erasePerson`'s `accountId`, filled by the server), never by email. An account that signed in before the file, and claimed and was erased after it, is untied to the person in the file, so it is found by that id: the import deletes it, and so does the daily run after a restore.
- **The import.** `import old --erasures <newest list or export>` loads the file, then applies every line again (`POST /api/admin/erasures/reapply`). `erasures reapply <list>` does the same alone.
  - Each line is safe to repeat: one already in the file is only finished, and one whose person is not in the file is skipped.
  - An erasure is re-applied with its original erasure id (the same command id), no grace, and even for an only organizer (the person asked already).
  - A forget runs as the organizer who made it. It fails for the operator to see if that person does not organize the group in the old file.
  - The steps after each command are the daily run's.
- **A restore** replays the log, which already holds the erasures (section 10). Proven: the operator's commands (`restoreOrganizer`, `requestErasure` with `orphaning`, `erasePerson` with `early`, `forgetPlayer` with a reason) replay through `backend.mjs replay`, and the daily run then finishes each erasure, by account id where needed.
- **Waits for the bucket** (record only): keeping the list in the bucket beside each export, and the export's 28-day age (owner item 15).

## 14. Crossing staging, as built (merge of 75ea9b68, 2026-12-15)

Staging brought codes minted by the server, invitations that carry the Person's card (C27.16), and the opening's write half (C27.3). Where they meet erasure:

- **Bruno asks to be erased while Quinta's invitation waits for him.**
  - The request withdraws every pending invitation that asks him, and keeps their ids. So the group's list, its subject and a "since" all show it withdrawn, and his card travels with none.
  - `requestErasure` names those groups too, as it names his Players' groups.
  - If he signs in within the grace, the cancel asks again: each invitation is pending once more.
  - At day 8 they simply stay withdrawn.
- **Nobody reaches him meanwhile.**
  - A Person waiting to be erased reads to themself alone, by the list and by the named cards alike.
  - Inviting him, by code or by his Player, finds nobody (`notFound`, the same as someone gone).
- **His code.**
  - It is held aside at the request, so nobody finds him by it.
  - No new one is minted while he waits.
  - A replayed `setPersonCode` from the log is refused while he waits, and finds no one after he is erased.
- **Ana recorded Quinta's opening and was then erased.**
  - The entry names her Player, which stays the group's. The pot's cash and the entry are unchanged, as for any money row.
- **`rulesVersion` stays 8.**
  - Nothing a device already holds turns hidden without a write: the invitations change by a write that "since" carries.
  - No Person was waiting to be erased before this build, since erasures are shut.
