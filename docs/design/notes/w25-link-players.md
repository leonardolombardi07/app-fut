# Linking, unlinking and joining Players; starting from another group's

Design note, 2026-12-11. No code. It covers the two pieces C24.15 (Person and Player, P2) left open: the screens for linking, unlinking and joining two Players, and starting a Player from another group's (owner's decision 6). [`person-player.md`](../person-player.md) is the design; this note does not change it. Where the two differ, `person-player.md` and `docs/architecture.md` win, and the differences are listed for the owner at the end. Read from local `staging` at `4559eafb`.

## What exists today

| Piece | Contract and API | Money and trust suite | Web |
| --- | --- | --- | --- |
| Link | `linkPlayer` (the person, accepting an offer), and `answerGroupInvitation` with `take`, linking the Player an invitation names. `inviteToGroup` takes `linkPlayerId`. A claim link starts a Person, or links | `person-player.spec.ts`: both sides needed, no money moves, the Player they already had there is joined | The claim link (`player-view/claim-link.tsx`) and its sign-in step (`entrar/-passo/claim.tsx`): accept or "not me", with no summary and no fields to take. The invitations on Você accept without `take`. Nothing sends `linkPlayerId` |
| Unlink | `unlinkPlayer`: the person at any time; an organizer (`roster.edit`) within 30 days of `linkedAt`; never the Player that shares its Person's id, nor a group's last organizer | Pinned (30 days; the own profile) | Nothing |
| Join | `mergePlayers` (`roster.edit`): every row of the group naming one Player names the other, money included; refused when they met on one day, or when either is linked | Pinned (the merged Player's money re-pointed and nothing else; both refusals) | Nothing |
| Start from another group's | `addPlayers` takes `from: { playerId, take }` per entry (`CopiedPart`: the record without the photo, plus `attributes` and `playstyles`). `copiedFrom` refuses (as "not found") a source group where the actor lacks `roster.edit`. Copying ratings also needs `ratings.edit` in the target group | Not pinned | Nothing: the add sheet's "start from" copies from a member of the same group (C25.3), which is another feature |
| A log of links | Not built: `person-player.md` 2.3 says each link and unlink is kept in the group's audit log and the person is told | - | - |

So the contract is nearly whole. What is left is screens, `@/lib/data` wrappers, two reads and one log.

## 1. Linking, unlinking and joining, as journeys

People of `person-player.md` section 3. **Ana** organizes Quinta and Terca. **Fabio** plays in Quinta, first as a guest Ana added. **Hugo Lima** is a guest of Quinta who owes R$ 60. **Bruno** is a member of Quinta.

### 1.1 Ana offers Fabio his Player

Ana opens Fabio's profile in Quinta. He has no account, so the organizer's "..." menu on the profile offers **"Send Fabio his profile"**. The same item sits on his row in the roster, under the row's own menu. Two ways out, one sheet:

- **He has no account yet**: the sheet makes today's claim link, to send by WhatsApp. Nothing new is built here.
- **He has one** (Ana finds him by his code, or he shares a group with her): the sheet invites his Person, naming this Player (`inviteToGroup` with `linkPlayerId`).

Fabio opens the link, or sees the invitation under Você. Before he answers, the screen tells him what comes with it: "Quinta knows you as **Fabio**, **14 days** played, you owe **R$ 40**." Below that is a short list of what Quinta recorded that his Person lacks, each with a tick, all unticked (VOL as position, a birth year). He accepts with the ticks he chose (`take`), or answers "this is not me".

| Who | Sees | May do |
| --- | --- | --- |
| Ana | The item on an unlinked Player only; after sending, "Waiting for Fabio" on the profile, with a way to withdraw the invitation | Send, withdraw |
| Fabio | The offer's summary, then, once linked, Quinta's days, numbers and his balance | Accept with the fields he ticks, or refuse |
| Bruno | Nothing changes for him: Fabio's history in Quinta is the same | - |

### 1.2 Fabio was already in Quinta twice

Before Ana sent the offer, Fabio had joined Quinta through the group link and got a second Player. The invitation is the same; accepting it also joins the two (`linkTo` calls the join). The summary he reads before accepting therefore covers both: "You will also take Quinta's record of **Fabio (guest)**: 14 days, you owe R$ 40."

If the two met on one day (both answered one pelada), accepting is refused and Ana is told which day to correct. The day is named in the refusal, with a link to it.

### 1.3 Hugo was given the wrong profile

Ana sent "Hugo Lima"'s claim link to the wrong Hugo, who accepted without reading. He sees the debt in his Você and opens Quinta's entry there. **"This is not me"** (`unlinkPlayer`) sits beside the balance. It asks first ("Quinta's record of Hugo Lima, and its R$ 60, will no longer be yours") and acts on his word.

Ana sees the same mistake from her side: on Hugo Lima's profile, **"Undo the link"** shows while the 30 days last, with the days left ("12 days left to undo"). After the 30 days the item is gone; only the person can end the link then.

| Who | Sees | May do |
| --- | --- | --- |
| The wrong Hugo | The debt leaves his Você at once. Anything he ticked at the link stays on his Person, his to clear | Unlink, at any time |
| Ana | The Player under the name Quinta recorded, debt unchanged, and in the log who unlinked it and when | Unlink within 30 days; then offer it to the right Hugo (1.1) |
| Bruno | Nothing changes | - |

Neither side sees the item on the Player that shares its Person's id (an account's own profile from before P2): there, leaving the group is the way out.

### 1.4 Ana joins two guests who are one person

Ana added "Fabinho" in March and "Fabio Souza" in May, both unlinked, both the same man. On either profile, the organizer's menu has **"Join with..."**. It opens a sheet that lists the group's other unlinked Players by name, the nearest names first, and asks which one stays. The one that stays keeps its name and Quinta's view of it.

Before confirming, the sheet shows each side and the result:

| | Fabinho | Fabio Souza | After the join |
| --- | --- | --- | --- |
| Days played | 6 | 8 | 14 |
| Balance | owes R$ 15 | owes R$ 25 | owes R$ 40 |
| Ratings | his | none | Fabio Souza's, else Fabinho's |

Confirming is final, since nothing can split them again, so it asks first in the footer: "Join them? This cannot be undone." It is not optimistic: the sheet waits for the answer. If the two met on one day, the sheet names that day, links to it, and offers no confirm button.

When either Player is linked, the menu does not offer the join. It offers 1.1 instead ("Send ... the other profile"): the person joins them by accepting, which is the rule P2 built.

| Who | Sees | May do |
| --- | --- | --- |
| Ana and the other organizers (`roster.edit`) | The menu item, the sheet, the result | Join |
| Bruno | One Fabio in every list and statistic, as if he had always been one | - |
| The Caixa's readers | One balance where there were two; the group's totals unchanged | - |

### 1.5 Where they live

- **One Player** (send the profile, undo a link, join with...): the organizer's "..." menu on the player's profile, both the page and the side panel, and the same items in the roster row's menu. They are the rare actions, so they stay under "..." on phones and in the menu on wide screens. Shown to `roster.edit` only. A role removes the actions, nothing else, so every member still sees the same profile.
- **The person's side** (accept with ticks, "this is not me"): the claim step in `entrar`, the invitations on Você, and each group's entry on Você, beside the balance.
- **Modals** follow the house rule: a sidebar from the right from tablet width up, a bottom sheet on phones, the footer always visible. The join's confirm is a short question answered in the footer.

### 1.6 Money and trust

- **Linking and unlinking move no money.** A balance is the Player's. It shows in the person's Você only while linked, and before accepting, in the offer's summary. The suite already pins this.
- **Joining moves ledger rows.** Every charge, payment, expense share and pool row naming the merged Player is rewritten to name the one kept. This is the one write that edits who money rows name, done under the store's `merge` rewrite. The money itself is not edited: amounts, dates and kinds stay, and the group's totals and every other person's balance are unchanged. The kept Player's balance is the sum of the two. The suite pins "re-points the merged one's money and nothing else".
- **What the screens must hold to:**
  - The join is never optimistic, and its sheet shows both balances and their sum before confirming. That is money read before an act that cannot be undone, so it stays visible rather than behind a "?".
  - No volt, tilt or playful type on these sheets: they are money and trust.
  - Any wrapper added to `@/lib/data` is a plain `send`.
- **What the suite gains:** a test per new read (the offer's summary is cut to the invitee, section 3 question 1), and one for `addPlayers` `from`, which copies no money, reviews, ties or history.

## 2. Starting a Player from another group's

### 2.1 The journey

Ana organizes Quinta and Terca. Fabio, a guest in Quinta with no account, starts coming to Terca. In Terca's "Add" sheet, beside the fields, Ana taps **"Start from someone in my other groups"**. A search lists the Players of every other group where she has `roster.edit`, each with their group ("Fabio · Quinta"). She picks Quinta's Fabio. The sheet then shows what can come with him, all ticked except the ratings: names, positions, foot, birth year, country, height and weight, club. Ticking "ratings" or "playstyles" shows a warning before it applies: "Terca's organizers will see Quinta's ratings of Fabio." She adds him; the two Fabios share nothing from then on.

| Who | Sees | May do |
| --- | --- | --- |
| Ana | The option only where she organizes another group; there, only those groups' Players | Copy what she ticks |
| Terca's other organizers | Terca's Fabio as Ana made him; nothing of Quinta | Edit Terca's Fabio |
| Quinta | Nothing of Terca | - |
| Fabio | Nothing: no account. If he gets one and links in each group, his career sums both | - |

Never copied: days, goals, money, reviews, ties. The contract cannot copy them.

### 2.2 What it needs in the contract

- **The command is built**: `addPlayers` `from`. No change, except the photo (question 3).
- **A read to pick from.** The web holds only the open group's Players. The picker needs, for the actor, the Players of each other group where they hold `roster.edit`: name, face, group, and nothing of the group's view until a copy is chosen. Recommended: a small named query, `startFromCandidates { groupId, text }`, answered by subject like `findPeople`. It gives a name, a face and the group, cut to the groups the actor organizes, and searches by text so no group's whole roster travels. The attributes travel only through the command, which the server copies itself.
- **The suite**: a test that `addPlayers` `from` refuses, as "not found", a source group the actor does not organize; that it copies only what is ticked; and that no ledger, review, tie or history row names the new Player afterwards.

### 2.3 The permission-map entry

Today `addPlayers` is `{ kind: 'group', action: 'roster.edit', also: 'ratings.edit' }`. That bounds the actions in the target group. The source group's check (`roster.edit` there) is made with `can(...)`, not `allow`, so `actionsChecked` does not see it, and the map does not say it.

Recommended: give the entry what the command reaches, **`{ kind: 'group', action: 'roster.edit', also: 'ratings.edit', source: 'roster.edit' }`**. That is a new optional `source` on the group kind: "the same action in the group of the Player named by `from`". `actionsChecked` includes it, `copiedFrom` checks it with `allow` on the source group (still refused as "not found"), and `command-permissions.spec.ts` pins it. The `startFromCandidates` query states the same rule in its read rules (`subjects.ts`). The alternative, a new rule kind (`{ kind: 'rule', rule: 'copyFrom' }`), would hide the target group's `roster.edit` and `ratings.edit` from the map, which is worse.

### 2.4 What else is left

- **`@/lib/data` wrappers**: `unlinkPlayer`, `mergePlayers`, `inviteToGroup` with `linkPlayerId`, `answerGroupInvitation` with `take`, `addPlayers` with `from`. Each is a plain `send`, none optimistic.
- **The offer's summary** for the invitee (question 1).
- **The log of links** (`person-player.md` 2.3: who linked or unlinked which Player and when, and the person told). The contract has no row for it yet. Recommended: an append-only `playerLinks` row in the group's scope, written by `linkPlayer`, `answerGroupInvitation`, the claim and `unlinkPlayer`, shown on the Player's profile to organizers. The person is told of an organizer's unlink from the same row: rule 2 lets them read a row naming them, and Você shows it once ("Quinta undid the link to Hugo Lima"). There is no general notice channel today (the only notices are a championship's log), so nothing else is needed.
- **The doors** that keep duplicates rare (`person-player.md` 3.9: "may be Fabio" when someone similar is added or joins). They are not part of these screens and stay a follow-up.

## 3. Questions for the owner, and the answers

The owner answered all four on 2026-12-12, each as recommended. They are built on `claude/w25-link-players-screens` (section 5).

1. **What the person sees before accepting a link.** Rule 2 opens a Player's rows to the person only while linked, yet the design (2.3) shows the days and balance before they accept. Recommended: the invitation and the claim link carry a summary served by the API: the group, the name the group uses, the count of days, and the balance. Nothing else of the rows. The invitee may not be a member yet, so the summary is the one read rule 2 makes before the link, cut to those four facts.
2. **Joining when one Player is linked.** The design (3.9) lets an organizer join with the person confirming. P2 built it the other way: the organizer cannot join a linked Player and instead offers the other one, and the person's acceptance joins them. Recommended: keep P2's way. It is the same confirmation with no new kind of request, and the person sees the summary first (1.2).
3. **The photo when starting from another group's.** The design lists the photo among what may be copied; the contract leaves it out (`CopiedPart` excludes it, since a photo is a file owned by one Player). Recommended: copy it as a new photo of the new Player, an independent copy of the file, so that removing one group's picture never removes the other's. It is a small upload-side change. If the owner prefers, the photo stays out and the new Player shows initials until an organizer adds one.
4. **Who is told of a join.** A join is final and moves money. Recommended: it asks first, is written to the group's log, and tells no one else. The members see one Player as if it had always been one, and the Caixa's totals do not change. A linked Player is never joined by an organizer alone (question 2), so no person is surprised.

**Answers (2026-12-12):**

1. **A summary served by the API, and nothing more.** Before accepting, the person reads the group, the name the group uses, the count of days and the balance. They read nothing else of the Player until linked.
2. **P2's way stays.** An organizer cannot join a linked Player. They offer the other one, and the person's acceptance joins them.
3. **The photo is copied** as an independent file of the new Player.
4. **A join asks first, is written to the group's log, and tells no one else.**

## 4. Differences from `person-player.md`, for the record

- Joining a linked Player goes through the person's acceptance (P2, section 10b), not an organizer's join confirmed by them (3.9). This is the owner's answer 2.
- The photo is copied as a new file, never shared between the two Players (3.10 lists it with no word on how). This is the owner's answer 3.
- **What the person may take on accepting is shown by name only.** The tick list names what their own profile lacks; it never shows the group's values, which the person may not read before linking (answer 1). Ticking a part the group never recorded changes nothing. A list with the group's values is a follow-up that needs a fifth fact in the summary, a new rule of who may read what, for the owner.

## 5. What was built (2026-12-12)

- **The log of links.** A new append-only resource, one line per link (by invitation or claim), undoing (by the person, or by an organizer, who is named) and join (the record joined in, by name, and who joined it). The organizers read their group's lines; the person a line names reads it in their own subject, so an organizer's undoing reaches them after they lost the link. A refusal writes no line. It is a new table with its own migration, which only adds and was proven on a throwaway PGlite.
- **The offer's summary**, as a named query for the invitee alone, and in the claim page's preview. The days are counted as the person's career counts them, so the number is the same before and after accepting.
- **The join's preview**, as a named query for the organizers: each side's days, each balance to who reads the whole caixa, and the first day both were there, which refuses the join.
- **The photo copy**: a separate upload step before `addPlayers`, refused as "not found" for a group the organizer does not run, and never for a minor's face.
- **Screens.** On a member's profile, the organizers' "..." menu holds "send the profile", "undo the link" (with the days left), "join with..." and the log; a person's own record in a group holds "this is not me". Você shows the summary on an invitation that offers a record, and for 30 days an organizer's undoing of their link. The add sheet starts from a Player of another group the organizer runs.
- **The money and trust suite** pins each line written and each refusal, who reads the lines, the summary cut to the invitee, the preview cut to organizers, and the photo copy.

"This is not me" sits on the person's own record in the group, not on Você's group rows: those rows show no balance, and the record is where the balance and the history are.
