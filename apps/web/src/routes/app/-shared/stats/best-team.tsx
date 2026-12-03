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
import { Tooltip } from '@/components/ui/tooltip'
import { useFormat } from '@/lib/format'
import { normalize } from '@/lib/search'
import { dot, space, unknownValue } from '@/lib/punctuation'
import { useFormationOptions } from '../lineup-editor/team-shape'
import { Pitch } from '../pitch'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { type CardOrigin } from './highlight-card'
import { type PosterPlace } from './poster'
import { PosterShare, posterFace } from './poster-share'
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
  origin,
  onOpenRanking,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  shape: TeamShape
  onShapeChange: (shape: TeamShape) => void
  minGames: number
  origin: CardOrigin
  /** Opens everyone in the running, by the score that picks the team (`useTeamBoard`). */
  onOpenRanking?: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const options = useFormationOptions(shape.size)
  const team = useMemo(() => {
    const positions = new Map<PlayerId, Position>()
    for (const [id, player] of players) positions.set(id, player.position)
    return bestTeam(stats, positions, shape.formation, minGames)
  }, [stats, players, shape.formation, minGames])
  const title = intl.formatMessage({ id: 'stats.team.title' })
  /** Where and when it was picked: the group (or pelada) and the period, each said once. */
  const context = [...new Set([origin.groupName, origin.periodLabel])].filter(Boolean).join(dot)
  const rule = intl.formatMessage({ id: 'stats.team.rule' }, { count: minGames })
  const open = team.lineup.slots.slice(1).filter((id) => id === null).length
  const formationLabel = intl.formatMessage({ id: 'team.formation' })
  /* Why a place is empty: everyone with the minimum is already on the pitch. */
  const openWhy = intl.formatMessage(
    { id: 'stats.team.open.why' },
    { count: minGames, placed: team.lineup.slots.length - 1 - open },
  )
  const keeperWhy = intl.formatMessage({ id: 'stats.team.noKeeper.why' }, { count: minGames })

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

  const numbers = [
    { id: 'goals', label: 'stats.team.numbers.goals', value: total(stats, lineup.slots, 'goals') },
    {
      id: 'assists',
      label: 'stats.team.numbers.assists',
      value: total(stats, lineup.slots, 'assists'),
    },
    { id: 'wins', label: 'stats.team.numbers.wins', value: total(stats, lineup.slots, 'won') },
  ] as const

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
          className="relative z-10 w-full rounded-xl @4xl:w-1/2 @4xl:shrink-0 @4xl:self-start @7xl:w-1/3"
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
              <span className="truncate text-sm text-on-stage-muted" data-testid="best-team-context">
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
                <output
                  className="min-w-6 text-center font-stencil text-xl leading-none tabular-nums"
                  data-testid="best-team-size"
                >
                  <span className="sr-only">
                    {intl.formatMessage({ id: 'team.size' })}
                    {space}
                  </span>
                  {shape.size}
                </output>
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
            <h3 className="font-stencil text-3xl leading-none break-words uppercase">{everyone}</h3>
            {open === 0 ? null : (
              <p className="text-sm font-semibold text-on-stage" data-testid="best-team-missing">
                <FormattedMessage id="stats.team.missing" values={{ count: minGames, open }} />
              </p>
            )}
            {/* What the selection adds up to in the period: the stage's room put to use. */}
            <dl
              className="grid grid-cols-3 gap-3 border-t border-stage-line pt-3"
              aria-label={intl.formatMessage({ id: 'stats.team.numbers' })}
              data-testid="best-team-numbers"
            >
              {numbers.map((number) => (
                <div key={number.id} className="flex min-w-0 flex-col gap-1">
                  <dt className="truncate text-xs text-on-stage-muted">
                    <FormattedMessage id={number.label} />
                  </dt>
                  <dd className="font-stencil text-3xl leading-none text-volt tabular-nums">
                    {intl.formatNumber(number.value)}
                  </dd>
                </div>
              ))}
            </dl>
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
): Board | undefined {
  const intl = useIntl()
  const format = useFormat()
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
      rule: intl.formatMessage({ id: 'stats.team.rule' }, { count: minGames }),
      rows,
    }
  }, [open, stats, players, minGames, intl, format])
}

/** What the players on the pitch did in the period, added up. */
function total(
  stats: GroupStats,
  slots: readonly (PlayerId | null)[],
  field: 'goals' | 'assists' | 'won',
): number {
  let sum = 0
  for (const id of slots) if (id !== null) sum += stats.players.get(id)?.[field] ?? 0
  return sum
}
