# Agent guide

Read `docs/architecture.md` before any technical work: it is the source of truth for architecture and wins over the product spec on technical matters. Progress and open items are in `docs/roadmap.md`; update it in the same commit as the work. The brand's visual reference is `docs/design-reference/landing-page.html`.

## A push to `main` is a production release

Since 2026-12-08 `https://app-fut-beta.vercel.app` is the real app on real people's data, and every push to `main` runs `.github/workflows/release.yml` (migrations, the API, then the web app; `docs/operations.md`, "Deploying"). Push `main` only on the owner's word, and say first that it is a release and what it carries. The prototype on mock data is no longer public: look at screens with `pnpm dev` or on a pull request's preview.

## Prototyping: no tests for now

**Do not run tests and do not write new ones** (not `pnpm test`, not Vitest, not browser tests): they cost agents a lot of time and the product changes too fast for them to pay off. Finish a change with `pnpm check` (lint, build, type-check) and by looking at it in the running app (`pnpm dev`) at the widths below.

This is temporary; the tests come back before a real release (the roadmap lists what to restore). Until then:

- The Playwright suite (flows, route walk, accessibility, catalog visual baselines) is removed. It is in git history up to commit `1ef24ab`; its last uncommitted edits are on the local branch `parked/e2e-browser-test-edits`. Do not restore it unless asked.
- The Vitest unit and contract tests (`packages/*/src/*.test.ts`) are kept as files but excluded from lint, type-check and CI, so they are going stale. Do not update them for your change.
- What those tests used to guard is now kept by hand: catalog entries, `screens.ts`, a fresh `tokens.css`, optimistic commands that never refetch.

## Commands

- `pnpm install` - install
- `pnpm dev` - the web app on http://localhost:3000 (screen index at `/dev`, component catalog at `/catalog`)
- `pnpm check` - lint, build and type-check; must pass before a change is done
- `pnpm format` - Prettier (it skips markdown)
- `pnpm --filter @repo/api-client generate` - regenerate the typed client and `openapi.json` after changing the contract
- `pnpm --filter @repo/design-tokens generate` - regenerate `tokens.css` after editing `tokens/tokens.json`
- `pnpm --filter @repo/api build` (or `build:development`, which logs sign-in links), then `node apps/api/dist/node.mjs` - the real API on port 3001; the web app reaches it with `API_URL` and `VITE_PROTOTYPE=0` (`docs/backend.md`, "Running it locally"). The prototype needs none of it
- `pnpm db:check`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:status` - the migrations, in `apps/api`

## Principles

- **Colocation**: put code as close as possible to where it is used.
- **AHA (Avoid Hasty Abstractions)**: prefer duplication over the wrong abstraction. Abstract once reuse is real, then hold that code to a very high bar.
- **Types first**: model states as discriminated unions, brand identifiers and units, derive types from Zod schemas, make invalid states unrepresentable. No `any`, no non-null assertions, no casts where a narrowing or a schema parse can do the job.
- **Performance from the start**: derive instead of storing, keep live queries narrow, virtualize long lists, avoid re-render cascades.
- **TanStack first**: when a TanStack library fits (DB, Query, Router, Virtual, Table, Form), use it.
- **ALWAYS design and build in the MOST RESPONSIVE way possible**: every screen and component has the OPTIMAL UX on every viewport, not merely a fit. On desktop use the space (more columns, controls inline in one toolbar, details side by side instead of behind taps). On phones follow mobile patterns (thumb-reachable actions, bottom sheets, full-width search, filter chips that scroll sideways, whole cards as tap targets of at least 44px). Check every change at 360, 768, 1280 and 1920 wide.
- **Views respond to their container, not only the viewport**: a side panel leaves a wide window with a narrow column, so lay out by the width a view gets. Frames are named containers (`@container/screen` in `Screen`, `@container/hub` in the hubs, `@container` in `SidePanel` and `SideView` bodies); use container variants (`@3xl/hub:grid-cols-2`) for columns, padding and side-by-side headers. Keep viewport breakpoints for what is about the device: the bottom nav, touch targets, sheets versus columns. Check a screen with a side panel open too.
- **One experience in every group**: every group gets the same screens, chrome, layout and order of blocks. Content changes, structure never: a block with nothing in it says so or offers its first action; it does not vanish. A role removes the actions a person may not take, nothing else. One exception inside a fixed slot: on the group home, peladas and championships are one pair (side by side when wide, stacked otherwise), the one with the nearest date ahead first (else the latest past one; peladas on a tie).
- Lint and formatting must pass, but strictness is spent on types, not style.

## Where code lives

Two apps. **`apps/api`** (Hono, `@repo/api`) holds all server code: the store, sign-in, agents, admin, health and the migrations; it imports nothing from `apps/web`. **`apps/web`** is the frontend: its server only renders pages and reaches the API over HTTP through `src/lib/api-link` (`forward.ts` passes `/api/*` on, `ask.ts` asks named queries for the public pages). No database driver, Drizzle, Better Auth server or MCP server in `apps/web`; lint refuses each, in both directions. A contract change touches `@repo/domain`, `@repo/mocks` and `apps/api`; the API only adds between releases (`docs/backend.md`, version skew).

### Inside the web app (TanStack Start)

Start at the narrowest scope that fits and promote code only when it is reused:

1. The route file itself.
2. Route-private folders (the `-` prefix keeps them out of routing): `-route/` for a layout route, `-index/` for an index route.
3. `-shared/` for code reused down a subtree.
4. `src/components/` for design system components: a library that could serve another frontend.
5. `src/lib/` for everything else (a module there may export React components when they are not its focus).

```
routes/app/campeonatos/$competitionId/
├── route.tsx           # layout route - not $competitionId.tsx
├── index.tsx           # index route - not $competitionId.index.tsx
├── -index/             # used only by index.tsx
├── -shared/            # shared by index.tsx and the areas below
└── times/index.tsx
```

## Code conventions

- **UX**: sweat the details, e.g. wrap icon-only buttons in a `Tooltip` with a clear description.
- **Phone headers**: a switch between views of one thing ("Quadro" and "Campo", "Lista" and "Tabela") collapses to one icon button in the screen header that shows the other view. The most used actions keep their own icon while there is room; only the rest go under "...". Never a half-empty header with everything behind "...".
- **Explanations go behind a "?"** (`FieldHelp` in `components/ui/field.tsx`, the `help` prop of form controls, a section's "Sobre ..." button), everywhere. Text stays always visible only when it must be read before acting (a warning about money, something that cannot be undone).
- **Modals**: from tablet width up a modal is a sidebar from the right (`Sheet`, `Drawer`), never a centred dialog, except a short question answered by its footer alone; on phones a bottom sheet. Details that leave the page usable go in the side panel (`useOpenSide`, `SideView`). Every modal has a close button in its header and its actions in a footer that stays visible while the body scrolls (`footer`, or `SheetFooter` from inside the content).
- **Player lists**: show the player's avatar (`PlayerAvatar`, or `Faces` from `routes/app/-shared/stats/faces.tsx` for a pair or a group) left of the name in any list or ranking, `sm` in dense views. Leave it out only where it would repeat a face already beside it.
- **Position abbreviations** ("MC", "ZAG", a formation's "ZA") render only through `PositionAbbreviation` or `RoleAbbreviation` (`routes/app/-shared/position-abbreviation.tsx`, on `components/ui/abbreviation-chip.tsx`), which name the full position on hover, focus and tap. Inside anything already pressable (a row that is a link, a card, a pitch spot, a filter chip) pass `within="control"`: no nested button, a tap reaches the holder, the full name is hidden text in the holder's name. Pass `within="explained"` only where the full name is already in sight. Plain strings (clipboard text, a joined detail line) stay text.
- **Accessibility**: icon-only and other non-text controls get an `aria-label`; a control's accessible name contains its visible text (add hidden text inside rather than an `aria-label` that replaces it). Prefer semantic HTML and the shadcn-style primitives.
- **State**: `useState` for local state, props for parent and child, Context only for state that truly spans the tree; server state only through `@/lib/data`.
- **Test ids**: add `data-testid` to key interactive elements, for when browser tests return.
- **Explicit code**: `Boolean(user)` over `!!user`; `function` declarations unless an arrow is needed.
- **Exports**: named only, no `export default` (except where a tool requires it).
- **Imports**: `@/` for stable directories (`@/lib/...`, `@/components/...`), relative paths for nearby colocated files. Rename on clashes: `import { Header as UIHeader } from '@/components/ui/header'`.
- **Naming**: by context. `-index/header.tsx` exports `Header`, not `CampeonatosHeader`.
- **File names**: route files follow TanStack conventions; everything else is kebab-case (Linux is case sensitive).
- **Comments**: explain why, not what. ASCII only (`-`, not an em dash). `/** */` docblocks on declarations, `/* */` for any multiline comment, `//` only for short single lines.

## Project rules

The backend-facing rules are stated once in `docs/architecture.md`; these are the ones a change to the web app most often meets.

- `@repo/domain` is pure (architecture.md section 3). Entity schemas, the contract, events and all rule logic live there.
- **Data access in the web app goes through `@/lib/data` only.** Components read with live queries and never write to a collection directly.
- **The contract is `packages/domain/src/contract.ts`.** A new write is a new command there, a handler in `@repo/mocks`, a wrapper in `@/lib/data` (and, once tests are back, a contract test in `@repo/api-client`); then regenerate the client. Inputs never carry the actor; ids are generated by the caller (architecture.md section 5).
- **Writes are confirmed first**: wait for the API, then show the result. Only the commands listed in architecture.md section 9 are optimistic (match events, presence, team management, live attribute edits), and an optimistic command never refetches on success. Money and trust are never optimistic.
- **Realtime is assumed and management edits are live** (section 19): no Save buttons, drafts or leave-blockers for them, except the three section 19 names (a player table's attributes, a pelada's settings sheet, an about text's "Salvar" and "Descartar"). Every write goes through `send` or `sendOptimistic`, so the write queue and the read barrier hold. A session's teams change only through `editTeams`, a championship's through `editCompetitionTeams` (the web wrappers of `changeTeams` and `changeCompetitionTeams`).
- **There is no undo history** (section 19): record nothing about reversing a command. The way back is the opposite action in sight; what cannot be redone by hand asks first. Only a one-tap removal that loses real work (a match line, a team deleted or emptied, a team draft, a media item) shows the "Desfazer" toast, by passing a `removed` label; add others only for a reason of that size.
- **Toasts report failures and those removals, nothing else**. They sit at the top of what the person is working in, through `ToastAnchor` (`components/ui/toast.tsx`); a new full-screen surface renders its own.
- **Reads wait for their data**: every read hook in `@/lib/data` calls `useReady(...)` first, unconditionally, with every resource it reads (section 10). A screen with a layout of its own wraps its body in `Suspense` with a skeleton shaped like it (`-shared/screen-skeleton.tsx`).
- Commands never throw into event handlers: they resolve to `undefined` or `false` after reporting a failure. Call them with `void` or act on the result.
- Match events, session tallies, ledger entries and attribute edits are append-only, even in the mock. Scores, standings and balances are projections in `@repo/domain`, never stored.
- Money is integer centavos (`Centavos`). Never floats.
- **A session team is the present; a match's sides are the past.** Never read `teams` to learn who played a match: use `sideStart`, `sideNow` or `participantsOf` (section 18).
- A match's `minute` is optional and never derived from when an event was entered. An unknown score is `null`, shown as a dash, never 0.
- Every level of logging stays valid: a day may have only a tally, a match may have no lineups. New screens and statistics work for both.
- Ties between players are for organizers only: gate on `ties.view`.
- A screen computes `useGroupInsights` once and passes the result down.
- Code, schemas and API fields are in English, using the glossary in architecture.md section 13.
- User-facing text lives in `@repo/i18n` as ICU messages with type-checked ids. No literal text in JSX or in text props (`label`, `title`, `description`, `hint`, `error`, `kicker`, `valueText`); `routes/catalog` and `routes/dev` are exempt. Punctuation between translated pieces comes from `@/lib/punctuation`.
- Screens use semantic design tokens only. Lint rejects raw colours, Tailwind palette classes (`bg-red-500`, `text-white`), arbitrary values (`mt-[13px]`) and inline `style`.
- Tokens are edited in `packages/design-tokens/tokens/tokens.json` (DTCG). `tokens.css` is generated and committed; keep it fresh and keep every theme's contrast at AA (AAA on court themes).
- Two registers (the spec's design system): a calm base register for operating, and a celebration register (dark surfaces, volt accent, stencil and teletext type) only for the scoreboard, recaps, achievements, rankings, polls and media (photos and videos). Never volt, tilt or playful type near money, trust, safety, minors or moderation.
- Every file in `apps/web/src/components/ui` is registered in the catalog (`routes/catalog/-index/registry.tsx`) under its file name, with all its states.
- Dragging is only a shortcut: whatever can be dragged can be done by tap and by keyboard, through the same domain move. No grips: a mouse drags from anywhere on the thing, a finger holds first. Never re-parent or re-order the pressed element during a drag.
- `@repo/mocks` storage and auth are deliberately crude and not a reference for the backend.
- The product name appears only in `@repo/i18n` (`app.name`).

## TanStack Table

It is v9, whose API differs from v8: `useTable` with `tableFeatures(...)`, not `useReactTable`. The shipped guides are in `apps/web/node_modules/@tanstack/react-table/skills`. `features` and `columns` live at module scope, `data` is memoized, and per-render values reach cells through the table's `meta`. The example is `routes/app/-shared/skill/attribute-table/attribute-table.tsx`.

## Lint configuration

In ESLint flat config a later block that sets the same rule replaces the earlier options for matching files. Keep exactly one entry per rule per file set in `eslint.config.js`, and prove any new ban by linting a sample violation.

## Performance

Measured on 2026-12-03 (numbers in the roadmap); these keep it:

- **The first script is what every page pays for.** `routes/__root.tsx` never imports the `@/lib/data` barrel (it takes `Toaster` from `@/lib/data/toaster` directly). A route file's `validateSearch`, `params`, `loader` and `beforeLoad` stay in the first script with everything they import: take their schemas from a small `.ts` file (`profile-tab.ts`, `metric-ids.ts`, a `filters.ts`), never from a screen's module, and reach the data layer there only through a dynamic import.
- **`@repo/mocks` is imported by value only as `@repo/mocks/ids`.** Anything else from it is a type import or goes through the dynamic import in `@/lib/data/backend`.
- **The workspace packages are `sideEffects: false`**: a module in them must not rely on being imported for its effect alone.
- **`@/lib/intl` is the app's `intl`**: do not mount react-intl's own `IntlProvider`, which formats every label from scratch on every render.
- **Messages load with the code that names them** (`apps/web/vite/messages-by-area.ts`): name a message id as a literal or the fixed start of one (`'stats.title'`, `` `position.${p}` ``), never built from a variable prefix, and never import `@repo/i18n` message areas by value. A route's `head` title lives in `meta.ts`; an id named in first-script code pulls its whole area into the first script, so keep the shell's ids in `common.ts`, `meta.ts` or `nav-cards.ts`.
- **React Compiler memoizes components and hooks** (client build). Read the clock in a component through `useNow()` from `@/lib/data`, never `now()` or `Date.now()` in its body: the compiler keeps a call with no inputs. The TanStack Table folders are left out of the compiler (`vite.config.ts`); a component that reads table state through `column`, `row` or `table` methods belongs there too.
- **A static import cancels a split**: never import statically a module that is also loaded with `lazySheet` or `onDemand`. What only shows once opened (a sheet, an editor) loads that way, prefetched on intent or when idle.
- **Route schemas take domain enums from leaf modules** (`expense-category.ts`, `game-format.ts`, `team-size.ts`): a module-level Zod schema does not tree-shake, so naming one constant keeps its whole module in the first script.
- **A row calls no data hook**: each one mounts its own live query. Read once in the list and pass it down, or provide it through context.
- **The shell reads router state through `select`** (`useLocation({ select })`): a search that writes to the URL must not re-render the shell on every keystroke.
- **What ticks lives in the smallest element that shows it**, and stops when what it shows cannot change (`match-clock.tsx`).
- **Measure before and after** on a production build (`vite build`, then `node .output/server/index.mjs`), not the dev server: two changes that looked obvious made things slower.

## Known limits

- TypeScript stays on 6.0 until `typescript-eslint` supports 7.
- UI primitives in `src/components/ui` are hand-written on Base UI following shadcn's structure; the shadcn CLI has not been run.
- `Screen` uses the room it gets; pass `width="form"` only for one column to fill in. Give a responsive grid its base `grid-cols-1`, or long text widens the phone layout.
- Every new screen is added to `apps/web/src/lib/screens.ts` (it feeds the `/dev` index).
- Every new route sets its head with `head: () => pageHead({ title, description })` from `@/lib/head`, its text in `@repo/i18n` (`meta.ts`). A layout route sets what its subtree shares (a description, `hidden` for `noindex`); a leaf sets its title. Put `head` after `params` so its `params` argument is typed. Public pages also pass `path`, for the canonical link and the share preview.
