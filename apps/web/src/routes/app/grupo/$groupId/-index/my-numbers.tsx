import { pointsRate, sharedPlaces, type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Flame } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { useNow } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { calendarDateIn, useClockZone } from '@/lib/local-time'
import { unknownValue } from '@/lib/punctuation'
import { useOpenSide } from '../../../-shared/player-peek'
import { Section } from '../../../-shared/screen'
import { homeSections } from '../../../-shared/home-sections'
import { GamesPanel } from '../../../-shared/stats/games-panel'
import { type HistoryFilter } from '../../../-shared/stats/match-history'
import { type Period } from '../../../-shared/stats/period'
import { useStats } from '../../../-shared/stats/use-stats'
import { allSources } from '../../../-shared/stats/scope'
import { RetrospectiveCard } from './retrospective-card'

function Figure({ label, value, onOpen }: { label: string; value: string; onOpen?: () => void }) {
  const body = (
    <>
      <span className="font-display text-4xl leading-none tabular-nums">{value}</span>
      <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
        {label}
      </span>
    </>
  )
  if (onOpen === undefined) return <div className="flex min-w-0 flex-col">{body}</div>
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="-m-2 flex min-h-11 min-w-0 flex-col rounded-xl p-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
    >
      {body}
    </button>
  )
}

/** The year `MyNumbers` counts, for what asks its numbers ahead (`useAskHomeAhead`). */
export function useMyNumbersPeriod(): Extract<Period, { kind: 'year' }> {
  const year = calendarDateIn(useNow(), useClockZone()).getFullYear()
  return useMemo(() => ({ kind: 'year', year }), [year])
}

/** The rows only, so the home never pays for pairs and rivalries. */
export function MyNumbers({ groupId, viewerId }: { groupId: GroupId; viewerId: PlayerId }) {
  const intl = useIntl()
  const format = useFormat()
  const period = useMyNumbersPeriod()
  const { year } = period
  /* Their own games come with the rows: each number opens them. */
  const { stats, history } = useStats(groupId, period, allSources, 'players', viewerId)
  const row = stats.players.get(viewerId)
  const place = useMemo(() => {
    if (!row || row.goals === 0) return undefined
    const goals = [...stats.players.values()].map((each) => each.goals).sort((a, b) => b - a)
    const places = sharedPlaces(goals)
    return places[goals.indexOf(row.goals)]
  }, [row, stats.players])
  const rate = row === undefined ? null : pointsRate(row)
  const openSide = useOpenSide()

  /** Each number opens the games it counts beside the screen: the viewer's own, nobody else's. */
  function openGames(
    key: 'games' | 'goals' | 'assists' | 'rate',
    filter: HistoryFilter,
    testId: string,
  ): { onOpen: () => void } | Record<string, never> {
    if (openSide === undefined || row === undefined || row.games === 0 || history === undefined) {
      return {}
    }
    const label = intl.formatMessage({ id: `home.mine.${key}` })
    return {
      onOpen: () => {
        openSide(`${testId}-${key}`, (close) => (
          <GamesPanel
            title={label}
            kicker={String(year)}
            days={history}
            filter={filter}
            onClose={close}
          />
        ))
      },
    }
  }

  return (
    <Section
      id={homeSections.mine}
      title={intl.formatMessage({ id: 'home.mine.title' }, { year })}
      action={
        <Link
          to="/app/grupo/$groupId/jogadores"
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
                {...openGames('games', 'all', 'my-numbers')}
                value={intl.formatNumber(row.games)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.goals' })}
                {...openGames('goals', 'scored', 'my-numbers')}
                value={intl.formatNumber(row.goals)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.assists' })}
                {...openGames('assists', 'assisted', 'my-numbers')}
                value={intl.formatNumber(row.assists)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.rate' })}
                {...openGames('rate', 'all', 'my-numbers')}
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
      <RetrospectiveCard
        groupId={groupId}
        viewerId={viewerId}
        year={year}
        played={row !== undefined && row.days > 0}
      />
    </Section>
  )
}
