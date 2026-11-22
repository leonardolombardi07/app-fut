# Roadmap

The single place where progress is tracked. Update it in the same commit as the work. Decisions and their reasoning live in [architecture.md](architecture.md); this file only says what is done and what is next.

Build order (architecture.md section 2): whole-product UI on web against mocks → backend → native app.

## 1. Foundation

- [x] Monorepo: pnpm workspaces, Turborepo, strict TypeScript
- [x] Web app running (TanStack Start, Tailwind v4, react-intl, pt-BR)
- [x] Domain purity enforced by lint and type-check
- [x] Token pipeline: DTCG JSON → generated CSS, four themes, contrast tests
- [x] Lint bans: raw colours, palette classes, arbitrary values, inline style, literal JSX text
- [x] Type-checked message ids
- [x] Component catalog with visual and accessibility tests in four themes
- [x] CI workflow file
- [ ] shadcn/ui on Base UI installed; lint bans re-tuned on its generated code
- [ ] Mock Service Worker and the mock store (browser and Node forms)
- [ ] TanStack DB collections
- [ ] First contract: Zod schemas → OpenAPI → generated `@repo/api-client`
- [ ] Contract test harness running against the mock
- [ ] Semantic spacing and type scales in tokens; final display typefaces
- [ ] GitHub remote; CI run for the first time
- [ ] Linux visual baselines, so CI compares screenshots
- [ ] Vercel project with preview deployments (build target untested)

## 2. Navigable skeleton

Every route of all six slices as a rough screen with seeded mock data.

- [ ] Screen map agreed (list of routes per slice and per role)
- [ ] App shell and navigation
- [ ] "Act as" role switcher (organizer, player, guest, goalkeeper) and seed scenarios
- [ ] Screen index page for review
- [ ] Slice 1 screens: group, invite link → confirm, AI import, sessions, roster, entry policies
- [ ] Slice 2 screens: session-day board, ledger
- [ ] Slice 3 screens: ratings, stats, profiles, polls
- [ ] Slice 4 screens: Pix collection, reminders, payment policies
- [ ] Slice 5 screens: championships
- [ ] Slice 6 screens: trust layer, cross-group discovery

## 3. Depth, slice by slice

For each slice: real domain logic, contract, mock handlers, contract tests, all component states, polish.

- [ ] Slice 1
- [ ] Slice 2
- [ ] Slice 3
- [ ] Slice 4
- [ ] Slice 5
- [ ] Slice 6

## 4. Backend

Not started. Built from the contract, `@repo/domain`, the contract tests and architecture.md.

## 5. Native app

Not started. Preceded by the throwaway Expo spike on a low-end Android phone.

## Outside the code

- [ ] Ask Asaas: individual subaccount holders, split on Pix, fees, lifting the evaluation limits
- [ ] Legal consultation (see the spec's pre-code checklist), including the no-custody question
- [ ] Verify the items marked Unverified in architecture.md
- [ ] Reconcile the spec's build-plan and pre-code-checklist sections with the build order above
