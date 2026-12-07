# Agent guide

Read `docs/architecture.md` before any technical work. It is the source of truth for architecture and wins over the product spec on technical matters. Progress is tracked in `docs/roadmap.md`; update it in the same commit as the work. The visual reference for the brand is `docs/design-reference/landing-page.html`.

## Prototyping: no tests for now

We are prototyping. **Do not run tests and do not write new ones** - not `pnpm test`, not Vitest, not browser tests. They cost agents a lot of time and the product changes too fast for them to pay off. Finish a change with `pnpm check` (lint, build, type-check) and by looking at it in the running app (`pnpm dev`) at the widths below.

This is temporary and the tests will matter again before a real release. Until then:

- The Playwright browser suite (flows, route walk, accessibility, catalog visual baselines) was removed. It is in git history up to commit `1ef24ab`; its last uncommitted edits are on the local branch `parked/e2e-browser-test-edits` (a kept stash commit, not pushed). Do not restore it unless asked.
- The Vitest unit and contract tests (`packages/*/src/*.test.ts`) are kept as files but parked: excluded from lint, type-check and CI, so they may go stale. Do not update them for your change.
- Rules below that say "a test fails otherwise" describe what to keep doing by hand (register catalog entries, list screens in `screens.ts`, keep `tokens.css` fresh, keep optimistic commands from refetching).

## Commands

- `pnpm install` - install
- `pnpm dev` - run the web app on http://localhost:3000 (screen index at `/dev`, component catalog at `/catalog`)
- `pnpm check` - lint, build and type-check; must pass before a change is done
- `pnpm test` - unit and contract tests (Vitest); not run while prototyping
- `pnpm format` - format with Prettier
- `pnpm --filter @repo/design-tokens generate` - regenerate `tokens.css` after editing `tokens/tokens.json`

## Principles

- **Colocation**: put code as close as possible to where it is used.
- **AHA (Avoid Hasty Abstractions)**: prefer duplication over the wrong abstraction. Abstract once reuse is real (e.g. a `useOpen` hook repeated everywhere), and then hold that code to a very high quality bar.
- **Types first**: be as strict and as efficient with types as possible. Good types and data structures are good code. Model states as discriminated unions, brand identifiers and units, derive types from Zod schemas, and make invalid states unrepresentable. No `any`, no non-null assertions, no type casts where a narrowing or a schema parse can do the job.
- **Performance**: make the code performant from the start, not later. Derive instead of storing, keep live queries narrow, virtualize long lists, avoid re-render cascades.
- **TanStack first**: when a TanStack library fits (DB, Query, Router, Virtual, Table, Form), use it.
- **ALWAYS design and build in the MOST RESPONSIVE way possible**: every screen and component must have the OPTIMAL UX on every viewport, not merely fit. On desktop, use the space smartly (more columns, controls inline in one toolbar, details side by side instead of behind taps). On phones, follow mobile patterns (thumb-reachable actions, bottom sheets, full-width search, filter chips that scroll sideways, whole cards as tap targets of at least 44px). Check every change at 360, 768, 1280 and 1920 wide before calling it done.
- **Views respond to their container, not only the viewport**: a side panel beside a screen, or a widened panel, leaves a wide window with a narrow column, so lay out by the width a view actually gets. Make the frame a named container (`@container/screen` in `Screen`, `@container/hub` in the hubs, `@container` in `SidePanel` and `SideView` bodies) and use container variants (`@3xl/hub:grid-cols-2`) for columns, padding and side-by-side headers. Keep viewport breakpoints for what is about the device: the bottom nav, touch targets, sheets versus columns. Check a screen with a side panel open as well as at the four widths.
- **One experience in every group**: every group gets the same screens, chrome, layout and order of blocks. What a group holds changes the content, never the structure: a block with nothing in it says so or offers its first action, it does not vanish and move the rest. A role removes the actions a person may not take, nothing else. One exception inside a fixed slot: on the group home, peladas and championships are one pair (side by side when the container is wide, one right under the other when stacked), and the one with the nearest date ahead comes first (else the latest past one; peladas on a tie).
- Lint and formatting must pass, but strictness is spent on types, not on style.

## Where code lives (TanStack Start)

Start at the narrowest scope that fits and promote code only when it is actually reused:

1. The route file itself.
2. Route-private folders (the `-` prefix keeps them out of routing): `-route/` for a layout route, `-index/` for an index route.
3. `-shared/` for code reused down a subtree (e.g. by `agents/index.tsx` and `agents/$agentId/index.tsx`).
4. `src/components/` for design system components. Think as it as a separate library that can be reused across different frontend apps
5. `src/lib/` for everything else (if there's a module, e.g. `authorization` that has React components, but it's not its focus, its ok to keep it in `src/lib` - in other words, is not forbidden to export React components from `src/lib`)

```
routes/(authenticated)/agents/
├── route.tsx           # layout route - not agents.tsx
├── index.tsx           # index route - not agents.index.tsx
├── -route/             # used only by route.tsx
├── -index/             # used only by index.tsx
├── -shared/            # shared by index.tsx and $agentId/
└── $agentId/index.tsx
```

## Code conventions

- **UX**: sweat the details, e.g. wrap icon-only buttons in a `Tooltip` with a clear description.
- **Phone headers**: on a phone a switch between views of the same thing ("Quadro" and "Campo", "Lista" and "Tabela") collapses to one icon button in the screen header that shows the other view. The actions used most keep their own icon in the header while there is room; only the rest go under "...". Never leave a header half empty with everything behind "...".
- **Explanations go behind a "?"**: helper and explanatory text is never always visible. Put it behind the "?" icon (`FieldHelp` in `components/ui/field.tsx`, the `help` prop of the form controls, the "Sobre ..." button of a section), everywhere in the app. Keep a text always visible only when the user must read it before acting (a warning about money, something that cannot be undone).
- **Modals**: from tablet width up, a modal is a sidebar from the right edge (`Sheet`, `Drawer`), never a centred dialog, except a short question answered by its footer alone; on phones it is a bottom sheet. Details that leave the page usable go in the side panel instead (`useOpenSide`, `SideView`). Every modal has a close button in its header, and its actions sit in a footer that stays visible while the body scrolls. Use `Sheet` or `Drawer` with `footer` (or `SheetFooter` from inside the content); never put the main action at the end of the scrolling body.
- **Player lists**: almost always show the player's avatar (`PlayerAvatar`, or `Faces` from `-shared/stats/faces.tsx` for a pair or a group) left of the name in any list or ranking of players, smaller (`sm`) in dense or small views. People recognize faces before they read names. Leave it out only where a face would repeat one already beside it.
- **Accessibility**: give icon-only and other non-text controls an `aria-label`. Prefer semantic HTML and the shadcn primitives.
- **State**: `useState` for local state, props for parent/child, Context only for state that truly spans the tree, TanStack Query only for server state.
- **Test IDs**: add `data-testid` to key interactive elements for E2E tests.
- **Explicit code**: `Boolean(user)` over `!!user`; `function` declarations over arrow functions unless an arrow is needed. etc.
- **Exports**: named exports only, no `export default` (except where a tool requires it, e.g. config files). Named exports nudge coherence on the imports.
- **Imports**: `@/` for stable directories (`@/lib/...`, `@/components/...`); relative paths for nearby colocated files. Rename on clashes: `import { Header as UIHeader } from '@/components/ui/header'`.
- **Naming**: name by context. `agents/-index/Header.tsx` exports `Header`, not `AgentsHeader`.
- **File names**: Route files follow TanStack conventions. Elsewhere, use kebab-case (Linux is case sensitivity, so this is safer)
- **Comments**: explain why, not what. ASCII only (`-`, not `—`). Use `/** */` docblocks on declarations (types, members, functions, variables), `/* */` for any multiline comment, and `//` only for short single lines.

## Project rules

- `@repo/domain` is pure: no framework, database, network or Node imports, and it compiles without DOM or Node globals. Lint and type-check enforce it. Entity schemas, commands, events and all rule logic live here.
- **Data access in the web app goes through `@/lib/data` only.** Components read with live queries and never write to a collection directly: every write is a named command function with a Zod-validated input. Those commands become the API contract.
- **The contract is `packages/domain/src/contract.ts`.** A new write is a new command there, a handler in `@repo/mocks`, a wrapper in `@/lib/data/commands.ts` and (once tests are back) a contract test in `@repo/api-client`. Command inputs never carry the actor; ids are generated by the caller. After changing the contract run `pnpm --filter @repo/api-client generate`.
- **Writes are confirmed first**: wait for the API, then show the result. Only session-day events, presence, team management and live attribute edits are optimistic, and an optimistic command must not refetch on success (several are in flight at once; the removed browser tests `flows-latency` and `flows-live` used to guard this). Money and trust are never optimistic.
- **Realtime is assumed and management edits are live** (architecture.md section 19): no Save buttons, drafts or leave-blockers for them, except the two section 19 names (a player table's attributes, a pelada's settings sheet). Every API write goes through `send` or `sendOptimistic` so the write queue and the read barrier hold. A session's teams change only through `editTeams`, a championship's through `editCompetitionTeams`.
- **There is no undo history** (architecture.md section 19): wrap a command with plain `send` or `sendOptimistic` and record nothing about reversing it. The way back is the opposite action in sight; what cannot be redone by hand asks first. Only a one-tap removal that loses real work (a match line, a team deleted or emptied, a media item) shows the "Desfazer" toast, by passing a `removed` label; do not add others without a reason of that size.
- **Toasts report failures and those removals, nothing else**: never a toast to confirm what the screen already shows. They sit at the top of what the person is working in (`ToastAnchor` in `components/ui/toast.tsx`: the screen's column, a sheet under its header, a full-screen view), never over the bottom nav, a footer or the main action. A new full-screen surface renders its own `ToastAnchor`.
- **Reads wait for their data**: every read hook in `@/lib/data` calls `useReady(...)` first, unconditionally, with every resource it reads, so a screen suspends instead of reading "still loading" as "does not exist" (architecture.md section 10). A screen with a layout of its own wraps its body in `Suspense` with a skeleton shaped like it (`-shared/screen-skeleton.tsx`).
- Commands never throw into event handlers: they resolve to `undefined` or `false` on failure after reporting it. Call them with `void` or act on the result.
- Match events, session tallies and ledger entries are append-only, even in mocks. Scores, standings and balances are computed by projection functions in `@repo/domain`, never stored as mutable values.
- Code, schemas and API fields are in English, using the glossary in `docs/architecture.md`.
- User-facing text lives in `@repo/i18n` as ICU messages; message ids are type-checked. No literal text in JSX or in text props (`label`, `title`, `description`, `hint`, `error`, `kicker`, `valueText`); dev-only routes under `routes/catalog` and `routes/dev` are exempt. Punctuation between translated pieces comes from `@/lib/punctuation`.
- Screens use semantic design tokens only. Lint rejects raw colours, Tailwind palette classes (`bg-red-500`, `text-white`), arbitrary values (`mt-[13px]`) and inline `style`.
- Tokens are edited in `packages/design-tokens/tokens/tokens.json` (DTCG format). `tokens.css` is generated and committed; a test fails if it is stale or if a theme's contrast drops below AA (AAA on court themes).
- Two registers (see the spec's design system): a calm base register for operating, and a celebration register (dark surfaces, volt accent, stencil and teletext type) only for scoreboard, recaps, achievements, rankings and polls. Never volt, tilt or playful type near money, trust, safety, minors or moderation.
- A control's accessible name must contain its visible text: add hidden text inside it instead of an `aria-label` that replaces what is shown.
- A screen computes `useGroupInsights` once and passes the result down; it is not recomputed per component.
- Every file in `apps/web/src/components/ui` is registered in the catalog (`routes/catalog/-index/registry.tsx`) under its file name, with all its states; a test fails otherwise.
- Money is integer centavos (`Centavos` from `@repo/domain`). Never floats.
- **A session team is the present; a match's sides are the past.** Never read `teams` to learn who played a match: use `sideStart`, `sideNow` or `participantsOf` (architecture.md section 18).
- A match's `minute` is optional: never derive it from when an event was entered. An unknown score is `null`, shown as a dash, never 0.
- Every level of logging stays valid: a day may have only a tally, and a match may have no lineups. New screens and stats must work for both.
- Ties between players are for organizers only: gate on `ties.view`.
- Dragging is only a shortcut: whatever can be dragged can also be done by tap and by keyboard, through the same domain move. There are no grips: a mouse drags from anywhere on the thing, a finger holds first. Never re-parent or re-order the pressed element during a drag.
- `@repo/mocks` storage and auth are deliberately crude and are not a reference for the backend.
- The product name appears only in `@repo/i18n` (`app.name`). Packages and identifiers stay neutral.

## TanStack Table

It is v9, whose API differs from v8: `useTable` with `tableFeatures(...)`, not `useReactTable`. The shipped guides are in `apps/web/node_modules/@tanstack/react-table/skills`. `features` and `columns` live at module scope, `data` is memoized, and per-render values reach cells through the table's `meta`. `routes/app/-shared/skill/attribute-table.tsx` is the example.

## Lint configuration

In ESLint flat config, a later block that sets the same rule replaces the earlier options for matching files. Keep exactly one entry per rule per file set in `eslint.config.js`, and prove any new ban by linting a sample violation.

## Performance

Measured on 2026-12-03 (see the roadmap); these keep it:

- **The first script is what every page pays for.** `routes/__root.tsx` never imports the `@/lib/data` barrel (it takes `FailureNotice` from its own file). A route file's `validateSearch`, `params`, `loader` and `beforeLoad` stay in the first script with everything they import: take their schemas from a small `.ts` file (`profile-tab.ts`, `metric-ids.ts`, a `filters.ts`), never from a screen's module, and reach the data layer there only through a dynamic import.
- **`@repo/mocks` is imported by value only as `@repo/mocks/ids`.** Anything else from it is a type import or goes through the dynamic import in `@/lib/data/backend`.
- **The workspace packages are declared `sideEffects: false`**: a module in them must not rely on being imported for its effect alone.
- **`@/lib/intl` is the app's `intl`**: do not mount react-intl's own `IntlProvider`, which formats every label from scratch on every render.
- **Messages load with the code that names them** (`apps/web/vite/messages-by-area.ts`): name a message id as a literal or the fixed start of one (`'stats.title'`, `` `position.${p}` ``), never built from a variable prefix, and never import `@repo/i18n` message areas by value. A route's `head` title lives in `meta.ts`; an id named in first-script code pulls its whole area into the first script, so keep the shell's ids in `common.ts` or `meta.ts`.
- **React Compiler memoizes components and hooks** (client build). Read the clock in a component through `useNow()` from `@/lib/data`, never `now()` or `Date.now()` in its body: the compiler keeps a call with no inputs. The TanStack Table folders are left out of the compiler (`vite.config.ts`); a component that reads table state through `column`, `row` or `table` methods belongs there too.
- **Measure before and after** on a production build (`vite build`, then `node .output/server/index.mjs`), not on the dev server: two changes that looked obvious here made things slower.

## Known limits

- TypeScript stays on 6.0 until `typescript-eslint` supports 7.
- UI primitives in `src/components/ui` are hand-written on Base UI following shadcn's structure; the shadcn CLI has not been run.
- Every screen is designed from 360 to 1920 wide (see the responsive principle above). `Screen` uses the room it gets; pass `width="form"` only for one column to fill in. Give a responsive grid its base `grid-cols-1`, or long text widens the phone layout.
- Every new screen must be added to `apps/web/src/lib/screens.ts` (it feeds the `/dev` index, and fed the route-walk test).
- Every new route sets its document head with `head: () => pageHead({ title, description })` from `@/lib/head`, with its text in `@repo/i18n` (`meta.ts`). A layout route sets what its subtree shares (a description, `hidden` for `noindex`); a leaf sets its title. Put `head` after `params` so its `params` argument is typed. Public pages also pass `path`, for the canonical link and the share preview.
