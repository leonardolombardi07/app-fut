import { CompetitionId } from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { CompetitionView } from '@/lib/competition/competition-view'
import { DataGate, useCompetition } from '@/lib/data'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { dot } from '@/lib/punctuation'

/*
 * Public championship page: table, fixtures and scorers, shareable by link.
 * Client-rendered in the mock phase; server-rendered and indexed once the API exists.
 */
export const Route = createFileRoute('/c/$competitionId/')({
  ssr: false,
  params: { parse: (raw) => ({ competitionId: CompetitionId.parse(raw.competitionId) }) },
  component: GatedCompetition,
})

function GatedCompetition() {
  return (
    <DataGate>
      <PublicCompetition />
    </DataGate>
  )
}

function PublicCompetition() {
  const intl = useIntl()
  const { competitionId } = Route.useParams()
  const competition = useCompetition(competitionId)

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 px-5 py-8">
      {competition ? (
        <>
          <header>
            <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id="competition.public.kicker" />
              {dot}
              <FormattedMessage id={`competitions.template.${competition.template}`} />
            </p>
            <h1 className="mt-1 font-display text-6xl leading-none uppercase">
              {competition.name}
            </h1>
          </header>
          <CompetitionView competition={competition} manage={false} />
          <Button
            variant="secondary"
            data-testid="public-share"
            onClick={() => {
              void shareOrCopy({
                url: absoluteUrl(`/c/${competition.id}`),
                text: competition.name,
              })
            }}
          >
            <FormattedMessage id="competition.public.share" />
          </Button>
        </>
      ) : (
        <EmptyState title={intl.formatMessage({ id: 'competition.missing' })} />
      )}
      <p className="mt-auto pt-6 text-center text-xs text-text-muted">
        <FormattedMessage id="competition.public.footer" />
      </p>
    </main>
  )
}
