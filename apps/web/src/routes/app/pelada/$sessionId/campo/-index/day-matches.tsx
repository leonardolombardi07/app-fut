import {
  placeOfMatch,
  matchResultOf,
  sessionPlaces,
  sideStart,
  timelineOf,
  type Match,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronDown, ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { Tooltip } from '@/components/ui/tooltip'
import { setMatchPlace, teamPicture, useVenues } from '@/lib/data'
import { cn } from '@/lib/cn'
import { dot, withKicks } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type AttachMedia } from '../../../../-shared/media/line-media'
import { MatchPlaceLine } from '../../../../-shared/places/match-place'
import { type SessionDay } from '../../-shared/use-session-day'
import { MatchLines } from './match-lines'

/**
 * Every match of the day already played, each one tap from being fixed: its
 * row opens its lines (the score is the goals among them), the pin changes
 * where it was, and the clipboard leads to the match's page for the lineups
 * and the rest. One editor per thing: the lines are `MatchLines`, the place
 * is `MatchPlaceLine`, the lineups are the match page's.
 */
export function DayMatches({
  day,
  onAttach,
  newestFirst = false,
  opened: openedAtFirst,
}: {
  day: SessionDay
  onAttach: AttachMedia | undefined
  /** The match just played on top, as between matches; in the day's order otherwise. */
  newestFirst?: boolean
  /** The match whose lines start open. */
  opened?: Match['id'] | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const venues = useVenues()
  const { session, play } = day
  const [opened, setOpened] = useState<string | undefined>(openedAtFirst)
  const places = sessionPlaces(session)
  const mayEditPlaces = day.can('session.manage')

  const numbered = play.matches
    .filter((match) => match.status === 'finished')
    .map((match, index) => ({ match, number: index + 1 }))
  const shown = newestFirst ? [...numbered].reverse() : numbered

  return (
    <ol className="flex flex-col gap-3" data-testid="day-matches">
      {shown.map(({ match, number }) => {
        const events = play.eventsByMatch.get(match.id) ?? []
        const home = sideStart(match, events, 'home')
        const away = sideStart(match, events, 'away')
        if (!home || !away) return null
        const result = matchResultOf(match, events)
        const { score, decider } = result
        const kicks =
          decider?.kind === 'shootout' ? (decider.score ?? decider.state?.scored) : undefined
        const open = opened === match.id
        const title = intl.formatMessage({ id: 'match.title' }, { number })
        const openLabel = intl.formatMessage({ id: 'play.day.open' }, { number })
        return (
          <li key={match.id} className="flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 items-center gap-1 rounded-2xl border-2 border-text pr-1">
              <button
                type="button"
                aria-expanded={open}
                data-testid="day-match"
                onClick={() => {
                  setOpened(open ? undefined : match.id)
                }}
                className="flex min-h-16 min-w-0 flex-1 items-center gap-2 rounded-2xl px-3 text-left active:bg-surface-muted"
              >
                {/* One side a line, as the day's match cards: at 360 a name keeps its room. */}
                <span className="flex min-w-0 flex-1 flex-col gap-1 py-2">
                  <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                    {title}
                    {dot}
                    <FormattedMessage
                      id="dataReview.day.lines"
                      values={{ count: timelineOf(events).length }}
                    />
                  </span>
                  {[
                    { side: home, goals: score.home, kicked: kicks?.home },
                    { side: away, goals: score.away, kicked: kicks?.away },
                  ].map(({ side, goals, kicked }) => (
                    <span key={side.id} className="flex min-w-0 items-center gap-2 font-semibold">
                      <TeamBadge
                        colours={side.colours}
                        picture={teamPicture(side)}
                        name={teamName(side)}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1 truncate">{teamName(side)}</span>
                      <span className="min-w-8 shrink-0 text-right font-display text-2xl leading-none">
                        {kicked === undefined ? goals : withKicks(goals, kicked)}
                      </span>
                    </span>
                  ))}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={cn('size-5 shrink-0 transition-transform', open && 'rotate-180')}
                />
              </button>
              <MatchPlaceLine
                compact
                venues={venues}
                places={places}
                value={placeOfMatch(match, session, venues)}
                onChange={(place) => {
                  void setMatchPlace({ matchId: match.id, place })
                }}
                edit={mayEditPlaces ? { kind: 'session', session } : undefined}
                testId="day-match-place"
              />
              <Tooltip label={openLabel}>
                <Link
                  to="/app/pelada/$sessionId/partidas/$matchId"
                  params={{ sessionId: session.id, matchId: match.id }}
                  aria-label={openLabel}
                  data-testid="day-match-open"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full"
                >
                  <ClipboardList aria-hidden="true" className="size-5" />
                </Link>
              </Tooltip>
            </div>
            {open ? (
              <MatchLines
                match={match}
                events={events}
                day={day}
                title={title}
                titled={false}
                onAttach={onAttach}
              />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
