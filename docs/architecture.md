# Architecture record

Decisions from the technical design interview of 2026-11-21. This file is the technical source of truth; the product spec (`Joga Bonito — Product Spec (v0.1).md`) stays the product document. Where the two disagree, this file wins for technical matters.

Each entry states the decision first, then the reasoning, then what was rejected. Items marked **Unverified** were not confirmed against a primary source and must be checked before they are relied on.

## 1. Guiding principles

- Build the architecture the product needs at scale, from the first commit. Sequencing is negotiable; quality is not.
- One TypeScript domain owns every rule. UIs, AI and sync all produce the same typed commands.
- Plain Postgres is the contract. Every vendor sits behind an adapter and stays swappable.
- The API is the only door to data (one named exception: section 9).
- The product name lives in one config value. Repo, packages and identifiers are neutral (`@repo/*`).

## 2. Build order

1. **Whole-product UI first, on web, against a mocked backend.** All six slices of the spec are built as UI before any backend exists.
2. **Backend second**, built against the contract, domain logic and contract tests produced in step 1.
3. **Native (Expo) third**, as a full screen-by-screen port of the web app.

Order inside step 1:

1. Foundation: monorepo, design tokens and the four themes, component catalog, the full quality gate (section 12).
2. Navigable skeleton: every route of all six slices as a rough screen with seeded mock data and an "act as" role switcher.
3. Depth, slice by slice: real domain logic, contract, mock handlers, contract tests, all component states, polish.

The throwaway Expo spike from the spec's pre-code checklist (session-day board on a low-end Android phone, offline logging, push-to-talk) still happens, in a scratch repo, before the native build is committed.

Rejected: slice-by-slice UI and backend together; building both UIs in parallel; building the session-day board natively first.

Note: this order differs from the spec's "Team, build plan and metrics" section (slices shipped to real groups, kill rule after slice 1) and from "six checks before any production code". Those spec sections have not been edited.

## 3. Repository

One monorepo: pnpm workspaces and Turborepo, package scope `@repo/*`.

```
apps/web             TanStack Start
apps/api             Hono (added when the backend starts)
apps/worker          outbox and background jobs (same)
apps/mobile          Expo (after web and backend)
packages/domain      Zod schemas, commands, events, policies, pure logic
packages/api-client  generated from the OpenAPI contract
packages/mocks       MSW handlers, seed scenarios, provider simulators
packages/i18n        ICU messages, typed keys
packages/design-tokens
packages/config      shared TypeScript, lint and test settings
```

- Strict TypeScript, ESLint (custom rules needed), Vitest, Playwright.
- `@repo/domain` is pure: no framework, database or network imports, enforced by lint.
- Module boundaries are enforced by lint. Sport-free modules (identity, groups, trust, payments, notifications, venues) import nothing soccer-specific, so they can be extracted if another sport is ever validated.
- Gameplay is soccer-native: hardcoded soccer types (Goal, Card, GK), with formats as data (futsal, society, campo, team size, with or without goalkeeper).
- UIs share logic, not components: web and native views are duplicated on purpose.

## 4. Backend shape

- **Standalone API service from day one**, separate from the web app.
- **Modular monolith**: one codebase, hard module boundaries, modules talk through public interfaces and domain events. Deployed as an API process plus a separate worker process.
- **Framework: Hono.** The domain stays framework-free.
- **Contract: OpenAPI-first.** Zod schemas in `@repo/domain` generate the OpenAPI document and the typed `@repo/api-client`.
- **Transactional outbox** for domain events, feeding notifications, ratings, projections and real-time signals.

Reasoning: entry policies, ledger and roster changes need single-transaction consistency; the API is stateless and scales horizontally; boundaries plus the outbox let a module be extracted into a service later.

Rejected: API mounted inside the web app; TanStack Start server functions as the API; microservices; serverless function per route; NestJS; tRPC or Hono RPC as the contract; GraphQL.

## 5. Writes, events and history

- **One typed command bus for every write.** Each mutation is a Zod-validated command with an actor, a permission check and an idempotency key. UI, AI and offline sync send the same commands.
- **Selective event sourcing.**
  - **Match**: append-only event log with source and status. Each event has a timestamp and a per-match sequence number; the sequence breaks ties between events logged in the same instant. Edits are stored as new events that refer to earlier ones; the user-facing experience is ordinary editing. The event types today are `goal`, `card`, `void` (undo), `claim`, `confirm`, `reject` (who scored a score-only goal) and `decider` (who goes through after a knockout draw). Scores, stats and standings are projections.
  - **Ledger**: append-only double-entry rows, corrected by reversal entries.
  - **Everything else** (groups, memberships, sessions, policies): normal relational rows updated in place, with an audit log for sensitive changes such as policy overrides.

Why append-only for matches and money: offline merges without lost data, claims and disputes as a natural sequence, accountability for changes that feed public ratings, undo as one more event, stats recomputable when formulas change, new stat types without schema changes.

Rejected: full event sourcing for all aggregates; plain CRUD with an audit table.

## 6. Identity and authentication

- **`Player` is separate from `Account`.** A Player is the person in the game and can exist with zero accounts. An Account is a verified login. Claiming links them. Admin-added guests and link-in guests are the same thing.
- **Tiered first click on an invite link.** Default is name only: a guest Player bound to the browser by a session. Phone OTP is requested only when something needs it: the context's entry policy, claiming on another device, money, admin rights.
- **Entry policy and invite are separate, composable records.** Policy is set per context (group, session, championship); each invite link carries its own requirements, so an admin can issue a no-verification invite for one match.
- **Merging two profiles of the same person** is required (admin merge, or automatic on OTP claim) but is **not built**. It must not rewrite match or ledger rows: a merged id resolves to its canonical player at read time. That design is still open.
- **Auth: Better Auth, self-hosted inside the API**, tables in our Postgres. It only proves "this phone number is verified"; guests, teens and guardian links are our own domain logic. OTP delivery goes through the notification router.

Rejected: OTP before confirming; Neon Auth (managed phone OTP is sign-in only for existing users, beta, plugin subset); Clerk, WorkOS, Auth0.

## 7. Authorization

- Central policy functions in `@repo/domain`: one `can(actor, action, resource)` entry point, pure TypeScript over the actor's relationships (membership, session participation, guardianship).
- Every command declares its required permission. Every read goes through scoped query helpers that take the actor; there is no way to query without one.
- The UIs call the same `can()` to hide or disable actions; the API is the enforcing authority.
- Entry policies are data: a validated rule tree evaluated by a domain function. Admin overrides are written to the audit log.
- The role × action × context matrix is unit-tested, including the rules for minors.

Rejected: CASL; an external authorization service (OpenFGA, Cerbos) — a later option behind the same `can()` seam.

## 8. Data

- **Database: Neon Postgres in AWS São Paulo (sa-east-1).** Supabase was dropped because the API-only-door decision removes the value of its bundle. PlanetScale Postgres is not a fallback while PostGIS is disabled there. RDS/Aurora remains a valid later destination.
- **Clients never hold a database credential.** No direct reads under row-level security.
- **Extensions**: PostGIS for geo search, JSONB for flexible payloads, pgvector for semantic search. No business logic in vendor-specific features.
- **ORM: Drizzle**, with generated SQL migrations checked in and tested on a Neon branch per pull request.
- **IDs: time-ordered UUIDs (v7)**, generated by the client or the API. Public links (invites, public pages) use separate short random slugs that can be revoked and expire.
- **Money** in integer centavos. Timestamps in UTC.
- **Deletion**: soft-delete for people and groups; LGPD erasure is a separate anonymisation command; append-only tables are never deleted.
- **File storage** behind an adapter; provider not chosen.
- **The data model is designed from the spec's domain model**, not inferred from the mock store.

Rejected: Supabase (including as Postgres-only); Firebase SQL Connect (rules in GraphQL directives and Cloud Functions, replaces our Postgres, no identity for guests, offline is a read cache).

**Unverified**: PostGIS and logical replication on Neon (confirmed only via PowerSync's docs and a third-party listing); Neon's file storage offering.

## 9. Client data, real-time and offline

- **Client data layer: TanStack DB wherever data is interactive.** API-backed collections for groups, rosters, ledger, championships. Public server-rendered pages use route loaders without it.
- **Money and trust mutations are never optimistic.**
- **Real-time: managed pub/sub, signals only.** The worker publishes small "this changed" messages from the outbox; clients refetch through the API. Channel access uses short-lived tokens issued by the API. No data passes through the vendor. Vendor not chosen.
- **Session day is local-first.** The board reads and writes a local store (IndexedDB on web, SQLite on native). Every action is a match event with a client-generated ID and timestamp. The UI is identical online and offline, with a queue indicator.
- **Collections are the seam.** The intended session-day engine is PowerSync through the TanStack DB PowerSync collection, scoped to session-day data only. In the mock phase, local-only collections stand in, with simulated offline, second device and conflict.

Two constraints on the PowerSync use:

1. **Named exception to "the API is the only door".** PowerSync sync rules decide which rows reach which device, which is a second authorization system. It is accepted only for session-day data and must mirror `can()`.
2. **Single write path.** PowerSync's upload queue must call our command endpoints. For that to hold, session-day local writes are inserts of event rows that map one-to-one to commands. **Open**: confirm this invariant is workable when the engine is integrated.

Rejected: own Server-Sent Events endpoint; a sync engine for all data; online-only web board; committing to a sync engine before the backend exists.

**Unverified**: TanStack DB 1.0 release-candidate status (secondary source only; official pages seen still said beta); the PowerSync collection is labelled Alpha; no Expo-specific guidance found for TanStack DB persistence.

## 10. The mock phase

- **The UI only ever calls `@repo/api-client`.** Mock Service Worker handlers in `@repo/mocks` answer those calls, including delays, errors and permission denials.
- **Fidelity is split on purpose:**

| Part | Fidelity | Why |
| --- | --- | --- |
| OpenAPI contract and Zod schemas | Exact | The specification the backend must satisfy |
| Domain logic in `@repo/domain` (balancer, competition engine, policy evaluation, ledger arithmetic, match projections) | Real, tested | The backend imports it unchanged |
| Mock storage, auth and sync internals | Deliberately crude, marked "not a reference" | Nothing should invite copying |

- **Mock handlers use a storage interface**: IndexedDB in the browser (flows survive reloads), in-memory under Node. The Node form serves the contract tests and the server-rendered public pages.
- **Signed-in routes render client-side during the mock phase**; public pages are server-rendered from seed data. Server rendering for signed-in routes is switched on when the real API exists.
- **Named seed scenarios** and an "act as" switcher for organizer, player, guest and goalkeeper.
- **AI features are faked** in the mock phase, behind one port: `interpret(input, context) → proposed commands`, validated by the same Zod schemas as any command. Real AI plugs in at backend time; the model only ever proposes commands.
- **External providers are simulated** with dev controls ("mark this Pix as paid", "fail verification", "show OTP on screen") behind typed ports: `PaymentProvider`, `IdentityVerifier`, `MessageChannel`, `SignalPublisher`.

### Current state of the mock phase

- **Contract** (`@repo/domain`, `contract.ts`): 16 resources and the named commands. Ids are generated by the caller; the actor comes from the request, never from the input; match events carry the client's own time and sequence.
- **Mock server** (`@repo/mocks`): Mock Service Worker handlers over a crude store kept in browser storage. It validates input, enforces `can()` and the entry policy, and is idempotent on the command id. It runs in the page through a service worker, and under Node for the contract tests.
- **Typed client and OpenAPI document** (`@repo/api-client`): the client is typed from the schemas; `openapi.json` is generated from them and a test fails if it is stale.
- **Web data layer** (`@/lib/data`): one API-backed TanStack DB collection per resource. Every write is a named command sent through the client. A loading gate renders screens only when the data has arrived.
- **One switch** (`VITE_PROTOTYPE`, on by default): with it off the mock server does not start and `/dev` answers 404. It does **not** remove the personas (they are the only identity until real authentication exists), and the seed code is still imported by the build. A build with the flag off has not been inspected.

Two write styles, on purpose:

- **Confirmed first** (default): wait for the API, then refresh the collections the command touches. Money, trust and anything with rules work this way.
- **Optimistic** (session-day events and presence only): the event row is written locally at once, then sent. This works because the row the client writes is exactly the row the server stores.

That second style is evidence for the open question in section 9: session-day writes can be local inserts of event rows that map one-to-one to commands. It holds against the mock server, including with 400 ms of artificial latency and several commands in flight (optimistic commands do not refetch on success, or one answer would erase the local rows of the others). It has **not** been tried offline, across devices, or with PowerSync, so the question stays open.

### Handoff to the backend build

- **Contract tests are the handoff artifact**: a black-box HTTP suite that runs against the mock now and the real API later.
- The backend is built from the contract, `@repo/domain`, the contract tests and this file. The frontend is a consumer to keep working, not the specification.

### What the mock fakes

This list becomes backend requirements. Add to it as the mock grows.

- **Transactions and concurrency.** A command that fails half-way can leave partial writes; two admins editing one roster are not serialised.
- **Read scoping.** Every list returns every row to anyone. Context-scoped access for outsiders, teen visibility and private reliability are enforced only in the UI.
- **Authentication and sessions.** The actor is a header the client sets. There is no login, no OTP delivery and no guest session.
- **Link-in guests.** A request with no actor may answer for, or claim, any unclaimed profile. The real API binds a guest to the browser that joined (Question 6) and never accepts this.
- **Payments.** A player confirms their own Pix, standing in for the provider's webhook. There are no splits, settlement or refunds.
- **Network-wide trust.** Applying to another group's open call is not checked against that call's policy on the server.
- **Multi-device sync, offline and conflict detection.**
- **Outbox, background jobs, notification delivery and real-time signals.** Reminders are a button that changes its label.
- **AI interpretation.** List import is a deterministic parser behind the same shape.

Real in the mock, and covered by the contract tests: input validation, command authorization through `can()`, the entry policy with logged overrides, idempotency on the command id, and the append-only rules of the match log and the ledger.

## 11. Competition engine

Own engine in `@repo/domain` as pure functions over Match events and projections. Built so far: single round-robin (`generateRoundRobin`, `computeStandings`) and single-elimination knockout (`deriveBracket`, `pendingPairings`, `winnerOf`), the latter tested with 960 simulated tournaments. The knockout bracket is derived from results, never stored. Still to build: the stage graph, groups, transitions between stages, full tiebreaker chains, seasons. Open-source libraries are used as references and as test oracles for the formats they cover.

Rejected: adopting a bracket library as the engine; a library for pairing only.

**Unverified**: the current feature coverage of `brackets-manager.js` (believed to be round-robin and single/double elimination).

## 12. Quality gate

Every change passes all of this, locally and in CI, from the first commit:

- Strict type-check; lint bans on raw colours, sizes, spacing and hard-coded strings; module-boundary rules.
- Unit tests for `@repo/domain`, with simulation tests for the balancer and competition engine.
- Contract tests against the mock.
- Every component registered in the dev catalog with all its states, covered by Playwright visual-regression snapshots in the four themes.
- Automated accessibility checks (axe) and token contrast checks.
- Playwright end-to-end tests for key flows, starting with invite link → confirm.

Repo rules for agents (`CLAUDE.md`, the design system packaged as a skill) state these rules up front.

## 13. Language and strings

- Code, schemas, commands and API fields are in English, using the glossary below.
- All user-facing text lives in `@repo/i18n` as ICU messages with typed keys, pt-BR only at first. Library: FormatJS (`react-intl`).

**Unverified**: FormatJS behaviour on React Native.

### Glossary (seed)

Only the first four mappings were explicitly agreed; the rest are taken from the spec's domain model and need confirmation as they are used.

| Term in code | Meaning |
| --- | --- |
| `Session` | One match day (the pelada) |
| `MonthlyMember` | Mensalista |
| `DropIn` | Avulso |
| `Ledger` | Caixa: the track-only record of fees and debts |
| `Player` | The person in the game; global identity; may have no account |
| `Account` | A verified login linked to a Player |
| `Group` | Root entity; a set of people who play together |
| `Membership` | A Player's role and rating within a Group |
| `Match` | The shared atom produced by sessions and championships |
| `Lineup` | Who actually played a match |
| `Team` | Persistent team, referenced when it adds meaning (championships) |
| `EntryPolicy` | Composable trust requirements for a context |
| `Invite` | A limited-use, expiring link carrying its own requirements |
| `Venue` | A place with courts |

## 14. Hosting and operations

- **Web**: Vercel, with a preview deployment per pull request and a stable private URL from the main branch, behind deployment protection until the name is cleared. Source on GitHub.
- **API and worker**: Docker containers on AWS ECS Fargate in sa-east-1, defined as infrastructure-as-code (Terraform or SST, not chosen).
- **Background jobs**: Postgres-based queue (pg-boss or Graphile Worker, not chosen) behind a small interface, enqueued in the same transaction as the state change.
- **Observability**: OpenTelemetry traces, metrics and structured logs, with a correlation ID on every command from client to outbox; Sentry for errors.
- **Product metrics**: the north star and retention metrics are computed from domain events in Postgres. PostHog is used only for UI funnels. Analytics events carry IDs, never names or phone numbers; minors' accounts are excluded from third-party analytics. The UI emits funnel events to a no-op adapter during the mock phase.

Rejected: simpler container platforms (Fly.io, Railway); serverless functions for the API; Redis queue; SQS; a workflow engine as the starting point.

**Unverified**: that the worker needs a direct (non-pooled) Neon connection because the pooler does not support `LISTEN`.

## 15. Native app

A full screen-by-screen port of the web app in Expo, with native components per the spec's design system. It reuses `@repo/domain`, `@repo/api-client`, `@repo/i18n`, the tokens and the TanStack DB collections; only views are rebuilt.

Rejected: a WebView shell; native for some surfaces with web links for the rest.

## 16. Pix provider research (2026-11-21)

No provider is chosen yet. Findings from public documentation; fees and several eligibility points need confirmation from each provider's sales team.

**Regulatory constraint that changes the product.** Pix Automático can only be received by a legal entity with a CNPJ active for at least six months (Resolução BCB 360/2023, as reported by Celcoin, Caixa's FAQ and Asaas; the current text on the Central Bank's site was not read). Individuals can pay by Pix Automático but cannot receive it. Since most organizers are individuals, the spec's "Pix Automático for monthly fees" works only for organizers with a qualifying CNPJ (MEI included). For the rest, monthly fees must be ordinary Pix charges issued on a schedule with reminders.

| | Asaas | Efí | Woovi (OpenPix) |
| --- | --- | --- | --- |
| Payee model | Each payee has its own Asaas subaccount with its own balance; the parent account must be a CNPJ | Each payee must hold an Efí account | A subaccount is a name plus a Pix key with a balance; the key need not belong to a Woovi account |
| Individual (CPF) payees | Implied by the API (birth date field "only when individual"); not stated outright | Examples identify recipients by CPF and account; not stated outright | Not stated |
| Split | To other Asaas accounts by wallet ID, no recipient limit; Pix not mentioned in the split FAQ | Pix split only between Efí accounts, 20 at most | Split Pix advertised with no extra fee |
| Refund of a split charge | Transfers to recipients are reversed | Not possible once passed on | Not found |
| Payout to payee | Balance sits in the payee's own account | Lands in the payee's Efí account | Withdrawal is an API call sending the full balance to the Pix key |
| Pix Automático | Legal entities only | Requires an Efí business account | Offered; details not found |
| Start-up limits | Evaluation period: 10 subaccounts, R$ 2,000 in charges each, 60 days, until regulatory approval is requested | Not found | Not found |

Not verified at all: Pagar.me (recipients and split exist; CPF and Pix rules not confirmed), Mercado Pago (marketplace split through seller OAuth; Pix support in split not confirmed).

**Assessment against "no custody, ever":**

- **Asaas fits the structure best**: each payee's money sits in an account of their own. The cost is onboarding: every organizer and goalkeeper opens and verifies an Asaas account before receiving.
- **Woovi has the lightest payee onboarding** (a Pix key), but balances sit in subaccounts under the platform's account until a withdrawal is triggered. Whether that counts as the platform holding money is a question for the lawyer.
- **Efí** requires every payee to be an Efí customer and cannot refund split charges, which conflicts with refunds for cancelled sessions.

**Leading candidate: Asaas**, pending answers from Asaas on: individual subaccount holders, split on Pix charges, subaccount and per-Pix fees, and the approval process that lifts the evaluation limits. Woovi is the alternative if counsel accepts its subaccount model.

**Consequences for the money screens:**

- A "connect your account to receive" step for each payee, with a pending-verification state.
- Monthly fees as scheduled Pix charges by default; Pix Automático shown only to organizers with a qualifying CNPJ.
- Refund behaviour depends on the provider and must be settled before the refund flow is designed.

## 17. Open items

- **Pix provider decision**: confirm the open points in section 16 with Asaas (and Woovi), and take the no-custody question to the legal review.
- Real-time signal vendor.
- KYC provider, and gov.br login as a cheaper alternative.
- File storage provider.
- Verify the items marked **Unverified** above.
- Confirm the PowerSync single-write-path invariant (section 9).
- Review the 7Fut code for parts worth porting (from the spec's checklist; not discussed in this interview).
- Infrastructure-as-code tool and Postgres queue library.
