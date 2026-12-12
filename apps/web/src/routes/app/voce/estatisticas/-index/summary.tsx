import {
  occasionKey,
  pointsRate,
  recordRate,
  resultPoints,
  type GroupId,
  type GroupStats,
  type PlayerHistoryDay,
  type PlayerId,
  type PlayerStats,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { StageCard } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { GroupMark } from '../../../-shared/group-mark'
import { ResultRecord } from '../../../-shared/result-disc'
import { useOpenSide } from '../../../-shared/player-peek'
import { Section } from '../../../-shared/screen'
import { DayClock, DayClocksProvider, useDayClocks } from '../../../-shared/stats/day-clocks'
import { DaysPanel } from '../../../-shared/stats/days-panel'
import { GamesPanel } from '../../../-shared/stats/games-panel'
import { RecentMatches } from '../../../-shared/stats/match-history'
import { useMetricFormat } from '../../../-shared/stats/metric-format'
import { metrics, type MetricId } from '../../../-shared/stats/metrics'
import { type ClosedDays } from '../../../-shared/stats/occasion'
import { type DayRange } from '../../../-shared/stats/overview'
import { PlayerDays } from '../../../-shared/stats/player-days'
import { PointsHelp, usePointsText } from '../../../-shared/stats/points'
import { type CareerGroup } from '../../-shared/use-career'

type Tile = { id: string; label: string; value: string; note: ReactNode }

/**
 * What is made of goals opens the games they scored in. Never a ranking: this
 * page crosses groups, and places are a group's.
 */
const scoredTiles: ReadonlySet<string> = new Set([
  'goals',
  'hatTricks',
  'goalsPerGame',
  'minutesPerGoal',
])

type GroupShare = {
  key: string
  group: CareerGroup | undefined
  days: number
  games: number
  won: number
  drawn: number
  lost: number
  goals: number
  assists: number
}

function sharesOf(
  days: readonly PlayerHistoryDay[],
  groups: ReadonlyMap<GroupId, CareerGroup>,
): GroupShare[] {
  const shares = new Map<string, GroupShare>()
  for (const day of days) {
    const groupId = day.session?.groupId ?? day.competition?.groupId
    const key = groupId ?? ''
    let share = shares.get(key)
    if (!share) {
      share = {
        key,
        group: groupId === undefined ? undefined : groups.get(groupId),
        days: 0,
        games: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goals: 0,
        assists: 0,
      }
      shares.set(key, share)
    }
    share.days += 1
    share.games += day.totals.games
    share.won += day.totals.won
    share.drawn += day.totals.drawn
    share.lost += day.totals.lost
    share.goals += day.totals.goals
    share.assists += day.totals.assists
  }
  return [...shares.values()].sort((a, b) => b.days - a.days || a.key.localeCompare(b.key))
}

/**
 * No places and no partners: those are relative to one group, and each
 * group's card leads to them.
 */
export function Summary({
  name,
  kicker,
  stats,
  row,
  days,
  playerId,
  groups,
  memberOf,
  closed,
  closedDays,
  byGroup,
  range,
  onSeeGames,
}: {
  name: string
  kicker: string
  stats: GroupStats
  row: PlayerStats
  days: readonly PlayerHistoryDay[]
  playerId: PlayerId
  groups: ReadonlyMap<GroupId, CareerGroup>
  /** The groups whose own statistics the person may open. */
  memberOf: ReadonlySet<GroupId>
  /** The groups they are not in now: their days lead nowhere. */
  closed: ReadonlySet<GroupId>
  /** The days of those groups: shown, never opened. */
  closedDays: ClosedDays
  /** Not when one group is picked. */
  byGroup: boolean
  range: DayRange
  onSeeGames: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const formatValue = useMetricFormat()
  const shares = useMemo(() => sharesOf(days, groups), [days, groups])
  const openSide = useOpenSide()
  const pointsText = usePointsText()
  /* A side panel mounts apart from the page: it is given the days' clocks again. */
  const clocks = useDayClocks()

  function openerOf(tile: Tile): (() => void) | undefined {
    if (openSide === undefined) return undefined
    if (tile.id === 'days') {
      if (row.days === 0) return undefined
      const mine = stats.days.filter((day) => row.occasions.has(occasionKey(day.occasion)))
      return () => {
        openSide('career-days', (close) => (
          <DayClocksProvider value={clocks}>
            <DaysPanel
              days={mine}
              title={tile.label}
              periodLabel={kicker}
              closedDays={closedDays}
              onClose={close}
            />
          </DayClocksProvider>
        ))
      }
    }
    if (row.games === 0) return undefined
    return () => {
      openSide(`career-games-${tile.id}`, (close) => (
        <DayClocksProvider value={clocks}>
          <GamesPanel
            title={tile.label}
            kicker={kicker}
            days={days}
            groups={byGroup ? groups : undefined}
            closed={closed}
            filter={
              scoredTiles.has(tile.id) ? 'scored' : tile.id === 'assists' ? 'assisted' : 'all'
            }
            onClose={close}
          />
        </DayClocksProvider>
      ))
    }
  }

  const rate = pointsRate(row)
  function perGame(count: number): ReactNode {
    return row.games === 0
      ? ''
      : intl.formatMessage(
          { id: 'career.tile.perGame' },
          { value: format.average(count / row.games) },
        )
  }
  function metricTile(id: MetricId, note: ReactNode = ''): Tile {
    const metric = metrics[id]
    return {
      id,
      label: intl.formatMessage({ id: metric.label }),
      value: formatValue(metric, metric.value(row)),
      note,
    }
  }
  const tiles: Tile[] = [
    {
      id: 'games',
      label: intl.formatMessage({ id: 'stats.metric.games' }),
      value: intl.formatNumber(row.games),
      note:
        row.games === 0 ? (
          intl.formatMessage({ id: 'career.tile.noGames' })
        ) : (
          <ResultRecord record={row} />
        ),
    },
    {
      id: 'pointsRate',
      label: intl.formatMessage({ id: 'stats.metric.pointsRate' }),
      value: rate === null ? unknownValue : format.percent(rate),
      note: row.games === 0 ? '' : pointsText(row),
    },
    {
      id: 'goals',
      label: intl.formatMessage({ id: 'stats.tile.goals' }),
      value: intl.formatNumber(row.goals),
      note: perGame(row.goalsInGames),
    },
    {
      id: 'assists',
      label: intl.formatMessage({ id: 'stats.tile.assists' }),
      value: intl.formatNumber(row.assists),
      note: perGame(row.assists),
    },
    {
      id: 'days',
      label: intl.formatMessage({ id: 'stats.tile.days' }),
      value: intl.formatNumber(row.days),
      note: intl.formatMessage(
        { id: 'career.tile.days' },
        { sessions: row.sessions, competitions: row.competitions },
      ),
    },
    {
      id: 'bestRun',
      label: intl.formatMessage({ id: 'stats.me.run.label' }),
      value: intl.formatNumber(row.bestRun),
      note: intl.formatMessage({ id: 'career.tile.run' }),
    },
    metricTile(
      'minutes',
      row.timedGames === 0
        ? intl.formatMessage({ id: 'career.tile.untimed' })
        : intl.formatMessage({ id: 'career.tile.timed' }, { count: row.timedGames }),
    ),
    metricTile('minutesPerGoal'),
    metricTile('minutesPerContribution'),
    metricTile('hatTricks'),
    {
      id: 'crowns',
      label: intl.formatMessage({ id: 'profile.stats.bestPlayer' }),
      value: intl.formatNumber(row.crowns),
      note: '',
    },
    metricTile('goalsPerGame'),
  ]

  return (
    <div className="@container/summary flex flex-col gap-6" data-testid="career-summary">
      {/* The last games stand as tall as the numbers beside them and list what fits. */}
      <div className="flex flex-col gap-6 @4xl:flex-row">
        <StageCard className="@container flex min-w-0 flex-1 flex-col gap-4">
          <p className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
            {kicker}
          </p>
          <h2 className="font-stencil text-5xl leading-none break-words uppercase">{name}</h2>
          <ul className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @5xl:grid-cols-6">
            {tiles.map((tile) => {
              const open = openerOf(tile)
              const body = (
                <>
                  <span className="truncate font-teletext text-base tracking-wider text-on-stage-muted uppercase">
                    {tile.label}
                  </span>
                  <span className="font-stencil text-4xl leading-none text-volt tabular-nums">
                    {tile.value}
                  </span>
                  <span className="text-sm text-on-stage empty:hidden">{tile.note}</span>
                </>
              )
              const tileClass =
                'flex w-full min-w-0 flex-col gap-1 rounded-xl border border-stage-line p-3 text-left'
              return (
                <li
                  key={tile.id}
                  className="flex min-w-0 flex-col gap-1"
                  data-testid={`career-tile-${tile.id}`}
                >
                  {open === undefined ? (
                    <div className={tileClass}>{body}</div>
                  ) : (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={open}
                      data-testid={`career-tile-${tile.id}-open`}
                      className={cn(
                        tileClass,
                        'hover:border-volt focus-visible:outline-2 focus-visible:outline-volt',
                      )}
                    >
                      {body}
                    </button>
                  )}
                  {/* Right under the percentage, to say what it is of. */}
                  {tile.id === 'pointsRate' ? (
                    <PointsHelp record={row} tone="stage" testId="career-points-help" short />
                  ) : null}
                </li>
              )
            })}
          </ul>
        </StageCard>
        <div className="@4xl:w-80 @4xl:shrink-0 @6xl:w-96">
          <RecentMatches days={days} closed={closed} onSeeAll={onSeeGames} fill />
        </div>
      </div>

      {byGroup && shares.length > 0 ? (
        <Section
          title={intl.formatMessage({ id: 'career.byGroup.title' })}
          help={intl.formatMessage({ id: 'career.byGroup.hint' })}
        >
          <ul className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @6xl:grid-cols-3">
            {shares.map((share) => (
              <li key={share.key} className="flex min-w-0">
                <ShareCard
                  share={share}
                  open={share.group !== undefined && memberOf.has(share.group.id)}
                />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <PlayerDays stats={stats} playerId={playerId} range={range} closedDays={closedDays} />
    </div>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="font-display text-3xl leading-none tabular-nums">{value}</span>
      <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
        {label}
      </span>
    </span>
  )
}

/** How the person stands with a group they are not in now: left (when, if known), or a guest. */
function OutsideNote({ outside }: { outside: NonNullable<CareerGroup['outside']> }) {
  const format = useFormat()
  const left = outside.left
  if (left === undefined) return <FormattedMessage id="career.byGroup.guest" />
  if (left.leftAt === undefined) return <FormattedMessage id="career.byGroup.leftUndated" />
  return <FormattedMessage id="career.byGroup.left" values={{ date: format.date(left.leftAt) }} />
}

function ShareCard({ share, open }: { share: GroupShare; open: boolean }) {
  const intl = useIntl()
  const format = useFormat()
  const { group } = share
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-3">
        {group === undefined ? null : <GroupMark group={group} size="sm" zoomable={!open} />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-semibold">
            {group?.name ?? intl.formatMessage({ id: 'career.byGroup.other' })}
          </span>
          <span className="text-sm text-text-muted">
            <FormattedMessage id="career.byGroup.days" values={{ count: share.days }} />
          </span>
          {group?.outside === undefined ? null : (
            <span className="text-sm text-text-muted" data-testid="career-share-outside">
              {/* The day they left, on that group's clock. */}
              <DayClock groupId={group.id}>
                <OutsideNote outside={group.outside} />
              </DayClock>
            </span>
          )}
        </span>
        {open ? (
          <>
            <span className="sr-only">
              <FormattedMessage id="career.byGroup.open" />
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
          </>
        ) : null}
      </span>
      {/* Four across only where every label fits whole; else two by two. */}
      <span className="grid grid-cols-2 gap-3 @md:grid-cols-4">
        <Figure
          label={intl.formatMessage({ id: 'home.mine.games' })}
          value={intl.formatNumber(share.games)}
        />
        <Figure
          label={intl.formatMessage({ id: 'home.mine.goals' })}
          value={intl.formatNumber(share.goals)}
        />
        <Figure
          label={intl.formatMessage({ id: 'home.mine.assists' })}
          value={intl.formatNumber(share.assists)}
        />
        <Figure
          label={intl.formatMessage({ id: 'home.mine.rate' })}
          value={
            share.games === 0
              ? unknownValue
              : format.percent(
                  recordRate({
                    games: share.games,
                    points: share.won * resultPoints.won + share.drawn * resultPoints.drawn,
                  }),
                )
          }
        />
      </span>
      {share.games === 0 ? null : <ResultRecord record={share} />}
    </>
  )
  const cardClass =
    '@container flex min-w-0 flex-1 flex-col gap-3 rounded-2xl border border-border p-4'
  if (!open || group === undefined) {
    return (
      <span className={cardClass} data-testid="career-share">
        {body}
      </span>
    )
  }
  return (
    <Link
      to="/app/grupo/$groupId/jogadores"
      params={{ groupId: group.id }}
      search={{ aba: 'voce' }}
      data-testid="career-share"
      className={cn(
        cardClass,
        'hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action',
      )}
    >
      {body}
    </Link>
  )
}
