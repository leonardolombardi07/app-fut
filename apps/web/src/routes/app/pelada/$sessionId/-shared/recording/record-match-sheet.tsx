import {
  matchPlaceAt,
  placeCourts,
  sessionPlaces,
  squadOf,
  type MatchId,
  type MatchPlace,
  type PlayerId,
  type TeamSheet,
  type Venue,
  type Places,
} from '@repo/domain'
import { useNavigate } from '@tanstack/react-router'
import { ListPlus } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { recordMatch, useVenues } from '@/lib/data'
import { MatchUpPicker } from '../match-up/match-up-picker'
import { useMatchUp } from '../match-up/use-match-up'
import { type SessionDay } from '../use-session-day'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { ScoreEntry, useScoreEntry } from './score-entry'
import { useSessionDeciders } from '../session-deciders'
import { DeciderFields } from '../../../../-shared/match/deciders/decider-fields'
import {
  deciderInputOf,
  draftProblem,
  emptyDecider,
  extraGoalsOf,
  withinScore,
  type DeciderDraft,
} from '../../../../-shared/match/deciders/decider-draft'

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
  onEvents,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  day: SessionDay
  kind: RecordKind
  /** Goes on to log any other line of the match just saved (cards, moments, substitutions). */
  onEvents: (matchId: MatchId, number: number) => void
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
            onSaved={(next, matchId) => {
              if (next === 'another') {
                setRound(round + 1)
                return
              }
              onOpenChange(false)
              if (next === 'events') onEvents(matchId, day.play.matches.length + 1)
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
      <MatchUpPicker matchUp={matchUp} squad={squad} bonds={bonds} />
      {line}
      <SheetFooter>
        <Button fullWidth pending={saving} data-testid="record-match-continue" onClick={save}>
          <FormattedMessage id="record.match.save" />
        </Button>
      </SheetFooter>
    </div>
  )
}

/** What follows a save: closing, a fresh form for the next match, or the match's other lines. */
type AfterSave = 'close' | 'another' | 'events'

/** A long label wraps onto a second line instead of pushing its neighbour out. */
const alternative = 'min-h-11 px-2 py-1 leading-tight whitespace-normal'

function Form({
  day,
  onSaved,
}: {
  day: SessionDay
  onSaved: (next: AfterSave, matchId: MatchId) => void
}) {
  const { session, play, squad, bonds } = day
  const matchUp = useMatchUp({ session, play, squad, bonds, mode: 'afterwards' })
  const [saving, setSaving] = useState(false)
  const { place, line } = usePlace(day)
  const { pair } = matchUp
  const teams = { home: pair.home, away: pair.away }
  const people = { home: candidates(pair.home), away: candidates(pair.away) }
  const entry = useScoreEntry(people)
  const deciders = useSessionDeciders(session)
  const [stored, setDecider] = useState<DeciderDraft>(emptyDecider)
  const { score } = entry
  const decider = withinScore(stored, score)
  const level = score.home === score.away
  const problem = draftProblem(decider, level)

  function candidates(team: TeamSheet): readonly PlayerId[] {
    const members = squadOf(team.lineup)
    /* With no lineup it could have been anyone who was there. */
    return members.length > 0 ? members : squad.poolIds
  }

  function save(next: AfterSave): void {
    setSaving(true)
    void recordMatch({
      sessionId: session.id,
      ...pair,
      goals: entry.goals(teams, extraGoalsOf(decider)),
      ...(place === undefined ? {} : { place }),
      ...deciderInputOf(
        decider,
        { home: pair.home.id, away: pair.away.id },
        { level, goalsCreated: true, bestOf: deciders.defaults.bestOf },
      ),
    }).then((matchId) => {
      setSaving(false)
      if (matchId !== undefined) onSaved(next, matchId)
    })
  }

  return (
    /*
     * Who played first, because it decides whose names are below; then the
     * score, which is enough by itself, and who scored.
     */
    <div className="@container flex flex-col gap-4" data-testid="record-match">
      <div className="grid grid-cols-1 items-end gap-x-6 gap-y-3 @xl:grid-cols-2">
        <MatchUpPicker
          matchUp={matchUp}
          squad={squad}
          bonds={bonds}
          preview={false}
        />
        <div className="flex min-h-11 items-center">{line}</div>
      </div>
      <ScoreEntry entry={entry} teams={teams} people={people} squad={squad} />
      <DeciderFields
        draft={decider}
        onChange={setDecider}
        score={score}
        level={level}
        autoOpen={
          level &&
          score.home + score.away > 0 &&
          (deciders.rule.then === 'shootout' || deciders.rule.extraTime !== undefined)
        }
        teams={teams}
        people={people}
        squad={squad}
        goalsCreated
        society={deciders.defaults.society}
        bestOf={deciders.defaults.bestOf}
      />

      <SheetFooter>
        <Button
          fullWidth
          pending={saving}
          disabled={problem !== undefined}
          data-testid="record-save"
          onClick={() => {
            save('close')
          }}
        >
          <FormattedMessage
            id={
              problem === 'level'
                ? 'deciderFields.problem.level'
                : problem === 'open'
                  ? 'deciderFields.problem.open'
                  : 'record.save'
            }
          />
        </Button>
        {/* Side by side, so the footer stays short on a phone and the players stay in reach. */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="ghost"
            size="sm"
            className={alternative}
            disabled={saving || problem !== undefined}
            data-testid="record-save-another"
            onClick={() => {
              save('another')
            }}
          >
            <FormattedMessage id="record.saveAnother" />
          </Button>
          {/* Cards, moments, substitutions: logged on the saved match, one by one, as on its screen. */}
          <Button
            variant="ghost"
            size="sm"
            className={alternative}
            disabled={saving || problem !== undefined}
            data-testid="record-save-events"
            onClick={() => {
              save('events')
            }}
          >
            <ListPlus aria-hidden="true" className="size-4 shrink-0" />
            <FormattedMessage id="record.saveEvents" />
          </Button>
        </div>
      </SheetFooter>
    </div>
  )
}
