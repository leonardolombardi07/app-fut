import {
  MatchMinute,
  effectiveEvents,
  formationText,
  formationsFor,
  isSubstitution,
  participantsOf,
  placeAt,
  reinforcementsOf,
  reshapeLineup,
  sideNow,
  spotsOf,
  squadOf,
  startersOf,
  type Lineup,
  type LineupChange,
  type Match,
  type MatchEvent,
  type PlayerId,
  type Side,
  type Spot,
} from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { recordSubstitution, useSideTeams } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { useFormationOptions } from '../lineup-editor/team-shape'
import { Pitch, type PitchPlace } from '../pitch'
import { PlayerAvatar } from '../player-avatar'
import { useSettled } from '../use-settled'
import { nameOf, type Squad } from '../use-squad'
import { SideColour } from './side-colour'

/* How far an arrow key moves the selected player, in hundredths of the half; with Shift, further. */
const nudge = 4
const bigNudge = 12
const arrows: Partial<Record<string, Spot>> = {
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
}

/** Where a point of the page lands on the side's upright half; past an edge is the edge. */
function spotIn(area: HTMLElement, point: { x: number; y: number }): Spot | undefined {
  const box = area.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) return undefined
  const x = ((point.x - box.left) / box.width) * 100
  const y = ((box.bottom - point.y) / box.height) * 100
  return {
    x: Math.round(Math.min(100, Math.max(0, x))),
    y: Math.round(Math.min(100, Math.max(0, y))),
  }
}

/**
 * "Escalação": a side's lineup while its match is played, or afterwards
 * (design/day-teams.md 3.4). The side's half pitch, its bench, who is outside
 * and who could come in as a reforco. Each tap writes one `substitution`
 * event at once (session-day events are optimistic), so there is nothing to
 * save and "Pronto" only closes. The board and the rosters are never moved.
 */
export function LineupSheet({
  open,
  onOpenChange,
  match,
  events,
  squad,
  side,
  waiting,
  onLogged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  /** The side it opens on. */
  side?: Side | undefined
  /** A pelada's people outside, in the order of the line. Absent: whoever may play, as they are listed. */
  waiting?: readonly PlayerId[] | undefined
  onLogged?: (() => void) | undefined
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'lineupSheet.title' })}
      testId="lineup-sheet"
      footer={
        <Button
          fullWidth
          data-testid="lineup-done"
          onClick={() => {
            onOpenChange(false)
          }}
        >
          <FormattedMessage id="lineupSheet.done" />
        </Button>
      }
    >
      {open ? (
        <Body
          match={match}
          events={events}
          squad={squad}
          first={side ?? 'home'}
          waiting={waiting}
          onLogged={onLogged}
        />
      ) : null}
    </Sheet>
  )
}

/** Someone who is not on the pitch, as one row to tap. */
function Row({
  playerId,
  squad,
  mark,
  chosen,
  onPick,
}: {
  playerId: PlayerId
  squad: Squad
  mark?: ReactNode
  chosen: boolean
  onPick: () => void
}) {
  const player = squad.byId.get(playerId)
  return (
    <li>
      <button
        type="button"
        aria-pressed={chosen}
        data-testid={`lineup-in-${playerId}`}
        onClick={onPick}
        className={cn(
          'flex min-h-11 w-full items-center gap-2 rounded-xl border-2 px-2 text-left hover:bg-surface-muted',
          chosen ? 'border-action' : 'border-transparent',
        )}
      >
        {player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : null}
        <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(squad, playerId)}</span>
        {mark === undefined ? null : (
          <span className="shrink-0 text-sm text-text-muted tabular-nums">{mark}</span>
        )}
      </button>
    </li>
  )
}

function Group({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-1">
      <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  )
}

function Body({
  match,
  events,
  squad,
  first,
  waiting,
  onLogged,
}: {
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  first: Side
  waiting: readonly PlayerId[] | undefined
  onLogged: (() => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const sideTeams = useSideTeams(match)
  const [side, setSide] = useState<Side>(first)
  /* Someone on the pitch, picked to move, to trade places or to leave. */
  const [selected, setSelected] = useState<PlayerId>()
  /* Someone coming into a side that is full: "No lugar de quem?". */
  const [asking, setAsking] = useState<PlayerId>()
  const [minute, setMinute] = useState('')
  const [othersOpen, setOthersOpen] = useState(false)
  /* The selected player while arrow keys move them: one line once the hand rests. */
  const [nudged, setNudged] = useState<{ playerId: PlayerId; spot: Spot }>()
  const area = useRef<HTMLElement | null>(null)
  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  const team = side === 'home' ? home : away
  const other = side === 'home' ? away : home
  const size = team?.lineup.slots.length ?? 2
  const formations = useFormationOptions(Math.min(11, Math.max(2, size)))
  const settle = useSettled(function settled(at: { playerId: PlayerId; spot: Spot }): void {
    setNudged(undefined)
    stand(at.playerId, at.spot)
  })
  if (!home || !away || !team || !other) return null

  const { lineup } = team
  const live = match.status === 'live'
  const inSquad = new Set(squadOf(lineup))
  const otherPitch = new Set(startersOf(other.lineup))
  const free = lineup.slots.includes(null)
  const tracked = effectiveEvents(events).some(
    (event) =>
      event.type === 'substitution' && event.teamId === team.id && isSubstitution(event.change),
  )
  const played = new Set(participantsOf(match, events)[side])
  const lent = new Set(reinforcementsOf(team))
  function mayComeIn(id: PlayerId): boolean {
    return !inSquad.has(id) && !otherPitch.has(id)
  }
  const pelada = match.context.kind === 'session'
  /* With no lineups kept there is no line: whoever may play, as they are listed. */
  const line = waiting !== undefined && waiting.length > 0 ? waiting : undefined
  const own = sideTeams[side].own ?? []
  /* A pelada: the people outside, then the other side's bench. A championship: the roster, then anyone as a reforco. */
  const outside = pelada
    ? (line ?? squad.poolIds).filter((id) => mayComeIn(id) && !other.lineup.bench.includes(id))
    : own.filter(mayComeIn)
  const others = pelada
    ? other.lineup.bench.filter(mayComeIn)
    : squad.poolIds.filter(
        (id) => mayComeIn(id) && !own.includes(id) && !other.lineup.bench.includes(id),
      )

  function log(change: LineupChange): void {
    const typed = MatchMinute.safeParse(Number(minute))
    void recordSubstitution({
      matchId: match.id,
      teamId: team?.id ?? match.homeTeamId,
      change,
      /* Live, the clock says the minute. Afterwards, only a typed one counts. */
      ...(live ? {} : { minute: typed.success ? typed.data : null }),
    })
    setSelected(undefined)
    setAsking(undefined)
    onLogged?.()
  }
  function arrange(next: Pick<Lineup, 'formation' | 'slots' | 'spots'>): void {
    log({
      kind: 'arrange',
      formation: next.formation,
      slots: next.slots,
      ...(next.spots === undefined ? {} : { spots: next.spots }),
    })
  }
  /** Puts someone of the pitch at a point of it: everyone stands where they are, they move. */
  function stand(playerId: PlayerId, spot: Spot): void {
    const index = lineup.slots.indexOf(playerId)
    /* The board's own move: the formation is read again from where people stand, the places re-ordered. */
    const next = index < 0 ? undefined : placeAt(lineup, index, spot)
    if (next) arrange(next)
  }
  function tapPitch(playerId: PlayerId): void {
    if (asking !== undefined) {
      log({ kind: 'swap', outId: playerId, inId: asking })
    } else if (selected === undefined || selected === playerId) {
      setSelected(selected === playerId ? undefined : playerId)
    } else {
      log({ kind: 'position', playerId: selected, withId: playerId })
    }
  }
  function tapEmpty(index: number): void {
    if (selected === undefined) return
    const slots = lineup.slots.map((id) => (id === selected ? null : id))
    slots[index] = selected
    arrange({ formation: lineup.formation, slots, spots: lineup.spots })
  }
  function tapReserve(playerId: PlayerId): void {
    if (selected !== undefined) log({ kind: 'swap', outId: selected, inId: playerId })
    else if (free) log({ kind: 'in', inId: playerId })
    else setAsking(asking === playerId ? undefined : playerId)
  }
  function onArrow(event: KeyboardEvent, playerId: PlayerId): void {
    const step = arrows[event.key]
    if (!step) return
    event.preventDefault()
    const from =
      nudged?.playerId === playerId
        ? nudged.spot
        : (spotsOf(lineup)[lineup.slots.indexOf(playerId)] ?? { x: 50, y: 50 })
    const by = event.shiftKey ? bigNudge : nudge
    const spot = {
      x: Math.min(100, Math.max(0, from.x + step.x * by)),
      y: Math.min(100, Math.max(0, from.y + step.y * by)),
    }
    setNudged({ playerId, spot })
    settle({ playerId, spot })
  }

  function place({ index, position, playerId }: PitchPlace): ReactNode {
    if (playerId === null) {
      return (
        <button
          type="button"
          disabled={selected === undefined}
          data-testid={`lineup-place-${String(index)}`}
          onClick={() => {
            tapEmpty(index)
          }}
          className={cn(
            'flex size-12 items-center justify-center rounded-full border-2 border-dashed text-xs font-bold',
            selected === undefined ? 'border-pitch-line' : 'border-on-pitch',
          )}
        >
          <FormattedMessage id={`position.short.${position}`} />
          <span className="sr-only">
            <FormattedMessage id="lineupSheet.place.empty" />
          </span>
        </button>
      )
    }
    const player = squad.byId.get(playerId)
    const chosen = selected === playerId
    return (
      <button
        type="button"
        aria-pressed={chosen}
        data-testid={`lineup-out-${playerId}`}
        onClick={() => {
          tapPitch(playerId)
        }}
        onKeyDown={(event) => {
          if (chosen) onArrow(event, playerId)
        }}
        className={cn(
          'flex w-full max-w-20 min-w-0 flex-col items-center gap-0.5 rounded-xl border-2 p-1',
          chosen ? 'border-current' : 'border-transparent',
          asking !== undefined && 'border-dashed border-current',
        )}
      >
        {player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : null}
        <span className="max-w-full truncate text-xs leading-tight font-semibold">
          {player?.player.nickname ?? player?.player.firstName ?? nameOf(squad, playerId)}
        </span>
      </button>
    )
  }

  const title = intl.formatMessage({ id: 'lineupSheet.title' })
  const asked = asking === undefined ? undefined : nameOf(squad, asking)
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label={intl.formatMessage({ id: 'play.card.team' })}
        value={side}
        onValueChange={(next) => {
          setSide(next)
          setSelected(undefined)
          setAsking(undefined)
        }}
        options={[
          { value: 'home', label: teamName(home) },
          { value: 'away', label: teamName(away) },
        ]}
      />
      {live ? null : (
        <TextField
          label={intl.formatMessage({ id: 'event.minute' })}
          help={intl.formatMessage({ id: 'event.minute.hint' })}
          inputMode="numeric"
          value={minute}
          data-testid="sub-minute"
          onChange={(event) => {
            setMinute(event.target.value)
          }}
        />
      )}
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Combobox
            label={intl.formatMessage({ id: 'lineupSheet.formation' })}
            required
            value={formationText(lineup.formation)}
            data-testid="lineup-formation"
            options={formations}
            onValueChange={(text) => {
              const formation = formationsFor(size).find((row) => formationText(row) === text)
              if (!formation || text === formationText(lineup.formation)) return
              const next = reshapeLineup(lineup, formation)
              arrange({ formation: next.formation, slots: next.slots })
            }}
          />
        </div>
        {/* Only while it plays: a finished match keeps the shirt it was played in. */}
        {live ? <SideColour match={match} side={side} sheet={team} /> : null}
        <FieldHelp label={title} help={intl.formatMessage({ id: 'lineupSheet.help' })} />
      </div>
      <div
        role="group"
        aria-label={intl.formatMessage({ id: 'lineupSheet.pitch' }, { team: teamName(team) })}
        className="overflow-hidden rounded-2xl"
        data-testid={`lineup-pitch-${side}`}
      >
        <Pitch
          lineup={lineup}
          free
          renderPlace={place}
          areaRef={(element) => {
            area.current = element
          }}
          moving={
            nudged === undefined
              ? undefined
              : { index: lineup.slots.indexOf(nudged.playerId), spot: nudged.spot }
          }
          onAreaClick={
            selected === undefined
              ? undefined
              : (point) => {
                  const spot = area.current && spotIn(area.current, point)
                  if (spot) stand(selected, spot)
                }
          }
          className="min-h-96"
        />
      </div>

      {/* What the next tap does, said where the thumb is. */}
      {selected === undefined ? null : (
        <div className="flex items-center gap-2" data-testid="lineup-selected">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold" role="status">
            <FormattedMessage
              id="lineupSheet.selected"
              values={{ name: nameOf(squad, selected) }}
            />
          </p>
          <Button
            variant="secondary"
            size="sm"
            data-testid="lineup-out-alone"
            onClick={() => {
              log({ kind: 'out', outId: selected })
            }}
          >
            <FormattedMessage id="lineupSheet.outAlone" />
          </Button>
        </div>
      )}
      {asking === undefined ? null : (
        <div
          className="flex flex-col gap-2 rounded-2xl border-2 border-border p-3"
          data-testid="lineup-asking"
        >
          <p className="text-sm font-semibold" role="status">
            <FormattedMessage id="lineupSheet.replace.ask" values={{ name: asked }} />
          </p>
          <div className="flex flex-wrap gap-2">
            {inSquad.has(asking) ? null : (
              <Button
                variant="secondary"
                size="sm"
                data-testid="lineup-join"
                onClick={() => {
                  log({ kind: 'join', inId: asking })
                }}
              >
                <FormattedMessage id="lineupSheet.bench.join" />
              </Button>
            )}
            {/* On a side whose substitutions are logged: they came in, for nobody we know of. */}
            {inSquad.has(asking) && tracked ? (
              <Button
                variant="secondary"
                size="sm"
                data-testid="lineup-came-in"
                onClick={() => {
                  log({ kind: 'in', inId: asking })
                }}
              >
                <FormattedMessage id="lineupSheet.unknown" />
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setAsking(undefined)
              }}
            >
              <FormattedMessage id="common.cancel" />
            </Button>
          </div>
        </div>
      )}

      {lineup.bench.length === 0 ? null : (
        <Group title={<FormattedMessage id="lineupSheet.bench" />}>
          {lineup.bench.map((id) => (
            <Row
              key={id}
              playerId={id}
              squad={squad}
              chosen={asking === id}
              mark={
                tracked && !played.has(id) ? (
                  <FormattedMessage id="lineupSheet.notIn" />
                ) : lent.has(id) ? (
                  <FormattedMessage id="lineupSheet.reinforcement" />
                ) : undefined
              }
              onPick={() => {
                tapReserve(id)
              }}
            />
          ))}
        </Group>
      )}
      {outside.length === 0 ? null : (
        <Group
          title={<FormattedMessage id={pelada ? 'lineupSheet.outside' : 'lineupSheet.roster'} />}
        >
          {outside.map((id, index) => (
            <Row
              key={id}
              playerId={id}
              squad={squad}
              chosen={asking === id}
              mark={
                line === undefined ? undefined : (
                  <FormattedMessage id="lineupSheet.turn" values={{ turn: index + 1 }} />
                )
              }
              onPick={() => {
                tapReserve(id)
              }}
            />
          ))}
        </Group>
      )}
      {others.length === 0 ? null : (
        <section className="flex min-w-0 flex-col gap-1">
          <button
            type="button"
            aria-expanded={othersOpen}
            data-testid="lineup-others"
            onClick={() => {
              setOthersOpen(!othersOpen)
            }}
            className="flex min-h-11 items-center justify-between gap-2 text-left text-xs font-semibold tracking-wide text-text-muted uppercase"
          >
            <FormattedMessage id={pelada ? 'lineupSheet.others' : 'lineupSheet.reinforcement'} />
            <ChevronDown
              aria-hidden="true"
              className={cn('size-4 transition-transform', othersOpen && 'rotate-180')}
            />
          </button>
          {othersOpen ? (
            <ul className="flex flex-col">
              {others.map((id) => (
                <Row
                  key={id}
                  playerId={id}
                  squad={squad}
                  chosen={asking === id}
                  onPick={() => {
                    tapReserve(id)
                  }}
                />
              ))}
            </ul>
          ) : null}
        </section>
      )}
      <p className="text-sm text-text-muted" data-testid="lineup-played">
        {tracked && lineup.bench.length > 0 ? (
          <FormattedMessage
            id="lineupSheet.played.of"
            values={{ count: played.size, total: inSquad.size }}
          />
        ) : (
          <FormattedMessage id="lineupSheet.played" values={{ count: played.size }} />
        )}
      </p>
    </div>
  )
}
