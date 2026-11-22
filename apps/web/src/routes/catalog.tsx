import { createFileRoute, notFound } from '@tanstack/react-router'
import { themeNames, type ThemeName } from '@repo/design-tokens'
import { catalog } from '../catalog/registry'

// Dev-only component catalog, also the fixture for visual-regression tests.
// Available in `vite dev`, or in a build made with VITE_CATALOG=1.
const enabled = import.meta.env.DEV || import.meta.env.VITE_CATALOG === '1'

export const Route = createFileRoute('/catalog')({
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
      <h1 className="text-2xl font-black uppercase">Catalog · {theme}</h1>
      {catalog.map((entry) => (
        <section key={entry.id} data-catalog-entry={entry.id} className="mt-8">
          <h2 className="text-xl font-semibold">{entry.title}</h2>
          <ul className="mt-4 flex flex-wrap gap-6">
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
