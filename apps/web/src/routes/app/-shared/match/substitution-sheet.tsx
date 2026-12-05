import {
  MatchMinute,
  sideNow,
  startersOf,
  type LineupChange,
  type Match,
  type MatchEvent,
  type PlayerId,
  type Side,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { recordSubstitution } from '@/lib/data'
import { cn } from '@/lib/cn'
import { nameOf, type Squad } from '../use-squad'
import { useTeamName } from '@/lib/team-label'

/**
 * A substitution in two taps: who goes out, then who comes in. It saves on the
 * second tap, with no form to confirm: on court there is no time for one.
 */
export function SubstitutionSheet({
  open,
  onOpenChange,
  match,
  events,
  squad,
  onLogged,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  onLogged?: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'sub.title' })}
      description={intl.formatMessage({ id: 'sub.description' })}
    >
      {open ? (
        <Form
          match={match}
          events={events}
          squad={squad}
          onDone={() => {
            onOpenChange(false)
            onLogged?.()
          }}
        />
      ) : null}
    </Sheet>
  )
}

const choiceClass =
  'flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border-2 px-3 text-left font-semibold'

function Form({
  match,
  events,
  squad,
  onDone,
}: {
  match: Match
  events: readonly MatchEvent[]
  squad: Squad
  onDone: () => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [side, setSide] = useState<Side>('home')
  const [outId, setOutId] = useState<PlayerId>()
  const [minute, setMinute] = useState('')
  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  if (!home || !away) return null

  const team = side === 'home' ? home : away
  const other = side === 'home' ? away : home
  const onPitch = startersOf(team.lineup)
  const otherPitch = new Set(startersOf(other.lineup))
  /* The bench first, then whoever waits or was lent by the other bench. */
  const reserves = [
    ...team.lineup.bench,
    ...squad.poolIds.filter((id) => !team.lineup.bench.includes(id)),
  ].filter((id) => !onPitch.includes(id) && !otherPitch.has(id))
  const free = team.lineup.slots.includes(null)
  const live = match.status === 'live'

  function log(change: LineupChange): void {
    const typed = MatchMinute.safeParse(Number(minute))
    void recordSubstitution({
      matchId: match.id,
      teamId: team.id,
      change,
      /* Live, the clock says the minute. Afterwards, only a typed one counts. */
      ...(live ? {} : { minute: typed.success ? typed.data : null }),
    })
    onDone()
  }

  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label={intl.formatMessage({ id: 'play.card.team' })}
        value={side}
        onValueChange={(next) => {
          setSide(next)
          setOutId(undefined)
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
      <div className="grid grid-cols-2 items-start gap-3">
        <section className="flex min-w-0 flex-col gap-1.5">
          <h3 className="text-sm font-semibold">
            <FormattedMessage id="sub.out" />
          </h3>
          {onPitch.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === outId}
              data-testid={`sub-out-${id}`}
              className={cn(
                choiceClass,
                id === outId ? 'border-action bg-action text-on-action' : 'border-border',
              )}
              onClick={() => {
                if (outId !== undefined && id !== outId) {
                  log({ kind: 'position', playerId: outId, withId: id })
                } else {
                  setOutId(id === outId ? undefined : id)
                }
              }}
            >
              <span className="truncate">{nameOf(squad, id)}</span>
              {team.lineup.slots[0] === id ? (
                <span className="shrink-0 text-xs">
                  <FormattedMessage id="slot.GK" />
                </span>
              ) : null}
            </button>
          ))}
        </section>
        <section className="flex min-w-0 flex-col gap-1.5">
          <h3 className="text-sm font-semibold">
            <FormattedMessage id="sub.in" />
          </h3>
          {reserves.map((id) => (
            <button
              key={id}
              type="button"
              disabled={outId === undefined && !free}
              data-testid={`sub-in-${id}`}
              className={cn(choiceClass, 'border-border disabled:opacity-50')}
              onClick={() => {
                log(
                  outId === undefined
                    ? { kind: 'in', inId: id }
                    : { kind: 'swap', outId, inId: id },
                )
              }}
            >
              <span className="truncate">{nameOf(squad, id)}</span>
            </button>
          ))}
          {outId === undefined ? null : (
            <button
              type="button"
              data-testid="sub-nobody"
              className={cn(choiceClass, 'border-dashed border-border')}
              onClick={() => {
                log({ kind: 'out', outId })
              }}
            >
              <FormattedMessage id="sub.nobody" />
            </button>
          )}
        </section>
      </div>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="sub.position" />
      </p>
    </div>
  )
}
