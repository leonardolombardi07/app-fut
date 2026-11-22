# Repo rules

Read `docs/architecture.md` before any technical work. It is the source of truth for architecture and wins over the product spec on technical matters.

Progress is tracked in `docs/roadmap.md`; update it in the same commit as the work. The visual reference for the brand is `docs/design-reference/landing-page.html`.

## Commands

- `pnpm install` — install
- `pnpm --filter @repo/web exec playwright install chromium` — once per machine, before the first `pnpm check`
- `pnpm dev` — run the web app on http://localhost:3000 (component catalog at `/catalog?theme=light|dark|court|court-night`)
- `pnpm check` — lint, build, type-check, unit tests and browser tests; must pass before a change is done
- `pnpm --filter @repo/design-tokens generate` — regenerate `tokens.css` after editing `tokens/tokens.json`
- `pnpm --filter @repo/web e2e:update` — re-record visual baselines after an intended visual change; look at the new images before committing them

## Rules

- `@repo/domain` is pure: no framework, database, network or Node imports, and it compiles without DOM or Node globals. Lint and type-check enforce it.
- The UI calls only `@repo/api-client` for data. Never reach around it.
- Code, schemas and API fields are in English, using the glossary in `docs/architecture.md`.
- User-facing text lives in `@repo/i18n` as ICU messages; message ids are type-checked. No literal text in JSX (the dev-only catalog is exempt).
- Screens use semantic design tokens only. Lint rejects raw colours, Tailwind palette classes (`bg-red-500`, `text-white`), arbitrary values (`mt-[13px]`) and inline `style`. Spacing and size scale classes (`mt-4`, `h-11`) are allowed; there is no semantic spacing scale yet.
- Tokens are edited in `packages/design-tokens/tokens/tokens.json` (DTCG format). `tokens.css` is generated and committed; a test fails if it is stale or if a theme's contrast drops below AA (AAA on court themes).
- Every file in `apps/web/src/components` is registered in `apps/web/src/catalog/registry.tsx` under the kebab-case of its file name (`ScoreBoard.tsx` → `score-board`), with all its states; a test fails otherwise. The catalog is snapshot-tested and accessibility-tested in all four themes.
- Money is integer centavos (`Centavos` from `@repo/domain`). Never floats.
- `@repo/mocks` storage and auth are deliberately crude and are not a reference for the backend.
- The product name appears only in `@repo/i18n` (`app.name`). Packages and identifiers stay neutral.

## Lint configuration

In ESLint flat config, a later block that sets the same rule replaces the earlier options for matching files. Keep exactly one entry per rule per file set in `eslint.config.js`, and prove any new ban by linting a sample violation.

## Known limits

- TypeScript stays on 6.0 until `typescript-eslint` supports 7.
- Visual baselines are recorded on Windows only. CI (Linux) runs the browser tests without comparing screenshots.
- shadcn/ui and Base UI are not installed yet; the lint bans were tuned on hand-written components and may need adjusting for generated shadcn code.
