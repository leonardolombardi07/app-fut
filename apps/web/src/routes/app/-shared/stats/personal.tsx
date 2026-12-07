import {
  displayName,
  nextMilestone,
  playerStory,
  pointsRate,
  recordRate,
  resultPoints,
  occasionKey,
  type GroupStats,
  type Player,
  type PlayerId,
  type StoryRecord,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card, StageCard } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'
import { useOpenSide } from '../player-peek'
import { countsOf, ResultRecord, type ResultCounts } from '../result-disc'
import {
  HighlightCard,
  playerSubject,
  subjectName,
  textSubject,
  type CardFact,
  type CardOrigin,
  type CardSubject,
} from './highlight-card'
import { DaysPanel } from './days-panel'
import { useMetricFormat } from './metric-format'
import { metrics, qualifies, rank, type MetricId } from './metrics'
import { startOf } from './occasion'
import { type DayRange } from './overview'
import { PlayerDays } from './player-days'
import { PointsHelp, pointsOf, usePointsText, type PointsNote } from './points'
import { PosterShare, posterFace } from './poster-share'
import { type OpenRanking } from './ranking-panel'
import { type Board } from './use-boards'

/*
 * The period from one player's side: their numbers with their place in the
 * group, who they win with and lose to, and the round numbers coming up. The
 * rankings name the winners; this is the tab everybody else has something in.
 */

/** `note` is the text a poster prints; on screen a record shows as discs instead. */
type Tile = { id: string; label: string; value: string; note: string; record?: ResultCounts }

/** The ranking each of the viewer's numbers is a place in; days open the viewer's days instead. */
const tileRanking: Partial<Record<string, MetricId>> = {
  games: 'games',
  pointsRate: 'pointsRate',
  goals: 'goals',
  assists: 'assists',
  bestRun: 'bestRun',
  goalsPerGame: 'goalsPerGame',
  minutes: 'minutes',
  minutesPerGoal: 'minutesPerGoal',
  minutesPerAssist: 'minutesPerAssist',
  minutesPerContribution: 'minutesPerContribution',
  hatTricks: 'hatTricks',
}

/**
 * The Destaques board each of the viewer's cards is their line of: their
 * partners among the duos, their rivals among the dominations, their passes
 * among the links. "Closest" and the trio have none: duos and trios are
 * ranked by results, not by games together, so the list would contradict the card.
 */
const factBoard: Partial<Record<string, string>> = {
  'me-partner': 'combo-2',
  'me-nemesis': 'executioner',
  'me-victim': 'executioner',
  'me-feeder': 'link',
  'me-target': 'link',
  'me-charm': 'charm',
}

/** Equal partners or rivals named on one card before the rest are counted. */
const named = 3

const markKinds = ['goals', 'games', 'days'] as const

export function Personal({
  stats,
  allTime,
  players,
  playerId,
  minGames,
  boards,
  origin,
  range,
  recent,
  onOpenRanking,
  own = true,
}: {
  stats: GroupStats
  /**
   * The whole history, for the marks coming up: they do not restart with the
   * period. One pelada or championship has none to give, so its marks are left out.
   */
  allTime?: Pick<GroupStats, 'players'> | undefined
  players: ReadonlyMap<PlayerId, Player>
  playerId: PlayerId
  minGames: number
  /** The highlights' rankings, so a place here is the place there. */
  boards: readonly Board[]
  origin: CardOrigin
  /** The period's calendar, for the player's days; one pelada has no days to lay out. */
  range: DayRange | undefined
  /** Set beside the numbers where there is room, as tall as they are: the last games. */
  recent?: ReactNode
  /** Opens a ranking in the screen's column; without it the numbers open only the days. */
  onOpenRanking?: (ranking: OpenRanking) => void
  /** The viewer's own numbers, said to them; else another player's, said by name. */
  own?: boolean
}) {
  const openSide = useOpenSide()
  const intl = useIntl()
  const format = useFormat()
  const formatValue = useMetricFormat()
  const pointsText = usePointsText()
  const row = stats.players.get(playerId)
  const story = useMemo(() => playerStory(stats, playerId, minGames), [stats, playerId, minGames])
  const player = players.get(playerId)
  const name = player ? displayName(player) : ''

  if (!row) {
    return (
      <EmptyState
        title={
          own
            ? intl.formatMessage({ id: 'stats.me.empty' })
            : intl.formatMessage({ id: 'stats.me.empty.of' }, { name })
        }
        description={intl.formatMessage({
          id: own ? 'stats.me.empty.hint' : 'stats.me.empty.of.hint',
        })}
      />
    )
  }
  const ownRow = row

  function nameOf(id: PlayerId): string {
    const other = players.get(id)
    return other ? displayName(other) : ''
  }
  /** The place in the same ranking the Rankings tab shows, or why there is none. */
  function placeIn(metricId: MetricId): string {
    const metric = metrics[metricId]
    const entry = rank(stats.players.values(), metric, minGames, (other) =>
      nameOf(other.playerId),
    ).find((ranked) => ranked.row.playerId === playerId)
    if (entry) return intl.formatMessage({ id: 'stats.me.place' }, { place: entry.place })
    return !qualifies(metric, ownRow, minGames)
      ? intl.formatMessage({ id: 'stats.me.fewGames' }, { count: minGames })
      : ''
  }

  const rate = pointsRate(row)
  const tiles: Tile[] = [
    {
      id: 'games',
      label: intl.formatMessage({ id: 'stats.metric.games' }),
      value: intl.formatNumber(row.games),
      note:
        row.games === 0
          ? intl.formatMessage({ id: 'stats.me.noGames' })
          : intl.formatMessage(
              { id: 'stats.highlight.record' },
              { won: row.won, drawn: row.drawn, lost: row.lost },
            ),
      ...(row.games === 0 ? {} : { record: countsOf(row) }),
    },
    {
      id: 'pointsRate',
      label: intl.formatMessage({ id: 'stats.metric.pointsRate' }),
      value: rate === null ? unknownValue : format.percent(rate),
      /* What the percentage is of, said in points: it was read as a mystery. */
      note: [row.games === 0 ? '' : pointsText(row), placeIn('pointsRate')]
        .filter((part) => part !== '')
        .join(dot),
    },
    {
      id: 'goals',
      label: intl.formatMessage({ id: 'stats.tile.goals' }),
      value: intl.formatNumber(row.goals),
      note: placeIn('goals'),
    },
    {
      id: 'assists',
      label: intl.formatMessage({ id: 'stats.tile.assists' }),
      value: intl.formatNumber(row.assists),
      note: placeIn('assists'),
    },
    {
      id: 'days',
      label: intl.formatMessage({ id: 'stats.tile.days' }),
      value: intl.formatNumber(row.days),
      note: intl.formatMessage({ id: 'stats.me.days' }, { total: stats.totals.days }),
    },
    {
      id: 'bestRun',
      label: intl.formatMessage({ id: 'stats.me.run.label' }),
      value: intl.formatNumber(row.bestRun),
      note: intl.formatMessage({ id: 'stats.me.run' }),
    },
    ...(
      [
        'goalsPerGame',
        'minutes',
        'minutesPerGoal',
        'minutesPerAssist',
        'minutesPerContribution',
        'hatTricks',
      ] as const
    ).map((id) => ({
      id,
      label: intl.formatMessage({ id: metrics[id].label }),
      value: formatValue(metrics[id], metrics[id].value(row)),
      note: placeIn(id),
    })),
  ]

  const facts: CardFact[] = []
  function add(
    id: string,
    title: MessageKey,
    shareTitle: MessageKey,
    subjects: readonly CardSubject[],
    value: string,
    detail: string,
    total: number,
    record?: ResultCounts,
    points?: PointsNote,
  ): void {
    facts.push({
      id: `me-${id}`,
      title: own
        ? intl.formatMessage({ id: title })
        : intl.formatMessage({ id: shareTitle }, { name }),
      shareTitle: intl.formatMessage({ id: shareTitle }, { name }),
      subjects,
      value,
      detail,
      ...(record === undefined ? {} : { record }),
      ...(points === undefined ? {} : { points }),
      tied: total - subjects.length,
    })
  }
  function person(id: PlayerId): CardSubject {
    return playerSubject(players, id, nameOf(id))
  }
  function people(rows: readonly StoryRecord[]): CardSubject[] {
    return rows.slice(0, named).map((other) => person(other.playerId))
  }
  const [partner] = story.bestPartners
  if (partner) {
    add(
      'partner',
      'stats.me.partner',
      'stats.me.partner.of',
      people(story.bestPartners),
      format.percent(
        recordRate({
          games: partner.games,
          points: partner.won * resultPoints.won + partner.drawn,
        }),
      ),
      [
        intl.formatMessage({ id: 'stats.highlight.together' }, { count: partner.games }),
        pointsText(partner),
      ].join(dot),
      story.bestPartners.length,
      countsOf(partner),
      { kind: 'rate' },
    )
  }
  const [closest] = story.closestPartners
  if (closest) {
    add(
      'closest',
      'stats.me.closest',
      'stats.me.closest.of',
      people(story.closestPartners),
      intl.formatMessage({ id: 'stats.highlight.gamesShort' }, { count: closest.games }),
      '',
      story.closestPartners.length,
      story.closestPartners.length === 1 ? countsOf(closest) : undefined,
    )
  }
  const [trio] = story.closestTrios
  if (trio) {
    add(
      'trio',
      'stats.me.trio',
      'stats.me.trio.of',
      trio.playerIds.map(person),
      intl.formatMessage({ id: 'stats.highlight.gamesShort' }, { count: trio.games }),
      intl.formatMessage(
        { id: 'stats.me.trio.detail' },
        {
          points: pointsText(trio),
          rate: format.percent(recordRate({ games: trio.games, points: pointsOf(trio).points })),
        },
      ),
      /* Equal trios are not "and more people": the card names one trio. */
      trio.playerIds.length,
      countsOf(trio),
      { kind: 'rate' },
    )
  }
  const [nemesis] = story.nemeses
  if (nemesis) {
    add(
      'nemesis',
      'stats.me.nemesis',
      'stats.me.nemesis.of',
      people(story.nemeses),
      intl.formatMessage({ id: 'stats.highlight.score' }, { won: nemesis.lost, lost: nemesis.won }),
      intl.formatMessage(
        { id: own ? 'stats.me.nemesis.detail' : 'stats.me.nemesis.of.detail' },
        { wins: nemesis.lost, games: nemesis.games },
      ),
      story.nemeses.length,
    )
  }
  const [victim] = story.victims
  if (victim) {
    add(
      'victim',
      'stats.me.victim',
      'stats.me.victim.of',
      people(story.victims),
      intl.formatMessage({ id: 'stats.highlight.score' }, victim),
      intl.formatMessage(
        { id: own ? 'stats.me.victim.detail' : 'stats.me.victim.of.detail' },
        { wins: victim.won, games: victim.games },
      ),
      story.victims.length,
    )
  }
  const [feeder] = story.feeders
  if (feeder) {
    add(
      'feeder',
      'stats.me.feeder',
      'stats.me.feeder.of',
      story.feeders.slice(0, named).map((link) => person(link.assistId)),
      intl.formatMessage({ id: 'stats.highlight.goalsCount' }, { count: feeder.goals }),
      own
        ? intl.formatMessage({ id: 'stats.me.feeder.detail' })
        : intl.formatMessage({ id: 'stats.me.feeder.of.detail' }, { name }),
      story.feeders.length,
    )
  }
  const [target] = story.targets
  if (target) {
    add(
      'target',
      'stats.me.target',
      'stats.me.target.of',
      story.targets.slice(0, named).map((link) => person(link.scorerId)),
      intl.formatMessage({ id: 'stats.highlight.goalsCount' }, { count: target.goals }),
      own
        ? intl.formatMessage({ id: 'stats.me.target.detail' })
        : intl.formatMessage({ id: 'stats.me.target.of.detail' }, { name }),
      story.targets.length,
    )
  }
  const bestDay = row.bestDay
  const bestDayAt = bestDay === undefined ? undefined : startOf(stats.days, bestDay.occasion)
  if (bestDay !== undefined && bestDay.goals >= 2 && bestDayAt !== undefined) {
    add(
      'bestDay',
      'stats.me.bestDay',
      'stats.me.bestDay.of',
      [textSubject(format.date(bestDayAt))],
      intl.formatMessage({ id: 'stats.highlight.goalsCount' }, { count: bestDay.goals }),
      intl.formatMessage({ id: 'stats.me.bestDay.detail' }),
      1,
    )
    /* The day itself is what this card points at. */
    const last = facts.at(-1)
    if (last) last.occasion = bestDay.occasion
  }
  /* The place in the highlights' own ranking, so the two cannot disagree. */
  const charmBoard = boards.find((board) => board.id === 'charm')
  const charm = charmBoard?.rows.find((ranked) => ranked.playerIds[0] === playerId)
  if (charm) {
    add(
      'charm',
      'stats.me.charm',
      'stats.me.charm.of',
      [textSubject(intl.formatMessage({ id: 'stats.me.place' }, { place: charm.place }))],
      charm.value,
      charm.detail,
      1,
      undefined,
      charmBoard?.points,
    )
  }

  /** What pressing a number opens: its ranking, with the viewer marked; or their days. */
  function openerOf(tile: Tile): (() => void) | undefined {
    if (tile.id === 'days') {
      if (openSide === undefined || ownRow.days === 0) return undefined
      const mine = stats.days.filter((day) => ownRow.occasions.has(occasionKey(day.occasion)))
      return () => {
        openSide('me-days', (close) => (
          <DaysPanel
            days={mine}
            title={tile.label}
            periodLabel={origin.periodLabel}
            onClose={close}
          />
        ))
      }
    }
    const metric = tileRanking[tile.id]
    if (metric === undefined || onOpenRanking === undefined) return undefined
    return () => {
      onOpenRanking({ kind: 'metric', id: metric })
    }
  }
  /** A card leads to the board it is the viewer's line of, showing only their lines. */
  function rankingOf(fact: CardFact): (() => void) | undefined {
    const id = factBoard[fact.id]
    if (id === undefined || onOpenRanking === undefined) return undefined
    /* Only when the list has the card's own line: the viewer with whom the card names first. */
    const named = fact.subjects.at(0)
    const other = named?.kind === 'player' ? named.player.id : playerId
    const board = boards.find((each) => each.id === id)
    const listed = board?.rows.some(
      (ranked) => ranked.playerIds.includes(playerId) && ranked.playerIds.includes(other),
    )
    if (listed !== true) return undefined
    return () => {
      onOpenRanking({ kind: 'highlight', id, mine: true })
    }
  }

  const all = allTime?.players.get(playerId)
  const marks =
    all === undefined
      ? []
      : markKinds.map((kind) => ({ kind, count: all[kind], mark: nextMilestone(all[kind]) }))

  return (
    <div className="@container/summary flex flex-col gap-6" data-testid="stats-me">
      <div className="flex flex-col gap-6 @4xl:flex-row">
        <StageCard className="@container flex min-w-0 flex-1 flex-col gap-4">
          <p className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
            {origin.periodLabel}
          </p>
          <div className="flex min-w-0 items-center gap-4">
            {player === undefined ? null : (
              <PlayerAvatar
                player={player}
                size="lg"
                className="border-stage-line @xl:size-20 @xl:text-2xl"
              />
            )}
            <h3 className="min-w-0 font-stencil text-5xl leading-none break-words uppercase">
              {name}
            </h3>
          </div>
          <ul className="grid grid-cols-2 gap-3 @lg:grid-cols-3 @4xl:grid-cols-4 @6xl:grid-cols-6">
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
                  {tile.record === undefined ? (
                    <span className="text-sm text-on-stage empty:hidden">{tile.note}</span>
                  ) : (
                    <ResultRecord record={tile.record} className="self-start" />
                  )}
                </>
              )
              const tileClass =
                'flex w-full min-w-0 flex-col gap-1 rounded-xl border border-stage-line p-3 text-left'
              return (
                <li
                  key={tile.id}
                  className="flex min-w-0 flex-col gap-1"
                  data-testid={`me-tile-${tile.id}`}
                >
                  {open === undefined ? (
                    <div className={tileClass}>{body}</div>
                  ) : (
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={open}
                      data-testid={`me-tile-${tile.id}-open`}
                      className={cn(
                        tileClass,
                        'hover:border-volt focus-visible:outline-2 focus-visible:outline-volt',
                      )}
                    >
                      {body}
                    </button>
                  )}
                  {/* Right under the percentage: what it is of was not obvious. */}
                  {tile.id === 'pointsRate' ? (
                    <PointsHelp record={row} tone="stage" testId="me-points-help" short />
                  ) : null}
                </li>
              )
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stage-line pt-3">
            <PosterShare
              testId="me-share"
              fileName="resumo"
              text={intl.formatMessage(
                { id: 'stats.me.shareText' },
                { name, group: origin.groupName, period: origin.periodLabel },
              )}
              url={origin.url}
              poster={() => ({
                kind: 'summary',
                ...(player === undefined ? {} : { face: posterFace(player) }),
                group: origin.groupName,
                period: origin.periodLabel,
                app: intl.formatMessage({ id: 'app.name' }),
                title: intl.formatMessage({ id: 'stats.me.title' }),
                name,
                tiles,
                facts: facts.map((fact) => ({
                  label: fact.shareTitle ?? fact.title,
                  value: `${intl.formatList(fact.subjects.map(subjectName), { type: 'conjunction' })}${dot}${fact.value}`,
                })),
              })}
            />
          </div>
        </StageCard>
        {recent}
      </div>

      {facts.length === 0 ? null : (
        <ul className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @xl:gap-6 @4xl:grid-cols-3 @7xl:grid-cols-4">
          {facts.map((fact, index) => {
            const open = rankingOf(fact)
            return (
              <HighlightCard
                key={fact.id}
                fact={fact}
                index={index}
                origin={origin}
                {...(open === undefined ? {} : { onOpenRanking: open })}
              />
            )
          })}
        </ul>
      )}

      {range === undefined ? null : <PlayerDays stats={stats} playerId={playerId} range={range} />}

      {marks.length === 0 ? null : (
        <Card className="flex flex-col gap-3" data-testid="me-marks">
          <div>
            <h3 className="text-lg font-semibold">
              <FormattedMessage id="stats.me.marks" />
            </h3>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="stats.me.marks.hint" />
            </p>
          </div>
          <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-3">
            {marks.map((mark) => (
              <li
                key={mark.kind}
                className="flex flex-col gap-1 rounded-xl border border-border p-3"
              >
                <span className="font-semibold">
                  <FormattedMessage
                    id={`stats.me.mark.${mark.kind}`}
                    values={{ left: mark.mark - mark.count, mark: mark.mark }}
                  />
                </span>
                <span className="text-sm text-text-muted">
                  <FormattedMessage id="stats.me.mark.now" values={{ count: mark.count }} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
