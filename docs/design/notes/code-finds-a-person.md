# A code finds a person who has no player profile yet (C27.16)

Journeys and design only, written 2026-12-14 on `claude/w26-candidate-next` (fc3bf455). Nothing
here is built. The owner decides the four choices in section 6. Everything under "Today" was
read in the code on the candidate, not run. Section 7 says what each piece proves on
`pnpm local`.

## 1. The problem in one journey

Bruno signs up alone. He has no group yet. On Perfil he taps "Criar código", gets `K7QM-4XHP`
and sends it on WhatsApp to Ana, who organizes Quinta. Ana opens "Adicionar jogador", types the
code under "Já está no app?" and reads "Ninguém encontrado com esse nome ou código". Bruno is
in the app, has a code and wants to join. The search simply never looks where his code is kept.

### Where today's behaviour comes from

- **Where the code lives.** It is the Person's (`Person.code`, `packages/domain/src/person.ts`),
  set only by its owner through `setPersonCode` (`packages/mocks/src/backend.ts`,
  `personWithCode`). The handler refuses a code someone else holds. The column is unique where
  set: index `people_code` in `apps/api/src/typed-schema.ts`.
- **What the code looks like.** Eight characters from 32: no 0, O, 1 or I (`playerCodeAlphabet`,
  `packages/domain/src/player.ts`). That makes 32^8 ≈ 1.1 × 10^12 codes. The web mints them at
  random (`setPlayerCode` in `apps/web/src/lib/data/commands.ts`). The contract says the real
  API should mint them itself, and it does not yet.
- **Who may look one up.** `findPeople` (`packages/domain/src/queries.ts`, answered in
  `packages/mocks/src/queries.ts`) is open to an organizer of the group: anyone holding
  `roster.edit` there. While sign-up is open, anyone can found a group, so that is no barrier
  to someone guessing codes.
- **How the lookup runs.** `findPeople` in `packages/domain/src/people.ts` walks the **Player**
  rows, through `shownView`, and compares `player.code`. It never reads `people`. On the API
  it is an untagged named query run over the store held in memory (`runQueryAt`,
  `apps/api/src/agent.ts`).
- **The root cause.** `shownPlayer` (`packages/domain/src/shown-player.ts`) puts the Person's
  code only on the one Player whose id *is* the Person's id. Only the old global player row
  that the P2/P3 row upgrade kept has such an id. It also removes the code from every other
  Player. So a code finds **only people who had an account before the Person/Player split**.
  It never finds:
  - Bruno, who has a Person and no Player;
  - anyone whose Players were all made after the split. Those take their membership's id
    (`playerIdFor`, `packages/mocks/src/person-player.ts`). This covers Nina from C27.13, who
    founded a group through "Criar campeonato".

  The row names the first case only. The second is the same bug, and the fix covers both.
- **No duplicate cards.** By the same rule, at most one Player per Person carries the code, so
  a code hit never returns two cards for one person.
- **The command side already copes.** `inviteToGroup` takes a `playerId` and the `code`.
  `reachedPerson` (`backend.ts`) reads a Person id with no Player as that Person's own Player
  (`personAsPlayer`). It checks the code with `reachOf` and gets `invitation` from
  `joinWayOf`. It stores the invitation under the Person's id. So an invitation to Bruno sent
  with his Person id and his code is accepted today. Only the search that would hand Ana that
  id is missing. The money-and-trust case "a player named on a public page" proves the same
  path for someone who has a Player.

## 2. The people

- **Ana** organizes Quinta.
- **Bruno** signed up alone. He has a Person and no Player anywhere.
- **Téo** is 15 and signed up giving his birth date, so his row says `ageBand: teen`.
- **Caio** sends his code by voice, and Ana types `K7QM-4XHO`, with an O for the 0 he said.
- **Duda** plays in Sábado. In one variant her account dates from before the split (her
  Sábado Player shares her Person's id); in the other she joined Sábado last week.
- **Edu** has an account and already has a pending invitation from Quinta.

## 3. Journeys, today and as they should be

### Bruno, signed up alone

- **Today:**
  - Perfil shows his code card. `usePlayer` falls back to his Person, so he can create a code
    and copy it.
  - Ana types it and gets "Ninguém encontrado".
  - Nothing tells either of them why. Ana's only way forward is "Cadastrar … como novo
    jogador", which makes a guest record of Bruno in Quinta. It is hidden once the text holds
    a digit, so she has to retype his name. Bruno would later have to claim that record by a
    claim link.
- **Should be:**
  - Ana types the code and sees one card: his name, his photo if he set one, "Tem conta",
    "Encontrado pelo código". The button says "Enviar convite".
  - Ana sees Bruno under "Aguardando resposta" with "Cancelar convite".
  - Bruno opens Você and finds "Convites" with Quinta's face, who invited him and the role.
  - He accepts and becomes a member Player of Quinta (`answerGroupInvitation`, then
    `playerForPerson`). From then on Quinta reads his full profile and the contact he shows
    to his groups.
- **To confirm on `pnpm local` in piece 2** (read, not run):
  - `Waiting` (`apps/web/src/routes/app/-shared/add-person/existing.tsx`) names an invitee from
    the group's Players only (`usePlayers([coreSubject])`). Bruno has no Player there, so his
    row renders nothing: Ana cannot see the invitation or withdraw it.
  - `Invitations` (`apps/web/src/routes/app/voce/-index/invitations.tsx`) shows an invitation
    only when its group is among `useGroups()`. Bruno's `me` subject must carry Quinta's face,
    as architecture.md's Edu example says it does.

### Duda, already in another group

- **Before the split:** found today, one card, "Encontrado pelo código", no groups in common.
  The invitation goes to her Person.
- **Joined last week:** not found today; this is Bruno's bug.
- **Should be:** both variants behave like the first, one card per Person. Nothing of Sábado
  is shown to Ana: groups in common stay empty when the reach is the code.

### Edu, already invited

- **Today**, for someone found at all:
  - The card shows "Convite enviado" and cannot be pressed. `usePeopleSearch` compares the
    card's id with Quinta's invitations, and the found Player's id is the Person's id under
    which the invitation is kept.
  - If two organizers race, the API refuses the second with `conflict` ("Already invited").
- **Should be:** the same, with the card always carrying the Person's id, so the comparison
  holds for people found after the split too.
- After a refusal the card shows "Recusou o convite" for 30 days (`reinviteAfterDays`), as
  today.

### Caio, code typed wrong

- **Today:**
  - `K7QM-4XHO` cannot be a code, because O is outside the alphabet. `codeIn` returns nothing,
    the text is searched as a name, and Ana reads "Ninguém encontrado com esse nome ou
    código".
  - A well-formed wrong code reads the same.
  - Either way she cannot tell a slip from a code Caio replaced.
- **Should be:**
  - A text that is clearly meant as a code (digits, about eight characters) but cannot be one
    is answered on the device, with no request: "Códigos não têm 0, O, 1 nem I; confira com
    quem mandou". The device can say this without asking the server, so it reveals nothing.
  - A well-formed code that finds nobody reads "Nenhuma pessoa com esse código. Se a pessoa
    gerou outro, o antigo deixou de valer".
  - That answer is the same whether the code never existed, was replaced, or belongs to
    someone who may not be found (section 4). The API already answers alike
    (`reachedPerson`: "nothing is learnt by asking").

### Téo, 15

- **Today:** age is ignored (C24.2, the owner, 2026-12-10). `isMinorOn` answers false for
  everyone. Téo makes a code, Ana finds him by it and invites him like anyone else. The
  money-and-trust suite asserts exactly this ("age is ignored", and "a player named on a
  public page").
- **Should be:** unchanged by this row. Every rule written for a minor still asks
  `isMinorOn`:
  - `setPersonCode` refuses;
  - `reachOf` never finds;
  - contact is never stored.

  So when an age rule comes back, the new path must keep asking it: through `reachOf` on the
  Person, never a check of its own. Whether a minor should then be reachable by code at all
  (a guardian's way in) is a rule about minors. It is for the owner and the legal
  consultation, not this row.

## 4. Trust

### What Ana learns from a code

What Ana sees is exactly `PersonCard`, the same as today for a code hit:
- first name, last name, display name;
- the shown photo;
- that there is an account;
- that the reach was the code;
- no groups in common.

She never sees contact, birth date, country, body, club, position, ratings, his other groups or
the code itself. This is read rule 4: the minimal card is for any signed-in person. So a hit
adds no category of data that a signed-in stranger could not already read where something
names him. What a hit does add is the power to send him an invitation. Nothing of his opens to
Quinta until he accepts. Joining is what opens his contact (audience `groups`), his birth date
and his reviews to the group.

Section 6, choice 1, offers a stricter shape: an invitation sent to a code without seeing who
holds it.

### What stops guessing codes

- **Today, the only limit is the shared `queries` budget:** 600 a minute per account
  (`apps/api/src/limit.ts`, `docs/backend.md` "Rate limits"). That is about 864,000 lookups a
  day.
- **A second way to probe:** `inviteToGroup` with a guessed code answers `notFound` or writes
  an invitation, at the `commands` budget of 180 a minute. A hit there also sends someone an
  unwanted invitation.
- **The arithmetic,** with K live codes among 1.1 × 10^12:

  | Live codes (K) | Expected hits a day for one account at the full `queries` budget |
  | --- | --- |
  | 10,000 | about 0.008 |
  | 1,000,000 | about 0.8 |

  Each extra account multiplies this, and creating an account is cheap while sign-up is open.
- **Needed:** a budget of its own for **code lookups**, counted per account and per group,
  shared by `findPeople` with a code and `inviteToGroup` with a code. 10 misses an hour per account and 20 per group (owner decision 69); a lookup that finds the person costs nothing.
  - At 10 an hour (240 a day), the 1,000,000-code case falls to about 0.0002 hits a day per
    account, and an organizer typing a dozen codes on a busy evening never meets the limit.
  - It is a new kind in `limit.ts` (`codes`), kept in `store_limits` under its key, so no
    migration.
  - Over budget, the answer is `limited` (429) with `Retry-After`, and the screen says to try
    again later.
- **Minting moves to the server,** as the contract already asks. A device-chosen code is a
  code someone can choose. The input keeps its shape: the server ignores the code it is sent
  and mints its own (see section 5).

### Entry policy

- An invitation does not consult the entry policy, today or in this design. Only answering
  "in" to a day does (`answerSession`, `evaluateEntry` with `ruleForStanding`).
- Accepting makes Bruno a **member**, and members answer only to the debt rule
  (architecture.md section 6). Inviting is an organizer's own choice, as a link is.
- Section 6, choice 3, asks the owner to confirm this.

### Contact

- Before acceptance, none. A `PersonCard` never carries it.
- After acceptance, each channel goes to its audience as `contactRelation` says.
- Bruno with no group shows his `groups` channels to nobody until he joins Quinta.

### Minors

See Téo above.

### What the money-and-trust suite must cover

Cases are under `packages/mocks/money-trust/`, the people and trust part. Write them first as
`it.fails` where they describe the bug.

1. A code finds a Person who has no Player: one card, reach `code`, no groups in common, and no
   contact, birth date or code in it.
2. A code finds someone whose Players were all made after the split.
3. One card per Person.
4. The same empty answer for each of these:
   - an unknown code;
   - a replaced (old) code;
   - the code of someone the rule does not let be found. Today only `reachOf`'s domain case
     can say this, since nobody is a minor.
5. Only an organizer of the group may search. A member is refused `forbidden`.
6. `inviteToGroup` to a Person with no Player, with the code:
   - it writes one pending invitation under the Person's id;
   - a second is refused `conflict`;
   - without the code, or with the old one, it is refused `notFound`, and the refusal writes
     nothing.
7. Bruno accepting becomes a member Player of the group. Declining blocks a new invitation for
   30 days.
8. Who reads the invitation, by subject (`subjects.spec.ts`):
   - the group's roster managers read it and the invitee's minimal card only;
   - a plain member of the group reads neither;
   - Bruno reads it and the group's face, not its fees or rules.
9. With server minting (choice 2): `setPersonCode` returns a code the caller did not choose.
   Two people never get the same one.

The rate limit is HTTP and has no place in this suite. Piece 3 proves it on `pnpm local`.

## 5. Contract and migration

- **`findPeople`:**
  - **Input:** unchanged.
  - **Behaviour:** a code is looked up on `people.code`. The API holds an index for this
    already (`people_code`), and a probe as well (`codeHolders` in `apps/api/src/sql-probes.ts`).
    A name keeps searching the Persons behind the Players of the groups the asker shares.
  - **Output:** one card per Person, adding one optional field, `personId`. The card's
    `playerId` carries the Person's id for a code hit. That is what `GroupInvitation.playerId`
    already holds and what `inviteToGroup` already accepts, so an older web build that sends it
    back keeps working.

  Adding a field and returning more people is all "the API only adds between releases" allows,
  and all this needs.
- **`inviteToGroup`, `answerGroupInvitation`, `withdrawGroupInvitation`:** no change.
- **`setPersonCode`:** no change to its shape. If choice 2 is yes, the server mints the code
  and ignores the one it is sent. The device then shows the code that its own subject sends
  back after the write, not the one it chose. That an older build does so is to be confirmed
  in piece 4.
- **No new query and no new command.** A code-only lookup (`personByCode`) was considered and
  is not needed: `findPeople` already tells a code from a name (`codeIn`).
- **Migration: none.**
  - `people.code` exists with its partial unique index.
  - `store_limits` keys by text.
  - Invitations to a Person id already exist (P2).
  - No row upgrade.
- **The web:**
  - **Bruno's side** (piece 4): Você with no group offers the code beside "Criar grupo" and
    "Procurar onde jogar".
  - **Ana's side:**
    - the card and the "Convite enviado" check use `personId`;
    - `Waiting` names the invitee from the Person's minimal card that the core carries
      (people named by the invitation's `personId`), not only from the group's Players;
    - the search says when a text cannot be a code.

## 6. The owner's choices

1. **What Ana sees when a code finds someone.**
   - **(a) Recommended:** the card, as today for a code hit. Ana sees the face and name and
     knows it is the right Bruno before asking. A mistyped code that happens to hit a
     stranger shows a stranger's face, and she stops.
   - **(b):** nothing; the invitation goes to whoever holds the code, and Ana learns who it was
     only when they accept. Bruno is shown nothing, and a guess yields only "an invitation was
     sent". Ana cannot tell a typo from the right person, so a stranger may receive her
     invitation, and her "Aguardando resposta" shows a code instead of a person.

   (a) keeps read rule 4 as it is, and section 4's limit makes guessing pointless.
2. **Who makes the code.**
   - **(a) Recommended:** the server mints it, as the contract and architecture.md already
     say. Nobody can choose a code, and the mock keeps taking the device's.
   - **(b):** the device keeps choosing it. That is simpler, but anyone can pick an easy code
     and squat on it.

   Neither changes what Bruno sees: a code appears when he taps "Criar código".
3. **Whether an invitation stays outside the entry policy.**
   - **(a) Recommended:** yes, as today. Ana's invitation is her choice, and Bruno, once a
     member, answers to the debt rule like every member.
   - **(b):** an invitation is refused when the policy would refuse the person as an
     outsider. Bruno, new and with no games, would be refused by any policy that asks for
     games. That defeats the row.
4. **When Bruno is told.**
   - **(a) Recommended:** in the app only: the invitation waits on Você, and Ana tells him
     herself, since he sent her the code.
   - **(b):** also by email, one per invitation, through the email the API already sends.
     Bruno would learn of it without opening the app, but this adds a message type, its texts
     and an unsubscribe. It can come in its own row later.

## 7. Build plan

Each piece is one branch, finished with `pnpm check:branch`, and seen on `pnpm local` as the
people named.

1. **The search finds Persons** (`domain`, `mocks`, suite cases 1 to 5):
   - `findPeople` looks codes up on `people` and returns one card per Person, with `personId`
     added;
   - the cases start as `it.fails` and become `it`.

   **Seen:** open sign-up; Bruno signs up, creates a code on Perfil; Ana searches it and sees
   his card. Duda (joined after the split) is found the same way. An unknown code and a
   replaced one both read "Nenhuma pessoa com esse código".
2. **The invitation round trip** (`web`, suite cases 6 to 8):
   - the card and its "Convite enviado" use `personId`;
   - `Waiting` names an invitee who has no Player in the group;
   - Bruno's Você shows the invitation.

   **Seen:** Ana invites Bruno, sees him waiting, withdraws, invites again. Bruno accepts, and
   he is on Quinta's roster. A second organizer's invitation is refused and the card already
   said so. At 360, 768, 1280 and 1920.
3. **Guessing is bounded** (`api`):
   - the `codes` budget, counted on `findPeople` with a code and `inviteToGroup` with a code
     when they find nobody: a guess is almost always a miss, and an organizer's codes are
     almost always hits;
   - `RATE_LIMIT_CODES` to tune it;
   - `docs/backend.md` "Rate limits" updated.

   **Seen:** with `RATE_LIMIT_CODES=3,3`, the fourth code lookup is answered `limited`, the
   screen says to wait, and name searches still answer.
4. **Bruno's way to hand the code over, and Caio's slip** (`web`; server minting too if choice
   2 is (a), with suite case 9):
   - Você with no group shows "Seu código" with copy and share;
   - the search tells a text that cannot be a code, on the device.

   **Seen:**
   - Bruno, new, sees his code on Você without visiting Perfil and shares it;
   - Ana types `K7QM-4XHO` and is told codes have no O;
   - the API mints the code, and a code sent by the device is not the one kept.
