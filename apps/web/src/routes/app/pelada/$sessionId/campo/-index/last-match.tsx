import { matchResultOf, sideStart, type Match, type MatchEvent, type TeamSheet } from '@repo/domain'
import { Goal, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TeamBadge } from '@/components/ui/team-badge'
import { reopenMatch, teamPicture } from '@/lib/data'
import { noteText, useResultNote } from '@/lib/match-result'
import { scoreText, space } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { buzz } from '../../../../-shared/match/buzz'
import { useSessionDeciders } from '../../-shared/session-deciders'
import { type SessionDay } from '../../-shared/use-session-day'
import { DecideSheet } from './decide-sheet'

/**
 * The match just ended, in one line: both shirts, the score and what settled
 * it. While the day is live the whole card is the way back into the match
 * ("Fim de jogo" is one big button with no question, so a slip is put right
 * where the result is), and back in the match a level score is asked about
 * again. A level match that cannot be reopened (written down afterwards) keeps
 * the shoot-out beside its result.
 */
export function LastMatch({
  day,
  match,
  events,
}: {
  day: SessionDay
  match: Match
  events: readonly MatchEvent[]
}) {
  const teamName = useTeamName()
  const note = useResultNote()
  const { session, squad } = day
  const deciders = useSessionDeciders(session)
  const [deciding, setDeciding] = useState(false)
  const home = sideStart(match, events, 'home')
  const away = sideStart(match, events, 'away')
  const result = matchResultOf(match, events)
  const { score } = result
  if (!home || !away) return null

  const names = { home: teamName(home), away: teamName(away) }
  const settled = noteText(note(result, names))
  const live = session.status === 'live'
  const reopens = live && match.startedAt !== undefined
  const undecided = live && score.home === score.away && result.decider === undefined

  function badge(team: TeamSheet) {
    return (
      <TeamBadge
        colours={team.colours}
        picture={teamPicture(team)}
        name={teamName(team)}
        size="sm"
      />
    )
  }

  const line = (
    <>
      <span className="shrink-0 text-xs font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="play.last.kicker" />
      </span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <span className="min-w-0 truncate font-semibold">{names.home}</span>
        {badge(home)}
      </span>
      <span className="flex shrink-0 flex-col items-center">
        <span className="font-display text-3xl leading-none" data-testid="last-score">
          {scoreText(score)}
        </span>
        {settled === '' ? null : (
          <span
            className="text-xs leading-tight whitespace-nowrap text-text-muted"
            data-testid="last-result-note"
          >
            {settled}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {badge(away)}
        <span className="min-w-0 truncate font-semibold">{names.away}</span>
      </span>
    </>
  )

  return (
    <div
      className="@container/last flex min-w-0 flex-wrap items-center gap-1 rounded-2xl border-2 border-text"
      data-testid="last-result"
    >
      {/* Heard once when the match ends; the card's own name is for whoever taps it. */}
      <p className="sr-only" role="status">
        <FormattedMessage
          id="play.ended"
          values={{
            home: names.home,
            homeScore: score.home,
            awayScore: score.away,
            away: names.away,
          }}
        />
        {space}
        {settled}
      </p>
      {reopens ? (
        <button
          type="button"
          data-testid="play-reopen"
          className="flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-2xl px-3 py-1 text-left active:bg-surface-muted"
          onClick={() => {
            buzz()
            void reopenMatch({ matchId: match.id })
          }}
        >
          {line}
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
            <Undo2 aria-hidden="true" className="size-5" />
            <span className="sr-only @md/last:not-sr-only">
              <FormattedMessage id="play.reopen" />
            </span>
          </span>
        </button>
      ) : (
        <div className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-3 py-1">{line}</div>
      )}
      {undecided && !reopens ? (
        <>
          <Button
            variant="secondary"
            size="sm"
            className="m-1 ml-auto"
            data-testid="play-decide"
            onClick={() => {
              setDeciding(true)
            }}
          >
            <Goal aria-hidden="true" className="size-4" />
            <FormattedMessage id="shootout.decide" />
          </Button>
          <DecideSheet
            open={deciding}
            onOpenChange={setDeciding}
            match={match}
            events={events}
            squad={squad}
            defaults={deciders.defaults}
          />
        </>
      ) : null}
    </div>
  )
}
