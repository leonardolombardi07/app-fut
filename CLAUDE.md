# Repo rules

Read `docs/architecture.md` before any technical work. It is the source of truth for architecture and wins over the product spec on technical matters.

## Commands

- `pnpm install` — install
- `pnpm dev` — run the web app on http://localhost:3000
- `pnpm check` — lint, build, type-check and test everything; must pass before a change is done

## Rules

- `@repo/domain` is pure: no framework, database, network or Node imports. Lint enforces it.
- The UI calls only `@repo/api-client` for data. Never reach around it.
- Code, schemas and API fields are in English, using the glossary in `docs/architecture.md`.
- User-facing text lives in `@repo/i18n` as ICU messages. No hard-coded strings in components.
- Screens use semantic design tokens only. No raw colours, sizes or spacing values.
- Money is integer centavos (`Centavos` from `@repo/domain`). Never floats.
- `@repo/mocks` storage and auth are deliberately crude and are not a reference for the backend.
- The product name appears only in `@repo/i18n` (`app.name`). Packages and identifiers stay neutral.
- TypeScript stays on 6.0 until `typescript-eslint` supports 7.
