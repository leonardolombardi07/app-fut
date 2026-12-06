import {
  bestTeam,
  defaultFormation,
  displayName,
  formationText,
  formationsFor,
  initials,
  regular,
  teamScore,
  type Formation,
  type GroupStats,
  type Player,
  type PlayerId,
  type Position,
  type TeamSize,
} from '@repo/domain'
import { ChevronsUpDown, ListOrdered, Minus, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { StageCard } from '@/components/ui/card'
import { ComboboxMenu } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { NumberInput } from '@/components/ui/number-input'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { normalize } from '@/lib/search'
import { dot, space, unknownValue } from '@/lib/punctuation'
import { useFormationOptions } from '../lineup-editor/team-shape'
import { Pitch } from '../pitch'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { type CardOrigin } from './highlight-card'
import { useMetricFormat } from './metric-format'
import { metrics, type MetricId } from './metrics'
import { type PosterPlace } from './poster'
import { PosterShare, posterFace } from './poster-share'
import { daysSample, type Sample } from './sample'
import { type Board } from './use-boards'

/**
 * Their photo when there is one, else initials; a name with no player left is
 * initials alone. Not zoomable: the whole place is a link to the player.
 */
function PlaceAvatar({ player, name }: { player: Player | undefined; name: string }) {
  return player === undefined ? (
    <Avatar initials={initials(name)} />
  ) : (
    <PlayerAvatar player={player} zoomable={false} />
  )
}

/** How many play and how: the group's usual team unless someone asks for another. */
export type TeamShape = { size: TeamSize; formation: Formation }

/** The formation a search names, when a team of this size can play it; else the usual one. */
export function shapeOf(size: TeamSize, text: string | undefined): TeamShape {
  const formation =
    text === undefined
      ? undefined
      : formationsFor(size).find((candidate) => formationText(candidate) === text)
  return { size, formation: formation ?? defaultFormation(size) }
}

/**
 * The period's best team on a pitch, in the formation chosen above it (the
 * group's usual one at first). The rule that picks it is written beside it: a
 * team of the year nobody can check is only an opinion. Places nobody with
 * the minimum can fill stay on the pitch, empty, so the team shows what it
 * lacks instead of disappearing.
 */
export function BestTeam({
  stats,
  players,
  shape,
  onShapeChange,
  minGames,
  sample,
  origin,
  onOpenRanking,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  shape: TeamShape
  onShapeChange: (shape: TeamShape) => void
  minGames: number
  /** How the texts say the minimum; peladas by default. */
  sample?: Sample
  origin: CardOrigin
  /** Opens everyone in the running, by the score that picks the team (`useTeamBoard`). */
  onOpenRanking?: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const options = useFormationOptions(shape.size)
  const team = useMemo(() => {
    const positions = new Map<PlayerId, Position>()
    for (const [id, player] of players) {
      if (player.position !== undefined) positions.set(id, player.position)
    }
    return bestTeam(stats, positions, shape.formation, minGames)
  }, [stats, players, shape.formation, minGames])
  const title = intl.formatMessage({ id: 'stats.team.title' })
  /** Where and when it was picked: the group (or pelada) and the period, each said once. */
  const context = [...new Set([origin.groupName, origin.periodLabel])].filter(Boolean).join(dot)
  const said = sample ?? daysSample(minGames)
  const rule = intl.formatMessage({ id: 'stats.team.rule' }, said)
  const open = team.lineup.slots.slice(1).filter((id) => id === null).length
  const formationLabel = intl.formatMessage({ id: 'team.formation' })
  /* Why a place is empty: everyone with the minimum is already on the pitch. */
  const openWhy = intl.formatMessage(
    { id: 'stats.team.open.why' },
    { ...said, placed: team.lineup.slots.length - 1 - open },
  )
  const keeperWhy = intl.formatMessage({ id: 'stats.team.noKeeper.why' }, said)

  const { lineup, scores, keeperConceded } = team
  const keeperId = lineup.slots[0] ?? null
  function nameOf(id: PlayerId): string {
    const player = players.get(id)
    return player ? displayName(player) : ''
  }
  function noteOf(id: PlayerId): string {
    if (id === keeperId) return keeperConceded === null ? '' : format.average(keeperConceded)
    const score = scores.get(id)
    return score === undefined ? '' : format.average(score)
  }
  /** From the attack down to the goal, as the poster draws them. */
  function place(id: PlayerId): PosterPlace {
    const player = players.get(id)
    return {
      name: nameOf(id),
      note: noteOf(id),
      ...(player === undefined ? {} : { face: posterFace(player) }),
    }
  }
  function posterLines(): PosterPlace[][] {
    const lines: PosterPlace[][] = []
    let from = 1
    for (const count of lineup.formation) {
      lines.push(
        lineup.slots.slice(from, from + count).flatMap((id) => (id === null ? [] : [place(id)])),
      )
      from += count
    }
    lines.reverse()
    if (keeperId !== null) lines.push([place(keeperId)])
    return lines
  }
  const everyone = intl.formatList(
    lineup.slots.flatMap((id) => (id === null ? [] : [nameOf(id)])),
    { type: 'conjunction' },
  )

  const picked = lineup.slots.flatMap((id) => (id === null ? [] : [id]))

  return (
    <section aria-label={title}>
      {/*
       * One stage: the title with its controls beside it, small, then the
       * pitch. Wide, the pitch takes the left half and the title, the names
       * and what the selection adds up to stand on the right.
       */}
      <StageCard
        className="relative flex flex-col gap-4 @4xl:flex-row @4xl:items-stretch"
        data-testid="best-team"
      >
        <Pitch
          lineup={lineup}
          className="relative z-10 w-full rounded-xl @4xl:w-2/5 @4xl:shrink-0 @4xl:self-start @7xl:w-1/3"
          renderPlace={(place) =>
            place.playerId === null ? (
              /* Focusable, so the reason is reached by keyboard too; a phone has it beside the pitch. */
              <Tooltip label={place.index === 0 ? keeperWhy : openWhy}>
                <span
                  tabIndex={0}
                  className="flex max-w-full min-w-0 cursor-help flex-col items-center gap-1 rounded-lg p-1 text-center text-sm text-on-stage-muted focus-visible:outline-2 focus-visible:outline-volt"
                  data-testid="best-team-open"
                >
                  <Avatar initials={unknownValue} className="border-dashed opacity-60" />
                  <FormattedMessage
                    id={place.index === 0 ? 'stats.team.noKeeper' : 'stats.team.open'}
                  />
                  <span className="sr-only">
                    {space}
                    {place.index === 0 ? keeperWhy : openWhy}
                  </span>
                </span>
              </Tooltip>
            ) : (
              /* The whole place opens the player: a big target on a small pitch. */
              <PlayerLink
                playerId={place.playerId}
                tab="estatisticas"
                testId="best-team-player"
                className="flex max-w-full min-w-0 flex-col items-center gap-1 rounded-lg p-1 text-center hover:bg-stage-line focus-visible:outline-2 focus-visible:outline-volt"
              >
                <PlaceAvatar player={players.get(place.playerId)} name={nameOf(place.playerId)} />
                <span className="max-w-full truncate text-sm font-semibold">
                  {nameOf(place.playerId)}
                </span>
                <span className="rounded-full bg-stage px-2 font-teletext text-base leading-tight text-volt tabular-nums">
                  <span className="sr-only">
                    <FormattedMessage
                      id={place.playerId === keeperId ? 'stats.team.conceded' : 'stats.team.score'}
                    />
                    {space}
                  </span>
                  {noteOf(place.playerId)}
                </span>
              </PlayerLink>
            )
          }
        />
        {/* A column beside the pitch when wide; on a phone its parts join the card, the title first. */}
        <div className="contents @4xl:flex @4xl:min-w-0 @4xl:flex-1 @4xl:flex-col @4xl:gap-4">
          <div className="order-first flex flex-wrap items-center justify-between gap-x-4 gap-y-2 @4xl:order-none">
            {/* "Seleção" alone says nothing out of context: what it was picked from goes with it. */}
            <p className="flex min-w-0 flex-col gap-1" data-testid="best-team-title">
              <span className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
                {title}
              </span>
              <span
                className="truncate text-sm text-on-stage-muted"
                data-testid="best-team-context"
              >
                {context}
              </span>
            </p>
            <div
              className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-1"
              data-testid="best-team-shape"
            >
              <div className="flex items-center gap-1">
                <span aria-hidden="true" className="text-xs text-on-stage-muted">
                  {intl.formatMessage({ id: 'team.size' })}
                </span>
                <IconButton
                  tone="onStage"
                  label={intl.formatMessage({ id: 'team.size.less' })}
                  disabled={shape.size <= 2}
                  className="border border-stage-line hover:border-volt md:size-8"
                  data-testid="best-team-size-less"
                  onClick={() => {
                    const next = Math.max(2, shape.size - 1)
                    onShapeChange({ size: next, formation: defaultFormation(next) })
                  }}
                >
                  <Minus aria-hidden="true" className="size-4" />
                </IconButton>
                <NumberInput
                  label={intl.formatMessage({ id: 'team.size' })}
                  value={shape.size}
                  min={2}
                  max={11}
                  onValueChange={(next) => {
                    onShapeChange({ size: next, formation: defaultFormation(next) })
                  }}
                  className="font-stencil text-xl leading-none hover:border-stage-line focus:border-volt"
                  testId="best-team-size"
                />
                <IconButton
                  tone="onStage"
                  label={intl.formatMessage({ id: 'team.size.more' })}
                  disabled={shape.size >= 11}
                  className="border border-stage-line hover:border-volt md:size-8"
                  data-testid="best-team-size-more"
                  onClick={() => {
                    const next = Math.min(11, shape.size + 1)
                    onShapeChange({ size: next, formation: defaultFormation(next) })
                  }}
                >
                  <Plus aria-hidden="true" className="size-4" />
                </IconButton>
              </div>
              <ComboboxMenu
                label={formationLabel}
                value={formationText(shape.formation)}
                testId="best-team-formation"
                options={options}
                align="end"
                onValueChange={(text) => {
                  onShapeChange(shapeOf(shape.size, text))
                }}
                trigger={
                  <button
                    type="button"
                    data-testid="best-team-formation"
                    className="flex min-h-11 items-center gap-1.5 rounded-full border border-stage-line px-3 text-sm font-semibold text-on-stage tabular-nums hover:border-volt focus-visible:outline-2 focus-visible:outline-volt md:min-h-8"
                  >
                    {/* "3-2-1" says it is a formation: the word only for screen readers. */}
                    <span className="sr-only">
                      {formationLabel}
                      {space}
                    </span>
                    {formationText(shape.formation)}
                    <ChevronsUpDown aria-hidden="true" className="size-3.5 text-on-stage-muted" />
                  </button>
                }
              />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-4 @4xl:flex-1">
            {open === 0 ? null : (
              <p className="text-sm font-semibold text-on-stage" data-testid="best-team-missing">
                <FormattedMessage id="stats.team.missing" values={{ ...said, open }} />
              </p>
            )}
            <TeamTable
              stats={stats}
              players={players}
              picked={picked}
              keeperId={keeperId}
              noteOf={noteOf}
            />
            <p className="text-sm text-on-stage-muted">{rule}</p>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-stage-line pt-3">
              {/* The period is said under the title already. */}
              {onOpenRanking === undefined ? (
                <span />
              ) : (
                /* Covers the card, so a tap anywhere that is not a player or a control opens it. */
                <button
                  type="button"
                  data-testid="best-team-ranking"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 text-sm font-semibold text-on-stage after:absolute after:inset-0 after:rounded-2xl hover:border-volt focus-visible:outline-2 focus-visible:outline-volt"
                  onClick={onOpenRanking}
                >
                  <ListOrdered aria-hidden="true" className="size-4" />
                  <FormattedMessage id="stats.highlight.ranking" />
                </button>
              )}
              {/* A team with empty places is not a selection to post. */}
              {open > 0 ? null : (
                <span className="relative z-10">
                  <PosterShare
                    testId="best-team-share"
                    fileName="selecao"
                    text={intl.formatMessage(
                      { id: 'stats.team.shareText' },
                      { names: everyone, group: origin.groupName, period: origin.periodLabel },
                    )}
                    url={origin.url}
                    poster={() => ({
                      kind: 'team',
                      group: origin.groupName,
                      period: origin.periodLabel,
                      app: intl.formatMessage({ id: 'app.name' }),
                      title,
                      lines: posterLines(),
                      detail: rule,
                    })}
                  />
                </span>
              )}
            </div>
          </div>
        </div>
      </StageCard>
    </section>
  )
}

/** The selection's ranking, among the highlights' boards. */
export const teamBoardId = 'team'

/**
 * Everyone in the running for the selection's outfield, by the score that
 * picks it, with the same minimum and tie-breaks: the card's pitch is the top
 * of this list, placed by position. Only computed while it is open.
 */
export function useTeamBoard(
  stats: GroupStats,
  players: ReadonlyMap<PlayerId, Player>,
  minGames: number,
  open: boolean,
  sample?: Sample,
): Board | undefined {
  const intl = useIntl()
  const format = useFormat()
  const unit = sample?.unit ?? 'days'
  const count = sample?.count ?? minGames
  return useMemo(() => {
    if (!open) return undefined
    const scored = [...stats.players.values()]
      .flatMap((row) => {
        const score = teamScore(row)
        if (score === null || !regular(row, minGames)) return []
        if (players.get(row.playerId)?.position === 'goalkeeper') return []
        return [{ row, score }]
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.row.games - a.row.games ||
          b.row.goals - a.row.goals ||
          a.row.playerId.localeCompare(b.row.playerId),
      )
    let place = 0
    const rows = scored.map((entry, index) => {
      const previous = scored[index - 1]
      const equal =
        previous?.score === entry.score &&
        previous.row.games === entry.row.games &&
        previous.row.goals === entry.row.goals
      if (!equal) place = index + 1
      const player = players.get(entry.row.playerId)
      const name = player === undefined ? '' : displayName(player)
      return {
        key: entry.row.playerId,
        playerIds: [entry.row.playerId],
        names: [name],
        amount: entry.score,
        value: format.average(entry.score),
        detail: intl.formatMessage({ id: 'stats.highlight.games' }, { count: entry.row.games }),
        haystack: normalize(name),
        place,
      }
    })
    return {
      id: teamBoardId,
      title: 'stats.team.title',
      shape: 'one',
      least: Number.NEGATIVE_INFINITY,
      rule: intl.formatMessage({ id: 'stats.team.rule' }, { unit, count }),
      rows,
    }
  }, [open, stats, players, minGames, unit, count, intl, format])
}

/** What the players on the pitch did in the period, added up. */
function total(
  stats: GroupStats,
  picked: readonly PlayerId[],
  field: 'goals' | 'assists' | 'won' | 'crowns',
): number {
  let sum = 0
  for (const id of picked) sum += stats.players.get(id)?.[field] ?? 0
  return sum
}

/**
 * What each one of the selection did in the period, beyond the note that
 * picked them. Columns come in as the card gets room: a phone keeps the few
 * that matter most, a wide card shows the rest. Summed where a sum means
 * something, as the selection's own numbers.
 */
const columns = [
  { id: 'goals', from: 'base', sum: 'goals' },
  { id: 'assists', from: 'base', sum: 'assists' },
  { id: 'won', from: 'sm', sum: 'won' },
  { id: 'games', from: 'sm', sum: undefined },
  { id: 'pointsRate', from: 'md', sum: undefined },
  { id: 'goalsPerGame', from: 'lg', sum: undefined },
  { id: 'days', from: 'xl', sum: undefined },
  { id: 'crowns', from: 'xl', sum: 'crowns' },
  { id: 'cleanSheets', from: '2xl', sum: undefined },
] as const satisfies readonly {
  id: MetricId
  from: 'base' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'
  sum: 'goals' | 'assists' | 'won' | 'crowns' | undefined
}[]

/* Whole class names, so the build sees them. */
const shownFrom = {
  base: 'table-cell',
  sm: 'hidden @sm:table-cell',
  md: 'hidden @md:table-cell',
  lg: 'hidden @lg:table-cell',
  xl: 'hidden @xl:table-cell',
  '2xl': 'hidden @2xl:table-cell',
} as const

/* The same numbers under the name until their column has room, so none is out of reach. */
const underNameUntil = {
  base: 'hidden',
  sm: '@sm:hidden',
  md: '@md:hidden',
  lg: '@lg:hidden',
  xl: '@xl:hidden',
  '2xl': '@2xl:hidden',
} as const

function TeamTable({
  stats,
  players,
  picked,
  keeperId,
  noteOf,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  /** From the goal up, as the lineup lists them. */
  picked: readonly PlayerId[]
  keeperId: PlayerId | null
  noteOf: (id: PlayerId) => string
}) {
  const intl = useIntl()
  const formatValue = useMetricFormat()
  if (picked.length === 0) return null
  const cell = 'px-1.5 py-1.5 text-right tabular-nums'
  return (
    /* Over the card's ranking button: each name opens its player. */
    <div className="@container relative z-10 -mx-1 overflow-x-auto">
      <table className="w-full text-sm" data-testid="best-team-table">
        <caption className="sr-only">
          <FormattedMessage id="stats.team.numbers" />
        </caption>
        <thead>
          <tr className="border-b border-stage-line text-xs text-on-stage-muted">
            <th scope="col" className="px-1.5 py-1 text-left font-normal">
              <FormattedMessage id="stats.team.player" />
            </th>
            <th scope="col" className="px-1.5 py-1 text-right font-normal">
              <FormattedMessage id="stats.team.score" />
            </th>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn('px-1.5 py-1 text-right font-normal', shownFrom[column.from])}
              >
                <span aria-hidden="true">
                  <FormattedMessage id={metrics[column.id].short} />
                </span>
                <span className="sr-only">
                  <FormattedMessage id={metrics[column.id].label} />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {picked.map((id) => {
            const player = players.get(id)
            const row = stats.players.get(id)
            const keeper = id === keeperId
            return (
              <tr key={id} className="border-b border-stage-line" data-testid="best-team-row">
                <th scope="row" className="py-1 pr-1.5 text-left font-semibold">
                  <PlayerLink
                    playerId={id}
                    tab="estatisticas"
                    className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-1.5 hover:bg-stage-line focus-visible:outline-2 focus-visible:outline-volt"
                  >
                    {player === undefined ? null : (
                      <PlayerAvatar player={player} size="sm" zoomable={false} />
                    )}
                    <span className="flex min-w-0 flex-col">
                      <span className="max-w-24 truncate @md:max-w-36 @2xl:max-w-48">
                        {player === undefined ? '' : displayName(player)}
                      </span>
                      <span className="flex max-w-36 flex-wrap gap-x-2 text-xs font-normal text-on-stage-muted @md:max-w-48 @2xl:hidden">
                        {columns.map((column) => {
                          if (column.from === 'base' || row === undefined) return null
                          if (column.id === 'cleanSheets' && !keeper) return null
                          const metric = metrics[column.id]
                          return (
                            <span
                              key={column.id}
                              className={cn('whitespace-nowrap', underNameUntil[column.from])}
                            >
                              <FormattedMessage id={metric.short} />
                              {space}
                              <span className="text-on-stage tabular-nums">
                                {formatValue(metric, metric.value(row))}
                              </span>
                            </span>
                          )
                        })}
                      </span>
                    </span>
                  </PlayerLink>
                </th>
                <td className={cn(cell, 'font-teletext text-base text-volt')}>
                  {/* The keeper is picked by the goals let in, not by the note. */}
                  {keeper ? (
                    <span className="sr-only">
                      <FormattedMessage id="stats.team.conceded" />
                      {space}
                    </span>
                  ) : null}
                  {noteOf(id) === '' ? unknownValue : noteOf(id)}
                  {keeper ? (
                    <span aria-hidden="true" className="ml-1 text-xs text-on-stage-muted">
                      <FormattedMessage id="stats.metric.concededPerGame.short" />
                    </span>
                  ) : null}
                </td>
                {columns.map((column) => {
                  const metric = metrics[column.id]
                  /* Clean sheets are a keeper's: blank for the others, not a zero. */
                  const blank = column.id === 'cleanSheets' && !keeper
                  return (
                    <td key={column.id} className={cn(cell, shownFrom[column.from])}>
                      {blank || row === undefined
                        ? unknownValue
                        : formatValue(metric, metric.value(row))}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr className="text-on-stage-muted">
            <th scope="row" className="px-1.5 py-2 text-left text-xs font-normal">
              <FormattedMessage id="stats.team.sum" />
            </th>
            <td className={cell} />
            {columns.map((column) => (
              <td
                key={column.id}
                className={cn(cell, 'font-stencil text-xl text-volt', shownFrom[column.from])}
              >
                {column.sum === undefined
                  ? null
                  : intl.formatNumber(total(stats, picked, column.sum))}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
