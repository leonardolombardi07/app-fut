# Agent guide

Read `docs/architecture.md` before any technical work. It is the source of truth for architecture and wins over the product spec on technical matters. Progress is tracked in `docs/roadmap.md`; update it in the same commit as the work. The visual reference for the brand is `docs/design-reference/landing-page.html`.

## Commands

- `pnpm install` - install
- `pnpm --filter @repo/web exec playwright install chromium` - once per machine, before the first `pnpm check`
- `pnpm dev` - run the web app on http://localhost:3000 (screen index at `/dev`, component catalog at `/catalog`)
- `pnpm check` - lint, build, type-check, unit and contract tests, then browser tests against the production build; must pass before a change is done
- `pnpm format` - format with Prettier
- `pnpm --filter @repo/design-tokens generate` - regenerate `tokens.css` after editing `tokens/tokens.json`
- `pnpm --filter @repo/web e2e:update` - re-record visual baselines after an intended visual change; look at the new images before committing them

## Principles

- **Colocation**: put code as close as possible to where it is used.
- **AHA (Avoid Hasty Abstractions)**: prefer duplication over the wrong abstraction. Abstract once reuse is real (e.g. a `useOpen` hook repeated everywhere), and then hold that code to a very high quality bar.
- **Types first**: be as strict and as efficient with types as possible. Good types and data structures are good code. Model states as discriminated unions, brand identifiers and units, derive types from Zod schemas, and make invalid states unrepresentable. No `any`, no non-null assertions, no type casts where a narrowing or a schema parse can do the job.
- **Performance**: make the code performant from the start, not later. Derive instead of storing, keep live queries narrow, virtualize long lists, avoid re-render cascades.
- **TanStack first**: when a TanStack library fits (DB, Query, Router, Virtual, Table, Form), use it.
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
- **The contract is `packages/domain/src/contract.ts`.** A new write is a new command there, a handler in `@repo/mocks`, a wrapper in `@/lib/data/commands.ts` and a contract test in `@repo/api-client`. Command inputs never carry the actor; ids are generated by the caller. After changing the contract run `pnpm --filter @repo/api-client generate`.
- **Writes are confirmed first**: wait for the API, then show the result. Only session-day events and presence are optimistic, and an optimistic command must not refetch on success (several are in flight at once; `e2e/flows-latency.spec.ts` guards this). Money and trust are never optimistic.
- Commands never throw into event handlers: they resolve to `undefined` or `false` on failure after reporting it. Call them with `void` or act on the result.
- Match events and ledger entries are append-only, even in mocks. Scores, standings and balances are computed by projection functions in `@repo/domain`, never stored as mutable values.
- Code, schemas and API fields are in English, using the glossary in `docs/architecture.md`.
- User-facing text lives in `@repo/i18n` as ICU messages; message ids are type-checked. No literal text in JSX or in text props (`label`, `title`, `description`, `hint`, `error`, `kicker`, `valueText`); dev-only routes under `routes/catalog` and `routes/dev` are exempt. Punctuation between translated pieces comes from `@/lib/punctuation`.
- Screens use semantic design tokens only. Lint rejects raw colours, Tailwind palette classes (`bg-red-500`, `text-white`), arbitrary values (`mt-[13px]`) and inline `style`.
- Tokens are edited in `packages/design-tokens/tokens/tokens.json` (DTCG format). `tokens.css` is generated and committed; a test fails if it is stale or if a theme's contrast drops below AA (AAA on court themes).
- Two registers (see the spec's design system): a calm base register for operating, and a celebration register (dark surfaces, volt accent, stencil and teletext type) only for scoreboard, recaps, achievements, rankings and polls. Never volt, tilt or playful type near money, trust, safety, minors or moderation.
- A control's accessible name must contain its visible text: add hidden text inside it instead of an `aria-label` that replaces what is shown.
- A screen computes `useGroupInsights` once and passes the result down; it is not recomputed per component.
- Every file in `apps/web/src/components/ui` is registered in the catalog (`routes/catalog/-index/registry.tsx`) under its file name, with all its states; a test fails otherwise.
- Money is integer centavos (`Centavos` from `@repo/domain`). Never floats.
- `@repo/mocks` storage and auth are deliberately crude and are not a reference for the backend.
- The product name appears only in `@repo/i18n` (`app.name`). Packages and identifiers stay neutral.

## Lint configuration

In ESLint flat config, a later block that sets the same rule replaces the earlier options for matching files. Keep exactly one entry per rule per file set in `eslint.config.js`, and prove any new ban by linting a sample violation.

## Known limits

- TypeScript stays on 6.0 until `typescript-eslint` supports 7.
- Visual baselines are recorded on Windows only. CI (Linux) runs the browser tests without comparing screenshots.
- UI primitives in `src/components/ui` are hand-written on Base UI following shadcn's structure; the shadcn CLI has not been run.
- Screens are a phone-width column; tablet and desktop layouts are not designed.
- Every new screen must be added to `apps/web/src/lib/screens.ts`, or the route-walk test does not cover it.
