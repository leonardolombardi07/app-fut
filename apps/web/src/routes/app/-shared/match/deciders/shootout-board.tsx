import {
  type KickOutcome,
  type PlayerId,
  type Score,
  type ShootoutStyle,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { CircleCheck, CircleX, Hand, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ComboboxMenu, type ComboboxOption } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import { teamSurface } from '@/components/ui/team-badge'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { dot, scoreText, space, unknownValue, versus } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { PlayerAvatar } from '../../player-avatar'
import { nameOf, type Squad } from '../../use-squad'
import { buzz } from '../buzz'
import { PickScreen, usePhone } from '../pick-screen'
import { KickSheet } from './kick-sheet'
import { type BoardKick, type ShootoutModel } from './use-shootout'
import { TeamMark } from '@/lib/team-mark'

function other(side: Side): Side {
  return side === 'home' ? 'away' : 'home'
}

/**
 * The stage's main action, volt on the dark card. The theme's own action
 * colour is the stage's ink and would vanish there.
 */
export const stageMain = 'bg-volt text-on-volt shadow-volt'

const sidesInOrder: readonly Side[] = ['home', 'away']

/** No keeper named: the value of the "nobody" option. */
const nobody = ''

/** An icon of its own shape, never colour alone, and its word for readers. */
export function KickMark({ outcome, className }: { outcome: KickOutcome; className?: string }) {
  const intl = useIntl()
  const Icon = outcome === 'scored' ? CircleCheck : outcome === 'saved' ? Hand : CircleX
  return (
    <span className={cn('inline-flex shrink-0 items-center', className)}>
      <Icon
        aria-hidden="true"
        className={cn('size-5', outcome === 'scored' ? 'text-volt' : 'text-on-stage-muted')}
      />
      <span className="sr-only">{intl.formatMessage({ id: 'shootout.outcome' }, { outcome })}</span>
    </span>
  )
}

export function ShootoutWon({
  winner,
  score,
  kickStyle,
}: {
  winner: string
  score: Score
  kickStyle: ShootoutStyle
}) {
  return (
    <p
      role="status"
      className="rounded-2xl border-2 border-volt p-3 text-center font-display text-3xl leading-tight text-volt uppercase"
      data-testid="shootout-won"
    >
      <FormattedMessage
        id="shootout.won"
        values={{ team: winner, score: scoreText(score), style: kickStyle }}
      />
    </p>
  )
}

/**
 * The shoot-out (design/match-deciders.md 3.2). The same board writes
 * live or into a draft (`model`); read-only, it is the columns alone.
 */
export function ShootoutBoard({
  model,
  teams,
  people,
  squad,
  keepers,
  gameScore,
  finish,
  menu,
  readOnly = false,
}: {
  model: ShootoutModel
  teams: Record<Side, TeamSheet>
  /** Who may kick for each side. */
  people: Record<Side, readonly PlayerId[]>
  squad: Squad
  /** The keeper facing each side's kicks, from the other side's goal slot when known. */
  keepers: Record<Side, PlayerId | undefined>
  /** Its own score line, with the game's under it; absent where a scoreboard above says it. */
  gameScore?: Score | undefined
  /** Once decided: "Fim de jogo" on a live match, "Fechar" over a finished one. */
  finish?: { label: 'end' | 'close'; onFinish: () => void } | undefined
  menu?: ReactNode
  readOnly?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  /* The keeper chosen at a column's head: stamps the kicks that follow. `null`: nobody. */
  const [keeperChoice, setKeeperChoice] = useState<Partial<Record<Side, PlayerId | null>>>({})
  /* A column's header tapped: the next kick is that side's, out of turn. */
  const [outOfTurn, setOutOfTurn] = useState<Side>()
  /* The kick just taken here, whose kicker may be named. */
  const [last, setLast] = useState<number>()
  const [editing, setEditing] = useState<number>()
  /* On a phone, who kicked is asked on the whole screen after each kick; wider, chips beside. */
  const phone = usePhone()
  const [askingTaker, setAskingTaker] = useState(false)

  const { state, kicks, style, bestOf } = model
  const names: Record<Side, string> = { home: teamName(teams.home), away: teamName(teams.away) }
  const decided = state.winner !== undefined
  const next = decided ? undefined : (outOfTurn ?? state.next)
  const bySide: Record<Side, BoardKick[]> = {
    home: kicks.filter((kick) => kick.side === 'home'),
    away: kicks.filter((kick) => kick.side === 'away'),
  }
  const rows = Math.max(
    bestOf,
    bySide.home.length,
    bySide.away.length,
    next === undefined ? 0 : bySide[next].length + 1,
  )
  const round = next === undefined ? 0 : bySide[next].length + 1
  const lastKick = kicks.find((kick) => kick.order === last)
  const editingKick = kicks.find((kick) => kick.order === editing)

  function keeperFor(side: Side): PlayerId | undefined {
    const chosen = keeperChoice[side]
    if (chosen === null) return undefined
    return chosen ?? keepers[side]
  }

  function take(outcome: KickOutcome): void {
    if (next === undefined) return
    buzz(outcome === 'scored' ? 40 : 20)
    const order = model.kick(next, outcome, keeperFor(next))
    setLast(order)
    setOutOfTurn(undefined)
    setAskingTaker(people[next].length > 0)
  }

  function roundOf(kick: BoardKick): number {
    return bySide[kick.side].indexOf(kick) + 1
  }

  /* The kicking side's people, who has not kicked yet first. */
  function takersFor(side: Side): PlayerId[] {
    const kicked = new Set(bySide[side].flatMap((kick) => kick.takerId ?? []))
    return [
      ...people[side].filter((id) => !kicked.has(id)),
      ...people[side].filter((id) => kicked.has(id)),
    ]
  }

  const statusText = intl.formatMessage(
    { id: 'shootout.status' },
    {
      style,
      home: names.home,
      homeScore: state.scored.home,
      away: names.away,
      awayScore: state.scored.away,
    },
  )
  const turnText =
    next === undefined
      ? ''
      : `${intl.formatMessage({ id: 'shootout.turn' }, { team: names[next] })}${dot}${intl.formatMessage({ id: 'shootout.turn.round' }, { round })}`

  const announced = turnText === '' ? statusText : [statusText, turnText].join(dot)

  const columns = sidesInOrder.map((side) => (
    <KickColumn
      key={side}
      side={side}
      team={teams[side]}
      name={names[side]}
      kicks={bySide[side]}
      rows={rows}
      nextRound={next === side ? round : undefined}
      squad={squad}
      people={people[side]}
      keeper={keeperFor(side)}
      keeperOptions={people[other(side)]}
      readOnly={readOnly}
      decided={decided}
      className={side === 'home' ? 'order-1' : 'order-2 @2xl:order-3'}
      onTurn={() => {
        setOutOfTurn(side === state.next ? undefined : side)
      }}
      onKeeper={(id) => {
        setKeeperChoice({ ...keeperChoice, [side]: id ?? null })
      }}
      onOpen={(order) => {
        setEditing(order)
      }}
    />
  ))

  return (
    <section
      aria-label={intl.formatMessage({ id: 'decider.phase.shootout' }, { style })}
      className="@container flex flex-col gap-3"
      data-testid="shootout-board"
    >
      <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-teletext text-xl tracking-widest text-volt uppercase">
          <FormattedMessage id="decider.phase.shootout" values={{ style }} />
        </span>
        <span className="text-sm text-on-stage-muted">
          <FormattedMessage id="shootout.bestOf" values={{ count: bestOf }} />
        </span>
        {state.suddenDeath ? (
          <Badge tone="warning">
            <FormattedMessage id="shootout.suddenDeath" />
          </Badge>
        ) : null}
        <span className="ml-auto flex items-center gap-1">
          {readOnly ? null : (
            <FieldHelp
              label={intl.formatMessage({ id: 'decider.phase.shootout' }, { style })}
              help={intl.formatMessage({ id: 'shootout.setup.help' })}
            />
          )}
          {menu}
        </span>
      </div>

      {gameScore === undefined ? null : (
        <div className="flex flex-col items-center gap-1">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
              <span className="min-w-0 truncate font-semibold">{names.home}</span>
              <TeamMark team={teams.home} name={names.home} size="sm" />
            </span>
            <span className="shrink-0 font-display text-6xl leading-none tabular-nums">
              {state.scored.home}
              {space}
              <span className="text-on-stage-muted">{versus}</span>
              {space}
              {state.scored.away}
            </span>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <TeamMark team={teams.away} name={names.away} size="sm" />
              <span className="min-w-0 truncate font-semibold">{names.away}</span>
            </span>
          </div>
          <span className="text-sm text-on-stage-muted">
            <FormattedMessage id="shootout.inGame" values={{ score: scoreText(gameScore) }} />
          </span>
        </div>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {announced}
      </p>

      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3">
        {columns}
        {readOnly ? null : (
          <div className="order-3 col-span-2 flex min-w-0 flex-col gap-3 @2xl:order-2 @2xl:col-span-1">
            {decided && state.winner !== undefined ? (
              <>
                <ShootoutWon winner={names[state.winner]} score={state.scored} kickStyle={style} />
                {finish ? (
                  <Button
                    size="court"
                    fullWidth
                    className={stageMain}
                    data-testid="shootout-finish"
                    onClick={() => {
                      buzz([60, 40, 60])
                      finish.onFinish()
                    }}
                  >
                    <FormattedMessage
                      id={finish.label === 'end' ? 'shootout.end' : 'shootout.close'}
                    />
                  </Button>
                ) : null}
              </>
            ) : next === undefined ? null : (
              <>
                <p className="text-center font-semibold" data-testid="shootout-turn">
                  <FormattedMessage id="shootout.turn" values={{ team: names[next] }} />
                  {space}
                  <span className="text-on-stage-muted">
                    <FormattedMessage id="shootout.turn.round" values={{ round }} />
                  </span>
                  {outOfTurn === undefined ? null : (
                    <>
                      {space}
                      <Badge tone="warning">
                        <FormattedMessage id="shootout.turn.outOfOrder" />
                      </Badge>
                    </>
                  )}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <TeamPaint colours={teams[next].colours}>
                    <button
                      type="button"
                      data-testid="kick-scored"
                      className={cn(
                        'flex min-h-24 items-center justify-center rounded-3xl border-2 border-on-stage px-2 font-display text-4xl uppercase transition-transform active:scale-95',
                        teamSurface,
                      )}
                      onClick={() => {
                        take('scored')
                      }}
                    >
                      <FormattedMessage id="shootout.kick.scored" />
                      <span className="sr-only">
                        {space}
                        {names[next]}
                      </span>
                    </button>
                  </TeamPaint>
                  <button
                    type="button"
                    data-testid="kick-missed"
                    className="flex min-h-24 items-center justify-center rounded-3xl border-2 border-on-stage px-2 font-display text-4xl text-on-stage uppercase transition-transform active:scale-95"
                    onClick={() => {
                      take('missed')
                    }}
                  >
                    <FormattedMessage id="shootout.kick.missed" />
                    <span className="sr-only">
                      {space}
                      {names[next]}
                    </span>
                  </button>
                </div>
              </>
            )}
            {lastKick && !phone ? (
              <TakerChips
                kick={lastKick}
                people={takersFor(lastKick.side)}
                squad={squad}
                onPick={(takerId) => {
                  buzz()
                  model.amend(lastKick.order, {
                    outcome: lastKick.outcome,
                    takerId,
                    keeperId: lastKick.keeperId,
                  })
                }}
              />
            ) : null}
            {lastKick?.outcome === 'missed' ? (
              <Button
                variant="secondary"
                className="border-on-stage text-on-stage"
                data-testid="kick-saved"
                onClick={() => {
                  model.amend(lastKick.order, {
                    outcome: 'saved',
                    takerId: lastKick.takerId,
                    keeperId: lastKick.keeperId,
                  })
                }}
              >
                <Hand aria-hidden="true" className="size-4" />
                <FormattedMessage id="shootout.kick.saved" />
              </Button>
            ) : null}
            <Button
              variant="ghost"
              className="self-center text-on-stage"
              disabled={kicks.length === 0}
              data-testid="kick-undo"
              onClick={() => {
                buzz()
                model.undo()
                setLast(undefined)
                setAskingTaker(false)
              }}
            >
              <Undo2 aria-hidden="true" className="size-4" />
              <FormattedMessage id="shootout.undo" />
            </Button>
          </div>
        )}
      </div>

      {readOnly || !phone ? null : (
        <PickScreen
          open={askingTaker && lastKick !== undefined}
          title={intl.formatMessage({ id: 'shootout.taker' })}
          description={
            lastKick === undefined
              ? undefined
              : intl.formatMessage(
                  { id: 'shootout.kick.title' },
                  { round: roundOf(lastKick), team: names[lastKick.side] },
                )
          }
          people={lastKick === undefined ? [] : takersFor(lastKick.side)}
          squad={squad}
          chosen={lastKick?.takerId}
          testId="taker-screen"
          onPick={(takerId) => {
            if (lastKick === undefined) return
            buzz()
            model.amend(lastKick.order, {
              outcome: lastKick.outcome,
              takerId,
              keeperId: lastKick.keeperId,
            })
            setAskingTaker(false)
          }}
          onClose={() => {
            setAskingTaker(false)
          }}
          footer={
            <div className="grid grid-cols-1 gap-3">
              {lastKick?.outcome === 'missed' ? (
                <Button
                  variant="secondary"
                  size="court"
                  className="px-3"
                  data-testid="taker-screen-saved"
                  onClick={() => {
                    model.amend(lastKick.order, {
                      outcome: 'saved',
                      takerId: lastKick.takerId,
                      keeperId: lastKick.keeperId,
                    })
                  }}
                >
                  <Hand aria-hidden="true" className="size-5" />
                  <FormattedMessage id="shootout.kick.saved" />
                </Button>
              ) : null}
              <Button
                size="court"
                className="px-3"
                data-testid="taker-screen-skip"
                onClick={() => {
                  setAskingTaker(false)
                }}
              >
                <FormattedMessage id="shootout.taker.skip" />
              </Button>
            </div>
          }
        />
      )}
      {readOnly ? null : (
        <KickSheet
          kick={editingKick}
          round={editingKick === undefined ? 1 : roundOf(editingKick)}
          team={editingKick === undefined ? '' : names[editingKick.side]}
          takers={editingKick === undefined ? [] : people[editingKick.side]}
          keepers={editingKick === undefined ? [] : people[other(editingKick.side)]}
          squad={squad}
          onChange={(change) => {
            if (editingKick) model.amend(editingKick.order, change)
          }}
          onRemove={() => {
            if (editingKick) model.remove(editingKick.order)
            setLast(undefined)
          }}
          onClose={() => {
            setEditing(undefined)
          }}
        />
      )}
    </section>
  )
}

function KickColumn({
  side,
  team,
  name,
  kicks,
  rows,
  nextRound,
  squad,
  people,
  keeper,
  keeperOptions,
  readOnly,
  decided,
  className,
  onTurn,
  onKeeper,
  onOpen,
}: {
  side: Side
  team: TeamSheet
  name: string
  kicks: readonly BoardKick[]
  rows: number
  /** The round of the next kick when it is this side's. */
  nextRound: number | undefined
  squad: Squad
  people: readonly PlayerId[]
  keeper: PlayerId | undefined
  keeperOptions: readonly PlayerId[]
  readOnly: boolean
  decided: boolean
  className: string
  onTurn: () => void
  onKeeper: (id: PlayerId | undefined) => void
  onOpen: (order: number) => void
}) {
  const intl = useIntl()
  const named = kicks.length > 0 && kicks.every((kick) => kick.takerId !== undefined)
  const kicked = new Set(kicks.flatMap((kick) => kick.takerId ?? []))
  const left = people.filter((id) => !kicked.has(id))
  const keeperText =
    keeper === undefined
      ? intl.formatMessage({ id: 'shootout.keeper.none' })
      : intl.formatMessage({ id: 'shootout.keeper' }, { name: nameOf(squad, keeper) })
  const keeperChoices: ComboboxOption<string>[] = [
    { value: nobody, label: intl.formatMessage({ id: 'shootout.keeper.nobody' }) },
    ...keeperOptions.map((id) => ({ value: id, label: nameOf(squad, id) })),
  ]
  const head = (
    <>
      {/* Inside the turn button while kicks can still be taken. */}
      <TeamMark team={team} name={name} size="sm" zoomable={readOnly || decided} />
      <span className="min-w-0 truncate font-semibold uppercase">{name}</span>
    </>
  )
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)} data-testid={`kicks-${side}`}>
      {readOnly || decided ? (
        <p className="flex min-h-11 items-center gap-2">{head}</p>
      ) : (
        <button
          type="button"
          className="flex min-h-11 items-center gap-2 rounded-xl px-1 text-left hover:bg-stage-raised"
          data-testid={`kicks-turn-${side}`}
          onClick={onTurn}
        >
          {head}
          <span className="sr-only">
            <FormattedMessage id="shootout.turn.take" values={{ team: name }} />
          </span>
        </button>
      )}
      {readOnly ? (
        <p className="truncate text-xs text-on-stage-muted">{keeperText}</p>
      ) : (
        <ComboboxMenu
          label={intl.formatMessage({ id: 'shootout.keeper.pick' })}
          options={keeperChoices}
          value={keeper ?? nobody}
          testId={`keeper-${side}`}
          onValueChange={(value) => {
            onKeeper(keeperOptions.find((id) => id === value))
          }}
          trigger={
            <button
              type="button"
              className="min-h-11 truncate rounded-xl px-1 text-left text-xs text-on-stage-muted underline-offset-4 hover:underline"
            >
              {keeperText}
            </button>
          }
        />
      )}
      <ol className="flex flex-col gap-1">
        {Array.from({ length: rows }, (_, index) => {
          const kick = kicks[index]
          const number = index + 1
          const ringed = nextRound === number
          if (kick === undefined) {
            return (
              <li
                key={number}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-xl border px-2 text-sm',
                  ringed ? 'border-volt ring-2 ring-volt' : 'border-stage-line',
                )}
              >
                <span className="w-5 shrink-0 text-on-stage-muted tabular-nums">{number}</span>
              </li>
            )
          }
          const person = kick.takerId === undefined ? undefined : squad.byId.get(kick.takerId)
          const takerName = kick.takerId === undefined ? undefined : nameOf(squad, kick.takerId)
          const outcome = intl.formatMessage({ id: 'shootout.outcome' }, { outcome: kick.outcome })
          const label =
            takerName === undefined
              ? intl.formatMessage(
                  { id: 'shootout.row.unnamed' },
                  { team: name, round: number, outcome },
                )
              : intl.formatMessage(
                  { id: 'shootout.row' },
                  { team: name, round: number, name: takerName, outcome },
                )
          const content = (
            <>
              <span className="w-5 shrink-0 text-on-stage-muted tabular-nums">{number}</span>
              {person === undefined ? null : (
                <PlayerAvatar player={person.player} size="sm" zoomable={false} />
              )}
              <span className="min-w-0 flex-1 truncate text-left">{takerName ?? unknownValue}</span>
              <KickMark outcome={kick.outcome} />
            </>
          )
          return (
            <li key={number}>
              {readOnly ? (
                <span
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-stage-line px-2 text-sm"
                  aria-label={label}
                  role="img"
                >
                  {content}
                </span>
              ) : (
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-stage-line px-2 text-sm hover:bg-stage-raised"
                  data-testid={`kick-row-${side}-${String(number)}`}
                  onClick={() => {
                    onOpen(kick.order)
                  }}
                >
                  <span className="sr-only">{label}</span>
                  <span aria-hidden="true" className="contents">
                    {content}
                  </span>
                </button>
              )}
            </li>
          )
        })}
      </ol>
      {named && people.length > 0 ? (
        <p className="text-xs text-on-stage-muted">
          {left.length === 0 ? (
            <FormattedMessage id="shootout.left.all" />
          ) : (
            <FormattedMessage
              id="shootout.left"
              values={{
                names: intl.formatList(
                  left.map((id) => nameOf(squad, id)),
                  { type: 'conjunction' },
                ),
              }}
            />
          )}
        </p>
      ) : null}
    </div>
  )
}

function TakerChips({
  kick,
  people,
  squad,
  onPick,
}: {
  kick: BoardKick
  people: readonly PlayerId[]
  squad: Squad
  onPick: (takerId: PlayerId) => void
}) {
  if (people.length === 0) return null
  return (
    <div className="flex min-w-0 flex-col gap-1" data-testid="kick-taker-chips">
      <p className="text-sm font-semibold">
        <FormattedMessage id="shootout.taker" />
      </p>
      <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 @2xl:flex-wrap @2xl:overflow-visible">
        {people.map((id) => {
          const person = squad.byId.get(id)
          const chosen = kick.takerId === id
          return (
            <li key={id} className="shrink-0">
              <button
                type="button"
                aria-pressed={chosen}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-full border py-1 pr-3 pl-1 text-sm font-semibold',
                  chosen
                    ? 'border-volt bg-volt text-on-volt'
                    : 'border-stage-line text-on-stage hover:bg-stage-raised',
                )}
                onClick={() => {
                  onPick(id)
                }}
              >
                {person === undefined ? null : (
                  <PlayerAvatar player={person.player} size="sm" zoomable={false} />
                )}
                <span className="max-w-32 truncate">{nameOf(squad, id)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
