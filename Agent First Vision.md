# Agent-first vision (addendum to the product spec)

## How to use this document

This is a direction document for the amateur soccer product (recurring matches and championships). Read it alongside the product spec.

- The product spec is the source of truth for product decisions already made (entities, payments, policies); `docs/architecture.md` is the source of truth for technical ones (stack, data, API).
- This document says how the product should be shaped given where software is heading. Use it to choose between options the spec leaves open, and to prioritize.
- Where this document conflicts with the spec, do not resolve it silently. List the conflict and ask. Known conflicts are in "Proposed changes to the spec" below.

## Premise

AI models are improving fast. Three consequences drive everything here:

1. Writing code is cheap. Features get cloned in weeks and are not a moat.
2. Agents become primary users of software. Screens matter less than APIs, permissions, and audit trails.
3. Reliability on long, messy, high-stakes work is still the gap. Anything involving money or trust needs deterministic rules and a human approval path.

## Core thesis

Build the organizer's agent, not an organizer's app.

The job, from first principles: get the right people on a pitch at a set time, paid up, in fair teams, and make it feel like it mattered. People state what they want, approve exceptions, and show up. The software does the rest.

## Principles

1. **The product is the work, not the screens.** The agent chases confirmations, fills from the waitlist, balances teams, sends payment reminders, and builds championship tables. The organizer handles only exceptions.
2. **Deterministic core.** Roster, ledger, entry policies, and brackets live in the database behind a clean API. The agent proposes, the rules decide, and every action is logged.
3. **Agents are first-class API clients.** A player's own assistant should be able to confirm attendance, check a schedule, or find a game through the same API, with proper identity and permissions.
4. **Meet people where they are.** Messaging channels are inputs and outputs. The database is the source of truth, never the chat.
5. **Three thin human surfaces.** Stating intent, approving, and the game-day and celebration moment. Everything else is automation against the core.
6. **Capture data from session one.** Attendance, reliability, results, ratings, and the cross-group trust graph are the moat, along with venue relationships.
7. **Distribution over features.** Real groups using it weekly matter more than any technical choice.

## How it is used

### The organizer's week

| Moment | What happens | Human input |
|---|---|---|
| Setup | Organizer exports the chat group or says "Thursdays 8pm, 14 players, R$25". Agent creates the group, members, and history. | One message or one import |
| Monday | Agent posts the list. Players reply in the chat or tap a link. Agent nudges the silent ones. | Players confirm |
| Thursday 6pm | Someone drops. Agent promotes the waitlist, then asks vetted players from nearby groups. | None, unless a policy exception is needed |
| Before the game | Agent sends "14 confirmed, 2 unpaid, teams balanced. OK?" | Organizer approves |
| At the pitch | One screen: teams, who has paid, score. Someone says "5-3, Leo scored two" and stats update. | Voice or tap |
| After | Recap, rankings, and payment reminders go out. | None |

### A championship

- Organizer says "8 teams, 4 Saturdays, 2 pitches".
- Agent proposes the format and schedule, renegotiates clashes with captains, and keeps the standings.
- Only disputes reach a human.

### Further out

- **Players:** a personal assistant is asked "find me a game tonight near Botafogo, my level" and negotiates with group agents.
- **Venues:** a venue's agent sells empty slots to groups that want them.
- **The product:** the trusted registry all of them transact against, holding identity, reliability, ratings, and rules.

## Guardrails

- The agent never moves money. Payments go directly to the organizer through the payment provider; the ledger is a record.
- The agent never admits a stranger outside the group's entry policy. Exceptions go to an admin.
- Every agent action is attributable and reversible where possible, with an audit log.
- Design for today's model reliability: approval by default, with automation widened per group as trust is earned.

## Proposed changes to the spec

These are proposals, not decisions. Confirm with the founder before acting on them.

1. **Revisit the WhatsApp assumption.** The spec treats WhatsApp as a limited channel. With an agent, the group chat is the cheapest zero-install surface. Proposal: treat it as a primary channel while keeping all state in the database.
2. **Delay the native app.** Start with web plus the agent. Add the native app when real usage demands it.
3. **Raise the priority of the agent-facing API.** Identity, scoped permissions, and audit logging move earlier in the build order.

## Open questions

- What do Meta's current WhatsApp Business API rules allow for an agent acting inside group chats? This needs verification before committing to the channel.
- Which agent actions are safe to run without approval in the first slice?
- How does an external assistant authenticate on behalf of a player?
- How fast model reliability improves is uncertain. The plan should work with human approval today and need less of it over time.

## First test

Run the weekly loop with the founder's own group before building anything else. If the organizer's weekly effort does not drop noticeably, stop and rethink.

> **Superseded** (architecture.md section 2): the whole product UI was prototyped on web against a mocked backend before this test. The agent itself is not built; when it is, it proposes the same typed commands as the UI (architecture.md section 10).