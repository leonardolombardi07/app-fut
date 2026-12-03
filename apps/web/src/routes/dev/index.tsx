import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { DataGate, resetMockData, setPersona } from '@/lib/data'
/* Not the barrel: `beforeLoad` runs with the app's first script. */
import { prototypeEnabled } from '@/lib/data/prototype'
import { MacacosLogin, PersonaPicker } from '@/lib/mock-login'
import { screenGroups } from '@/lib/screens'
import { pageHead } from '@/lib/head'

/*
 * Screen index of the prototype: pick who to act as, walk every screen, reset
 * the data. Dev-only tooling; screen titles here are exempt from the i18n rule.
 */
export const Route = createFileRoute('/dev/')({
  head: () => pageHead({ title: 'meta.dev.title', hidden: true }),
  ssr: false,
  beforeLoad: () => {
    if (!prototypeEnabled) throw notFound()
  },
  component: DevIndex,
})

function DevIndex() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 py-8">
      <header>
        <h1 className="font-display text-5xl leading-none uppercase">
          <FormattedMessage id="dev.title" />
        </h1>
        <p className="mt-2 text-sm text-text-muted">
          <FormattedMessage id="dev.intro" />
        </p>
      </header>

      <section className="flex flex-col gap-2">
        <h2
          id="dev-persona"
          className="text-sm font-semibold tracking-wide text-text-muted uppercase"
        >
          <FormattedMessage id="dev.persona" />
        </h2>
        <PersonaPicker labelledBy="dev-persona" />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="dev.macacos.title" />
        </h2>
        {/* Only this part needs the data: the rest stays usable, reset included, if it fails. */}
        <DataGate>
          <MacacosLogin />
        </DataGate>
      </section>

      {screenGroups.map((group) => (
        <section key={group.slice} className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            {group.slice}
          </h2>
          <ul className="divide-y divide-border">
            {group.screens.map((screen) => (
              <li key={`${screen.path}-${screen.persona}`}>
                <a
                  href={screen.path}
                  data-testid="dev-screen"
                  onClick={() => {
                    if (screen.public !== true) setPersona(screen.persona)
                  }}
                  className="flex min-h-12 items-center justify-between gap-3 py-2"
                >
                  <span className="font-semibold">{screen.title}</span>
                  <span className="shrink-0 text-xs text-text-muted">
                    {screen.public === true ? 'public' : screen.persona}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="flex flex-col gap-2">
        <Link
          to="/catalog"
          search={{ theme: 'light' }}
          className={buttonClass({ variant: 'secondary' })}
        >
          <FormattedMessage id="dev.catalog" />
        </Link>
        <Button variant="danger" onClick={resetMockData} data-testid="dev-reset">
          <FormattedMessage id="dev.reset" />
        </Button>
      </div>
    </main>
  )
}
