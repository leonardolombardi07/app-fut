import { pointsRate, sharedPlaces, type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Flame } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { now, type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { Section } from '../../../-shared/screen'
import { type Period } from '../../../-shared/stats/period'
import { useStats } from '../../../-shared/stats/use-stats'
import { allSources } from '../../../-shared/stats/scope'

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="font-display text-4xl leading-none tabular-nums">{value}</span>
      <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
        {label}
      </span>
    </div>
  )
}

/**
 * The person's own year in the group, peladas and championships together:
 * the four numbers people ask about, a live winning run, and their place in
 * goals. The rows only, so the home never pays for pairs and rivalries.
 */
export function MyNumbers({
  groupId,
  viewerId,
  insights,
}: {
  groupId: GroupId
  viewerId: PlayerId
  insights: GroupInsights
}) {
  const intl = useIntl()
  const format = useFormat()
  const year = new Date(now()).getFullYear()
  const period: Period = useMemo(() => ({ kind: 'year', year }), [year])
  const { stats } = useStats(groupId, insights, period, allSources, 'players')
  const row = stats.players.get(viewerId)
  const place = useMemo(() => {
    if (!row || row.goals === 0) return undefined
    const goals = [...stats.players.values()].map((each) => each.goals).sort((a, b) => b - a)
    const places = sharedPlaces(goals)
    return places[goals.indexOf(row.goals)]
  }, [row, stats.players])
  const rate = row === undefined ? null : pointsRate(row)

  return (
    <Section
      title={intl.formatMessage({ id: 'home.mine.title' }, { year })}
      action={
        <Link
          to="/app/grupo/$groupId/estatisticas"
          params={{ groupId }}
          search={{ aba: 'voce' }}
          className="text-sm font-semibold underline underline-offset-4"
          data-testid="my-numbers-open"
        >
          <FormattedMessage id="home.mine.open" />
        </Link>
      }
    >
      <Card className="@container flex flex-col gap-4" data-testid="my-numbers">
        {row === undefined || row.days === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="home.mine.none" />
          </p>
        ) : (
          <>
            {/* Four across only where every label fits whole; else two by two. */}
            <div className="grid grid-cols-2 gap-3 @md:grid-cols-4">
              <Figure
                label={intl.formatMessage({ id: 'home.mine.games' })}
                value={intl.formatNumber(row.games)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.goals' })}
                value={intl.formatNumber(row.goals)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.assists' })}
                value={intl.formatNumber(row.assists)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.rate' })}
                value={rate === null ? unknownValue : format.percent(rate)}
              />
            </div>
            {row.currentRun >= 2 || place !== undefined ? (
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-text-muted">
                {row.currentRun >= 2 ? (
                  <span className="flex items-center gap-1">
                    <Flame aria-hidden="true" className="size-4" />
                    <FormattedMessage id="home.mine.run" values={{ count: row.currentRun }} />
                  </span>
                ) : null}
                {place === undefined ? null : (
                  <FormattedMessage id="home.mine.place" values={{ place }} />
                )}
              </p>
            ) : null}
          </>
        )}
      </Card>
    </Section>
  )
}
