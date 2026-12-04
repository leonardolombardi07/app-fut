import {
  matchPlaceAt,
  placeCourts,
  sessionPlaces,
  squadOf,
  sides,
  type MatchPlace,
  type PlayerId,
  type Side,
  type Venue,
  type Places,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { Volleyball } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { recordMatch, useVenues } from '@/lib/data'
import { MatchUpPicker } from '../match-up/match-up-picker'
import { useMatchUp } from '../match-up/use-match-up'
import { type SessionDay } from '../use-session-day'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { nameOf } from '../../../../-shared/use-squad'

/**
 * What is being written down: `score`, the result alone and as much more as
 * is known; `match`, only who played, then the match's own screen for the
 * lines, their minutes and the rest.
 */
export type RecordKind = 'score' | 'match'

/**
 * A match that already happened. As a score, the score alone is enough and is
 * on top; who scored and who played are there for whoever wants them. As a
 * match, the teams are picked here and everything else is logged on the
 * match's screen, which opens once it is saved.
 */
export function RecordMatchSheet({
  open,
  onOpenChange,
  day,
  kind,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  day: SessionDay
  kind: RecordKind
}) {
  const intl = useIntl()
  /* A fresh form for each match, also when several are entered in a row. */
  const [round, setRound] = useState(0)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={intl.formatMessage({ id: 'record.title' }, { number: day.play.matches.length + 1 })}
      description={intl.formatMessage({
        id: kind === 'score' ? 'record.description' : 'record.match.description',
      })}
      testId={`record-sheet-${kind}`}
    >
      {open ? (
        kind === 'score' ? (
          <Form
            key={round}
            day={day}
            onSaved={(another) => {
              if (another) setRound(round + 1)
              else onOpenChange(false)
            }}
          />
        ) : (
          <MatchForm
            day={day}
            onSaved={() => {
              onOpenChange(false)
            }}
          />
        )
      ) : null}
    </Sheet>
  )
}

/**
 * Where the match was: the default until said otherwise, which the server
 * stamps, so the common case costs nothing. A place taken out of the
 * session's places meanwhile (from "Editar locais") is no longer chosen.
 */
function usePlace(day: SessionDay) {
  const { session } = day
  const venues = useVenues()
  const [chosen, setChosen] = useState<MatchPlace>()
  const places = sessionPlaces(session)
  const place = chosen !== undefined && inUse(venues, places, chosen) ? chosen : undefined
  return {
    place,
    line: (
      <MatchPlaceLine
        venues={venues}
        places={places}
        value={place ?? matchPlaceAt(session.venueId, session.courtId)}
        onChange={setChosen}
        edit={day.can('session.manage') ? { kind: 'session', session } : undefined}
        testId="record-place"
      />
    ),
  }
}

function inUse(venues: readonly Venue[], places: Places, place: MatchPlace): boolean {
  return placeCourts(venues, places).some(
    ({ venue, courts }) =>
      venue.id === place.venueId &&
      (place.courtId === undefined || courts.some((court) => court.id === place.courtId)),
  )
}

/** Who played, then on to the match's screen to log the rest there. */
function MatchForm({ day, onSaved }: { day: SessionDay; onSaved: () => void }) {
  const { session, play, squad, bonds } = day
  const navigate = useNavigate()
  const matchUp = useMatchUp({ session, play, squad, bonds, mode: 'afterwards', pickTeams: true })
  const { place, line } = usePlace(day)
  const [saving, setSaving] = useState(false)

  function save(): void {
    setSaving(true)
    /* No goals yet: the score is read from the lines logged on the match's screen. */
    void recordMatch({
      sessionId: session.id,
      ...matchUp.pair,
      goals: [],
      ...(place === undefined ? {} : { place }),
    }).then((matchId) => {
      setSaving(false)
      if (matchId === undefined) return
      onSaved()
      void navigate({
        to: '/app/pelada/$sessionId/partidas/$matchId',
        params: { sessionId: session.id, matchId },
      })
    })
  }

  return (
    <div className="flex flex-col gap-4" data-testid="record-full-match">
      <MatchUpPicker matchUp={matchUp} squad={squad} bonds={bonds} layout="select" />
      {line}
      <SheetFooter>
        <Button fullWidth pending={saving} data-testid="record-match-continue" onClick={save}>
          <FormattedMessage id="record.match.save" />
        </Button>
      </SheetFooter>
    </div>
  )
}

/** One named goal: who scored it, or with `own` who put it in their own net from the other side. */
type Named = { playerId: PlayerId; own: boolean }

const noScorers: Record<Side, Named[]> = { home: [], away: [] }

function otherSide(side: Side): Side {
  return side === 'home' ? 'away' : 'home'
}

function Form({ day, onSaved }: { day: SessionDay; onSaved: (another: boolean) => void }) {
  const intl = useIntl()
  const { session, play, squad, bonds } = day
  const matchUp = useMatchUp({ session, play, squad, bonds, mode: 'afterwards' })
  const [score, setScore] = useState<Record<Side, number>>({ home: 0, away: 0 })
  /* One entry per named goal, so the same player can score twice. */
  const [scorers, setScorers] = useState(noScorers)
  const [naming, setNaming] = useState(false)
  const [saving, setSaving] = useState(false)
  const { place, line } = usePlace(day)
  const { pair } = matchUp

  function candidates(side: Side): readonly PlayerId[] {
    const members = squadOf(pair[side].lineup)
    /* With no lineup it could have been anyone who was there. */
    return members.length > 0 ? members : squad.poolIds
  }
  /* Changing the lineup forgets scorers who are no longer on that side. */
  function namedFor(side: Side): Named[] {
    const allowed = new Set(candidates(side))
    const against = new Set(candidates(otherSide(side)))
    return scorers[side].filter((goal) =>
      goal.own ? against.has(goal.playerId) : allowed.has(goal.playerId),
    )
  }

  function save(another: boolean): void {
    setSaving(true)
    const goals = sides.flatMap((side) => {
      const named = namedFor(side)
      return Array.from({ length: Math.max(score[side], named.length) }, (_, index) => {
        const goal = named[index]
        return {
          teamId: pair[side].id,
          ...(goal === undefined ? {} : { scorerId: goal.playerId }),
          ...(goal?.own === true ? { ownGoal: true as const } : {}),
        }
      })
    })
    void recordMatch({
      sessionId: session.id,
      ...pair,
      goals,
      ...(place === undefined ? {} : { place }),
    }).then((saved) => {
      setSaving(false)
      if (saved !== undefined) onSaved(another)
    })
  }

  return (
    /* Wide, the score and its scorers beside who played; narrow, the score first. */
    <div className="@container" data-testid="record-match">
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-3 @2xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          {sides.map((side) => {
            const team = pair[side]
            const named = namedFor(side)
            return (
              <Stepper
                key={side}
                label={team.name}
                decreaseLabel={intl.formatMessage({ id: 'record.less' }, { team: team.name })}
                increaseLabel={intl.formatMessage({ id: 'record.more' }, { team: team.name })}
                min={named.length}
                max={50}
                value={Math.max(score[side], named.length)}
                testId={`record-${side}`}
                onValueChange={(value) => {
                  setScore({ ...score, [side]: value })
                }}
              />
            )
          })}

          <Button
            variant="secondary"
            aria-expanded={naming}
            data-testid="record-scorers"
            onClick={() => {
              setNaming(!naming)
            }}
          >
            <FormattedMessage id="record.scorers" />
          </Button>
          {naming
            ? sides.map((side) => {
                const named = namedFor(side)
                return (
                  <section key={side} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">{pair[side].name}</h3>
                      {named.length === 0 ? null : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setScorers({ ...scorers, [side]: named.slice(0, -1) })
                          }}
                        >
                          <FormattedMessage id="record.scorers.undo" />
                        </Button>
                      )}
                    </div>
                    <ul className="flex flex-wrap gap-1.5">
                      {candidates(side).map((id) => {
                        const count = named.filter(
                          (goal) => !goal.own && goal.playerId === id,
                        ).length
                        return (
                          <li key={id}>
                            <Button
                              size="sm"
                              variant={count > 0 ? 'primary' : 'secondary'}
                              className="min-h-11"
                              data-testid={`record-scorer-${side}-${id}`}
                              onClick={() => {
                                setScorers({
                                  ...scorers,
                                  [side]: [...named, { playerId: id, own: false }],
                                })
                              }}
                            >
                              {nameOf(squad, id)}
                              {count > 0 ? <span>{count}</span> : null}
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                    <details className="text-sm">
                      <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-text-muted">
                        <Volleyball aria-hidden="true" className="size-4 text-danger" />
                        <FormattedMessage
                          id="record.ownGoals"
                          values={{ team: pair[otherSide(side)].name }}
                        />
                      </summary>
                      <ul className="flex flex-wrap gap-1.5 pt-1">
                        {candidates(otherSide(side)).map((id) => {
                          const count = named.filter(
                            (goal) => goal.own && goal.playerId === id,
                          ).length
                          return (
                            <li key={id}>
                              <Button
                                size="sm"
                                variant={count > 0 ? 'danger' : 'secondary'}
                                className="min-h-11"
                                data-testid={`record-own-goal-${side}-${id}`}
                                onClick={() => {
                                  setScorers({
                                    ...scorers,
                                    [side]: [...named, { playerId: id, own: true }],
                                  })
                                }}
                              >
                                {nameOf(squad, id)}
                                {count > 0 ? <span>{count}</span> : null}
                              </Button>
                            </li>
                          )
                        })}
                      </ul>
                    </details>
                  </section>
                )
              })
            : null}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <MatchUpPicker matchUp={matchUp} squad={squad} bonds={bonds} layout="select" />
          {line}
        </div>
      </div>

      <SheetFooter>
        <Button
          fullWidth
          pending={saving}
          data-testid="record-save"
          onClick={() => {
            save(false)
          }}
        >
          <FormattedMessage id="record.save" />
        </Button>
        <Button
          variant="ghost"
          disabled={saving}
          data-testid="record-save-another"
          onClick={() => {
            save(true)
          }}
        >
          <FormattedMessage id="record.saveAnother" />
        </Button>
      </SheetFooter>
    </div>
  )
}
