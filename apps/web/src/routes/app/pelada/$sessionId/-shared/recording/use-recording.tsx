import { type MatchId } from '@repo/domain'
import { useMemo, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { LogEvent, type LogDraft } from '../../../../-shared/match/log-event'
import { TallySheet } from '../tally-sheet'
import { type SessionDay } from '../use-session-day'
import { MatchPickerSheet, pickableMatches, type Pickable } from './match-picker-sheet'
import { RecordMatchSheet, type RecordKind } from './record-match-sheet'

/**
 * The ways of writing a day down after the fact (its total, a match's score,
 * one event of a match), for every screen that offers them: the sheets are
 * mounted once and the screen only places the buttons.
 */
export type Recording = {
  /** The day's total and, optionally, who scored. */
  tally: () => void
  /** The score of a match already played. */
  result: () => void
  /** A match already played, logged in full on its own screen once its teams are picked. */
  match: () => void
  /** An event in one of the day's matches; absent while the day has none. */
  event: (() => void) | undefined
  /** An event in this match, without asking which. */
  eventIn: (matchId: MatchId, number: number) => void
  /** Rendered once by the screen, anywhere. */
  sheets: ReactNode
}

export function useRecording(day: SessionDay): Recording {
  const intl = useIntl()
  const { session, play, squad } = day
  /* The kind stays while the sheet slides out, so its title does not change on the way. */
  const [recording, setRecording] = useState<{ open: boolean; kind: RecordKind }>({
    open: false,
    kind: 'score',
  })
  const [tallying, setTallying] = useState(false)
  const [picking, setPicking] = useState(false)
  const [logging, setLogging] = useState<{ matchId: MatchId; number: number; draft: LogDraft }>()
  const loggingMatch = play.matches.find((match) => match.id === logging?.matchId)
  const pickable = useMemo(() => pickableMatches(play.matches), [play.matches])

  function eventIn(matchId: MatchId, number: number): void {
    setPicking(false)
    setLogging({ matchId, number, draft: { step: 'pick' } })
  }
  function pick({ match, number }: Pickable): void {
    eventIn(match.id, number)
  }

  return {
    tally: () => {
      setTallying(true)
    },
    result: () => {
      setRecording({ open: true, kind: 'score' })
    },
    match: () => {
      setRecording({ open: true, kind: 'match' })
    },
    event:
      pickable.length === 0
        ? undefined
        : () => {
            // With one match there is nothing to ask.
            const [only, ...others] = pickable
            if (only !== undefined && others.length === 0) pick(only)
            else setPicking(true)
          },
    eventIn,
    sheets: (
      <>
        <RecordMatchSheet
          open={recording.open}
          onOpenChange={(open) => {
            setRecording({ ...recording, open })
          }}
          day={day}
          kind={recording.kind}
          onEvents={eventIn}
        />
        <MatchPickerSheet
          open={picking}
          onOpenChange={setPicking}
          matches={pickable}
          eventsByMatch={play.eventsByMatch}
          onPick={pick}
        />
        {loggingMatch && logging ? (
          <LogEvent
            draft={logging.draft}
            onDraftChange={(draft) => {
              setLogging(draft === undefined ? undefined : { ...logging, draft })
            }}
            match={loggingMatch}
            events={play.eventsByMatch.get(loggingMatch.id) ?? []}
            squad={squad}
            session={session}
            subject={intl.formatMessage({ id: 'match.title' }, { number: logging.number })}
          />
        ) : null}
        <TallySheet
          open={tallying}
          onOpenChange={setTallying}
          sessionId={session.id}
          play={play}
          squad={squad}
        />
      </>
    ),
  }
}
