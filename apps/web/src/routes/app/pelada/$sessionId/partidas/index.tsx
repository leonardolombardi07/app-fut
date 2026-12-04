import { type Session } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ChevronRight,
  ClipboardList,
  Hash,
  ListPlus,
  Plus,
  Swords,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { useSession } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { Section } from '../../../-shared/screen'
import { DaySummaryCard } from '../-shared/day-summary'
import { DayTableCard } from '../-shared/day-table'
import { MatchRow } from '../-shared/match-row'
import { MatchMenu } from './-index/match-menu'
import { SessionHub } from '../-shared/session-hub'
import { useRecording } from '../-shared/recording/use-recording'
import { useTeamPages } from '../-shared/team-link'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionDay } from '../-shared/use-session-day'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/partidas/')({
  head: () => pageHead({ title: 'meta.session.matches.title' }),
  component: MatchesScreen,
})

function MatchesScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <GuardedMatches session={session} />
}

function GuardedMatches({ session }: { session: Session }) {
  return useSessionAccess(session) === 'visitor' ? <NotFound /> : <Matches session={session} />
}

const wayClass =
  'flex min-h-16 w-full items-center gap-3 rounded-2xl border border-border p-3 text-left hover:bg-surface-muted'

function Way({
  icon: Icon,
  titleId,
  hintId,
}: {
  icon: LucideIcon
  titleId: MessageKey
  hintId: MessageKey
}) {
  return (
    <>
      <Icon aria-hidden="true" className="size-6 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          <FormattedMessage id={titleId} />
        </span>
        <span className="block text-sm text-text-muted">
          <FormattedMessage id={hintId} />
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
    </>
  )
}

/*
 * Recording is never a mode. The ways sit side by side from least to most
 * work, can be mixed within a day, and anything can be completed later.
 */
function Matches({ session }: { session: Session }) {
  const intl = useIntl()
  const day = useSessionDay(session)
  const { can, play, squad } = day
  const teamPages = useTeamPages(session)
  const recording = useRecording(day)
  const records = can('board.operate') && session.status !== 'cancelled'
  const runsLive = records && session.status !== 'finished'

  return (
    <SessionHub session={session} tab="matches" squad={squad}>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
          <Section title={intl.formatMessage({ id: 'matches.title' })}>
            {play.matches.length === 0 ? (
              <EmptyState
                title={intl.formatMessage({ id: 'matches.empty' })}
                {...(records
                  ? { description: intl.formatMessage({ id: 'matches.empty.hint' }) }
                  : {})}
              />
            ) : (
              <div className="@container">
                {/* Two columns once a card has room for full names, like a fixtures board. */}
                <ol className="grid grid-cols-1 gap-x-6 @xl:grid-cols-2" data-testid="matches">
                  {play.matches.map((match, index) => (
                    <li key={match.id} className="flex items-center gap-1 border-b border-border">
                      <MatchRow
                        match={match}
                        number={index + 1}
                        events={play.eventsByMatch.get(match.id) ?? []}
                        open={{ sessionId: session.id, testId: `open-match-${index + 1}` }}
                        pages={teamPages}
                      />
                      {/*
                       * Siblings of the link, never inside it: logging does not open the match.
                       * Stacked, so the card keeps its width in two columns.
                       */}
                      {records && match.status !== 'discarded' ? (
                        <span className="flex shrink-0 flex-col">
                          <IconButton
                            label={intl.formatMessage(
                              { id: 'matches.logEvent' },
                              { number: index + 1 },
                            )}
                            data-testid={`log-match-${index + 1}`}
                            onClick={() => {
                              recording.eventIn(match.id, index + 1)
                            }}
                          >
                            <Plus aria-hidden="true" className="size-5" />
                          </IconButton>
                          <MatchMenu matchId={match.id} number={index + 1} />
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </Section>

          {records ? (
            <Section title={intl.formatMessage({ id: 'matches.record' })}>
              <button
                type="button"
                data-testid="way-tally"
                className={wayClass}
                onClick={recording.tally}
              >
                <Way icon={Hash} titleId="matches.way.tally" hintId="matches.way.tally.hint" />
              </button>
              <button
                type="button"
                data-testid="way-result"
                className={wayClass}
                onClick={recording.result}
              >
                <Way
                  icon={ClipboardList}
                  titleId="matches.way.result"
                  hintId="matches.way.result.hint"
                />
              </button>
              <button
                type="button"
                data-testid="way-match"
                className={wayClass}
                onClick={recording.match}
              >
                <Way icon={Swords} titleId="matches.way.match" hintId="matches.way.match.hint" />
              </button>
              {recording.event ? (
                <button
                  type="button"
                  data-testid="way-event"
                  className={wayClass}
                  onClick={recording.event}
                >
                  <Way
                    icon={ListPlus}
                    titleId="matches.way.event"
                    hintId="matches.way.event.hint"
                  />
                </button>
              ) : null}
              {runsLive ? (
                <Link
                  to="/app/pelada/$sessionId/campo"
                  params={{ sessionId: session.id }}
                  data-testid="way-live"
                  className={wayClass}
                >
                  <Way icon={Timer} titleId="matches.way.live" hintId="matches.way.live.hint" />
                </Link>
              ) : null}
            </Section>
          ) : null}
        </div>

        {play.day.detail === 'none' ? null : (
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
            <DaySummaryCard play={play} squad={squad} />
            <DayTableCard table={play.table} sessionId={session.id} pages={teamPages} />
          </div>
        )}
      </div>

      {records ? recording.sheets : null}
    </SessionHub>
  )
}
