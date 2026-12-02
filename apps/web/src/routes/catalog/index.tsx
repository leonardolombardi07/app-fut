import { themeNames, type ThemeName } from '@repo/design-tokens'
import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { catalog } from './-index/registry'
import { pageHead } from '@/lib/head'

/*
 * Dev-only component catalog, also the fixture for visual-regression tests.
 * Available in `vite dev`, or in a build made with VITE_CATALOG=1.
 */
const enabled = import.meta.env.DEV || import.meta.env.VITE_CATALOG === '1'

export const Route = createFileRoute('/catalog/')({
  head: () => pageHead({ title: 'meta.catalog.title', hidden: true }),
  validateSearch: (search): { theme: ThemeName } => ({
    theme: themeNames.find((name) => name === search.theme) ?? 'light',
  }),
  beforeLoad: () => {
    if (!enabled) throw notFound()
  },
  component: Catalog,
})

function Catalog() {
  const { theme } = Route.useSearch()

  return (
    <main data-theme={theme} className="min-h-dvh bg-surface p-6 text-text">
      <h1 className="font-display text-4xl uppercase">Catalog - {theme}</h1>
      <nav aria-label="Theme" className="mt-2 flex gap-4 text-sm">
        {themeNames.map((name) => (
          <Link key={name} to="/catalog" search={{ theme: name }} className="underline">
            {name}
          </Link>
        ))}
      </nav>
      {catalog.map((entry) => (
        <section key={entry.id} data-catalog-entry={entry.id} className="mt-8 bg-surface p-2">
          <h2 className="text-xl font-semibold">{entry.title}</h2>
          <ul className="mt-4 flex flex-wrap items-start gap-6">
            {entry.states.map((state) => (
              <li key={state.name} data-catalog-state={state.name} className="flex flex-col gap-2">
                <span className="text-sm text-text-muted">{state.name}</span>
                {state.render()}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
