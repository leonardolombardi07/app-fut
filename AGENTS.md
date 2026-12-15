# Agent guide

Read `docs/architecture.md` before any technical work: it is the source of truth and wins over the product spec on technical matters. Open items are in `docs/roadmap.md`; update it in the same commit as the work. The brand's visual reference is `docs/design-reference/landing-page.html`.

## `main` is what production runs

`https://app-fut-beta.vercel.app` is the real app on real people's data. A release is `.github/workflows/release.yml`, which the owner starts by hand ("Run workflow" on `main`, `docs/operations.md`, "Deploying"); a push to `main` releases nothing by itself once that trigger is on `main` (until then a push still releases). Push or merge `main` only on the owner's word, saying first what it carries; never start the release workflow yourself. Look at screens with `pnpm dev` or on a pull request's preview.

## Tests: money and trust only

**One suite exists: money and trust** (decided 2026-12-09, C23.9). It lives in `packages/domain/money-trust/` (the rules and projections: centavos, the ledger, the court split, permissions, the entry policy, invites, contact and `isMinorOn`) and `packages/mocks/money-trust/` (the real command handlers on a small fixture with a fixed clock, production's `simulatedChecks` off: who may move money or claim trust, what rows are written, that money rows are never edited, that a refusal writes nothing, a resent command id; and, the one exception confirmed 2026-12-09, who may read what by subject: what a subject, "since", a command's `wrote` and a history page let each reader see, `subjects.spec.ts`). Run it with `pnpm test:money-trust` (seconds, no browser, no database); `pnpm check`, CI and a release run it too. Its files are `*.spec.ts`, linted and type-checked like code. `it.fails` marks a known bug: it stays until the bug is fixed, then becomes `it`.

**A change to a rule or command that moves, accounts or checks money or trust updates this suite in the same change**: payments, charges, expenses, reversals, fees, the court split, balances and the caixa's totals; identity verification and the `simulated` refusals, a payer's own Pix, claiming a profile, invite links, the entry policy, ties, contact and the minors' rules; and who may read what by subject (`@repo/mocks` `subjects.ts`, which the API runs too).

**Everything else is as it was: do not run other tests and do not write new ones** (not `pnpm test`, other Vitest files or browser tests). Finish a change with `pnpm check:branch` on its branch (the full `pnpm check` on `staging` is the gate before a push) and by looking at it in the running app at the widths below. The other unit tests (`packages/*/src/*.test.ts`) are parked, out of lint and type-check: do not update them. The Playwright suite is removed (git history up to `1ef24ab`, branch `parked/e2e-browser-test-edits`): do not restore it unless asked. What tests guarded is kept by hand: catalog entries, `screens.ts`, a fresh `tokens.css`, optimistic commands that never refetch.

## Commands

- `pnpm dev` - the web app on mock data, http://localhost:3000 (screen index at `/dev`, component catalog at `/catalog`)
- `pnpm local` - the web app on the real API on this machine (ports 3300 and 3301; `scripts/local.ps1`, `docs/backend.md` "Running it locally")
- `pnpm check` - the lockfile against the manifests, lint (per package, cached by turbo), build, type-check, the money and trust tests, that `routeTree.gen.ts` in git matches what the build generates, and `pnpm db:check` (with Squawk on new migrations); the gate the coordinator runs on `staging` before a push
- `pnpm check:branch` - the light check a session runs on its own branch: the same steps as `pnpm check`, for the packages changed since the merge base with `staging` and every package that depends on them, and it names what it skipped. A root file it cannot reason about (the lockfile, `package.json`, `turbo.json`, `eslint.config.js`, `.gitignore`) sends it to the full `pnpm check`. `--plan` says what it would run and the `HEAVY_PEAK_MB` to ask the heavy lock for, without running it. Time and memory: `docs/operations.md`, "Checks"
- `pnpm test:money-trust` - the money and trust tests alone
- `pnpm format` - Prettier (it skips markdown)
- `pnpm unused` - [Knip](https://knip.dev): unused files, exports and dependencies, when someone wants it (not in `pnpm check`, CI or a release; under a minute, no build). `knip.jsonc` names the real entries: correct a wrong finding there, or with `@public` and its reason on an export only generated code imports, never with a broad ignore. To act on it, search each name (strings, scripts and workflows too), take `export` off what is used in its own file, run the type-check, and delete what it then calls unused. No fix script: `--fix` would take `export` off what the build imports through generated code
- `pnpm --filter @repo/api-client generate` - the typed client and `openapi.json`, after changing the contract
- `pnpm --filter @repo/design-tokens generate` - `tokens.css`, after editing `tokens/tokens.json`
- `node apps/web/scripts/share-cards.ts` - the share cards in `apps/web/public/og` and `cards.gen.ts`, after changing a card, its texts, the tokens or the templates; `pnpm check` refuses stale ones
- `pnpm db:check`, `db:generate`, `db:migrate`, `db:status` - the migrations, in `apps/api` (`db:check`: the journal, the row shape, unchanged old migrations and Squawk on new ones, against `SHAPE_BASE` or `origin/main`)
- `node scripts/release-build.mjs` - the web app built as the release builds it, and its prototype scans (the rehearsal runs it; heavy)

## Principles

- **Colocation**: code lives as close as possible to where it is used.
- **AHA**: prefer duplication over the wrong abstraction; abstract once reuse is real, then hold that code to a very high bar.
- **Types first**: discriminated unions for states, branded ids and units, types derived from Zod schemas. No `any`, no non-null assertions, no casts where a narrowing or a parse can do the job.
- **Performance from the start**: derive instead of storing, narrow live queries, virtualize long lists.
- **TanStack first**: when a TanStack library fits (DB, Query, Router, Virtual, Table, Form), use it.
- **The optimal UX on every viewport, not merely a fit.** Desktop uses the space (more columns, controls inline, details side by side). Phones follow mobile patterns (thumb-reachable actions, bottom sheets, full-width search, chips that scroll sideways, whole cards as tap targets of at least 44px). Check every change at 360, 768, 1280 and 1920 wide.
- **Views respond to their container**: a side panel leaves a wide window with a narrow column. Frames are named containers (`@container/screen` in `Screen`, `@container/hub` in the hubs, `@container` in `SidePanel` and `SideView` bodies); use container variants (`@3xl/hub:grid-cols-2`) for columns, padding and side-by-side headers. Viewport breakpoints are for the device: bottom nav, touch targets, sheets versus columns. Check a screen with a side panel open too.
- **One experience in every group**: same screens, chrome, layout and order of blocks. An empty block says so or offers its first action; it does not vanish. A role removes actions, nothing else. One exception: on the group home, peladas and championships are one pair, the one with the nearest date ahead first (else the latest past one; peladas on a tie).

## Where code lives

**`apps/api`** (Hono) holds all server code and imports nothing from `apps/web`. **`apps/web`** is the frontend: its server only renders pages and reaches the API over HTTP through `src/lib/api-link` (`forward.ts` passes `/api/*` on, `ask.ts` asks named queries for the public pages). A contract change touches `@repo/domain`, `@repo/mocks` and `apps/api`; the API only adds between releases (`docs/backend.md`, version skew).

In the web app, start at the narrowest scope and promote code only when it is reused:

1. The route file itself (`route.tsx` for a layout route, `index.tsx` for an index route, each in the route's folder).
2. Route-private folders: `-route/` for a layout route, `-index/` for an index route.
3. `-shared/` for code reused down a subtree.
4. `src/components/` for design system components.
5. `src/lib/` for everything else.

## Code conventions

- **UX**: sweat the details, e.g. an icon-only button sits in a `Tooltip` with a clear description.
- **Phone headers**: a switch between two views of one thing is one icon button that shows the other view. The most used actions keep their own icon while there is room; only the rest go under "...".
- **Explanations go behind a "?"** (`FieldHelp`, the `help` prop of form controls, a section's "Sobre ..." button). Text stays visible only when it must be read before acting (money, something that cannot be undone).
- **Modals**: from tablet width up, a sidebar from the right (`Sheet`, `Drawer`), never a centred dialog, except a short question answered by its footer alone; on phones a bottom sheet. Details that leave the page usable go in the side panel (`useOpenSide`, `SideView`). Every modal has a close button in its header and a footer that stays visible while the body scrolls.
- **Player lists**: the avatar (`PlayerAvatar`, or `Faces` for a pair or group) left of the name in any list or ranking, `sm` in dense views, unless the same face is already beside it.
- **Position abbreviations** render only through `PositionAbbreviation` or `RoleAbbreviation` (`routes/app/-shared/position-abbreviation.tsx`). Inside anything already pressable pass `within="control"`; `within="explained"` only where the full name is in sight. Plain strings (clipboard text) stay text.
- **Accessibility**: non-text controls get an `aria-label`; an accessible name contains the visible text (add hidden text rather than replace it). Prefer semantic HTML and the shadcn-style primitives.
- **State**: `useState` locally, props between parent and child, Context only for state that spans the tree; server state only through `@/lib/data`.
- **Test ids**: `data-testid` on key interactive elements.
- **Imports**: `@/` for stable directories, relative paths for colocated files; rename on clashes.
- **Naming**: by context (`-index/header.tsx` exports `Header`); non-route files are kebab-case.
- **Comments**: why, not what. ASCII only. `/** */` on declarations, `/* */` for multiline, `//` for short single lines.
- Lint enforces named exports, `function` declarations and explicit coercion (`Boolean(user)`).

## Project rules

Each is stated in full in `docs/architecture.md`, at the section named.

- `@repo/domain` is pure: entity schemas, the contract, events and all rule logic live there (section 3).
- **Data access in the web app goes through `@/lib/data` only**: live queries to read, never a direct write to a collection.
- **A new write** is a command in `packages/domain/src/contract.ts`, a handler in `@repo/mocks`, a wrapper in `@/lib/data`; then regenerate the client. Inputs never carry the actor; the caller generates ids (section 5).
- **Writes are confirmed first.** Only the commands listed in section 9 are optimistic, and an optimistic command never refetches on success. Money and trust are never optimistic.
- **Management edits are live** (section 19): no Save buttons, drafts or leave-blockers, except the three that section names. Every write goes through `send` or `sendWaiting`. A session's teams change only through `editTeams`, a championship's through `editCompetitionTeams`.
- **No undo history** (section 19). The way back is the opposite action in sight; what cannot be redone by hand asks first. Only a one-tap removal that loses real work shows the "Desfazer" toast, by passing a `removed` label.
- **Toasts report failures and those removals, nothing else**, through `ToastAnchor`; a new full-screen surface renders its own.
- **Reads wait for their data**: every read hook in `@/lib/data` calls `useReady(...)` first, unconditionally, with every subject it reads (a group's core, a day, a championship, the person's own), or waits for its named answer or history page (section 10). A read that must not suspend (a rail card, a link's extra) holds its subject without waiting and treats "not there yet" as unknown, never as "does not exist". Nothing reads a whole list. A screen with its own layout wraps its body in `Suspense` with a skeleton shaped like it. What a tap opens (a panel, side view, sheet or drawer) draws its frame at the press and waits inside it: the frames carry their own `Suspense` (section 10, "Frames open at the press").
- Commands never throw into event handlers: they resolve to `undefined` or `false` after reporting. Call them with `void` or act on the result.
- Match events, tallies, ledger entries and attribute edits are append-only. Scores, standings and balances are projections in `@repo/domain`, never stored.
- Money is integer centavos (`Centavos`).
- **A session team is the present; a match's sides are the past.** To learn who played, use `sideStart`, `sideNow` or `participantsOf`, never `teams` (section 18).
- A match's `minute` is optional and never derived. An unknown score is `null`, shown as a dash.
- Every level of logging stays valid: a day may have only a tally, a match may have no lineups.
- Ties between players are for organizers only: gate on `ties.view`.
- Code, schemas and API fields are in English, with the glossary of section 13.
- User-facing text lives in `@repo/i18n` as ICU messages; lint refuses literal text in JSX and text props (`routes/catalog` and `routes/dev` are exempt). Punctuation between translated pieces comes from `@/lib/punctuation`. The product name appears only as `app.name`.
- Semantic design tokens only; lint refuses raw colours, palette classes, arbitrary values and inline `style`. Tokens are edited in `packages/design-tokens/tokens/tokens.json`; `tokens.css` is generated and committed; every theme keeps AA contrast (AAA on court themes).
- Two registers: a calm base for operating, and a celebration register (dark surfaces, volt accent, stencil and teletext type) only for the scoreboard, recaps, achievements, rankings, polls and media. Never volt, tilt or playful type near money, trust, safety, minors or moderation.
- Every file in `apps/web/src/components/ui` is registered in the catalog (`routes/catalog/-index/registry.tsx`) with all its states.
- Dragging is only a shortcut: the same domain move works by tap and by keyboard. No grips; never re-parent or re-order the pressed element during a drag.
- `@repo/mocks` storage and auth are deliberately crude, not a reference for the backend.

## TanStack Table

It is v9: `useTable` with `tableFeatures(...)`, not `useReactTable`. The guides are in `apps/web/node_modules/@tanstack/react-table/skills`. `features` and `columns` live at module scope, `data` is memoized, per-render values reach cells through `meta`. The example is `routes/app/-shared/skill/attribute-table/attribute-table.tsx`.

## Lint configuration

In flat config a later block that sets the same rule replaces the earlier options for matching files. Keep one entry per rule per file set in `eslint.config.js`, and prove any new ban by linting a sample violation.

## Performance

- **The first script is what every page pays for.** `routes/__root.tsx` never imports the `@/lib/data` barrel. A route file's `validateSearch`, `params`, `loader` and `beforeLoad` stay in the first script with all they import: take their schemas from a small `.ts` file, never from a screen's module, and reach the data layer there only through a dynamic import.
- **`@repo/mocks` is imported by value only as `@repo/mocks/ids`**; anything else is a type import or goes through `@/lib/data/backend`.
- **The workspace packages are `sideEffects: false`.**
- **`@/lib/intl` is the app's `intl`**: never mount react-intl's `IntlProvider`.
- **Messages load with the code that names them**: name a message id as a literal or the fixed start of one (`` `position.${p}` ``), and never import `@repo/i18n` message areas by value. A route's `head` title lives in `meta.ts`; keep the shell's ids in `common.ts`, `meta.ts` or `nav-cards.ts`.
- **React Compiler memoizes components and hooks.** Read the clock through `useNow()` from `@/lib/data`, never `now()` or `Date.now()` in a component body. The TanStack Table folders are left out of the compiler (`vite.config.ts`); a component that reads table state through `column`, `row` or `table` methods belongs there too.
- **A static import cancels a split**: never import statically a module also loaded with `lazySheet` or `onDemand`.
- **Route schemas take domain enums from leaf modules** (`expense-category.ts`, `game-format.ts`, `team-size.ts`).
- **A row calls no data hook**: read once in the list and pass it down.
- **The shell reads router state through `select`.**
- **What ticks lives in the smallest element that shows it** (`match-clock.tsx`).
- **Measure before and after on a production build** (`vite build`, then `node .output/server/index.mjs`), not the dev server.

## Known limits

- TypeScript stays on 6.0 until `typescript-eslint` supports 7.
- `Screen` uses the room it gets; pass `width="form"` only for one column to fill in. Give a responsive grid its base `grid-cols-1`.
- Every new screen is added to `apps/web/src/lib/screens.ts`.
- Every new route sets `head: () => pageHead({ title, description })` from `@/lib/head`, its text in `@repo/i18n` (`meta.ts`), after `params`. A layout route sets what its subtree shares (a description, `hidden` for `noindex`); a leaf sets its title. Public pages also pass `path` and a `card`, the picture a shared link shows; a screen under `/app` gets its card from its address (`appCard` in `@/lib/link-preview/cards.ts`: add a pattern for a new kind of screen). A preview never says what the page would not show someone signed out (`docs/design/link-previews.md`).
