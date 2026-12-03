import {
  bestTeam,
  defaultFormation,
  displayName,
  formationText,
  formationsFor,
  initials,
  type Formation,
  type GroupStats,
  type Player,
  type PlayerId,
  type Position,
  type TeamSize,
} from '@repo/domain'
import { ChevronsUpDown } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { StageCard } from '@/components/ui/card'
import { ComboboxMenu } from '@/components/ui/combobox'
import { Stepper } from '@/components/ui/stepper'
import { Tooltip } from '@/components/ui/tooltip'
import { useFormat } from '@/lib/format'
import { space, unknownValue } from '@/lib/punctuation'
import { useFormationOptions } from '../lineup-editor/team-shape'
import { Pitch } from '../pitch'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { type CardOrigin } from './highlight-card'
import { type PosterPlace } from './poster'
import { PosterShare, posterFace } from './poster-share'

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
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  shape: TeamShape
  onShapeChange: (shape: TeamShape) => void
  minGames: number
  origin: CardOrigin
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

  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      {/* Operating controls, so in the calm register above the stage. */}
      {/*
       * One row, centred over the pitch: each label on the left of its
       * control at the same height. A phone stacks them, full width.
       */}
      <div
        className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-10"
        data-testid="best-team-shape"
      >
        <Stepper
          label={intl.formatMessage({ id: 'team.size' })}
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={shape.size}
          testId="best-team-size"
          onValueChange={(next) => {
            onShapeChange({ size: next, formation: defaultFormation(next) })
          }}
        />
        <div className="flex min-h-12 items-center justify-between gap-3">
          <span aria-hidden="true" className="font-semibold">
            {formationLabel}
          </span>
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
                className="flex min-h-11 min-w-32 items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 font-semibold tabular-nums hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action data-popup-open:border-action"
              >
                <span>
                  <span className="sr-only">
                    {formationLabel}
                    {space}
                  </span>
                  {formationText(shape.formation)}
                </span>
                <ChevronsUpDown aria-hidden="true" className="size-4 text-text-muted" />
              </button>
            }
          />
        </div>
      </div>
      <StageCard
        className="flex flex-col gap-4 @4xl:flex-row @4xl:items-stretch"
        data-testid="best-team"
      >
        <Pitch
          lineup={lineup}
          className="w-full rounded-xl @4xl:max-w-md"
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
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
            {title}
          </p>
          <h3 className="font-stencil text-3xl leading-none break-words uppercase">{everyone}</h3>
          {open === 0 ? null : (
            <p className="text-sm font-semibold text-on-stage" data-testid="best-team-missing">
              <FormattedMessage id="stats.team.missing" values={{ count: minGames, open }} />
            </p>
          )}
          <p className="text-sm text-on-stage-muted">{rule}</p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-stage-line pt-3">
            <span className="truncate font-teletext text-base tracking-wider text-on-stage-muted uppercase">
              {origin.periodLabel}
            </span>
            {/* A team with empty places is not a selection to post. */}
            {open > 0 ? null : (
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
            )}
          </div>
        </div>
      </StageCard>
    </section>
  )
}
