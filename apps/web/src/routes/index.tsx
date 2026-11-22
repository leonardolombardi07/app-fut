import { createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { centavos, splitEvenly } from '@repo/domain'

export const Route = createFileRoute('/')({
  component: Home,
})

// Placeholder screen proving the wiring: domain logic, ICU messages and tokens.
function Home() {
  const intl = useIntl()
  const total = centavos(30000)
  const count = 14
  const [share = total] = splitEvenly(total, count)
  const brl = (value: number) =>
    intl.formatNumber(value / 100, { style: 'currency', currency: 'BRL' })

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-4xl font-black uppercase tracking-tight">
        <FormattedMessage id="home.title" />
      </h1>
      <p className="text-text-muted">
        <FormattedMessage id="home.subtitle" />
      </p>
      <p className="rounded-lg bg-surface-muted p-4">
        <FormattedMessage
          id="home.splitExample"
          values={{ total: brl(total), count, share: brl(share) }}
        />
      </p>
    </main>
  )
}
