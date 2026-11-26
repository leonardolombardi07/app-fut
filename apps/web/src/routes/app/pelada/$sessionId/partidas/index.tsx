import { type MatchId, type Session } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronRight, ClipboardList, Hash, Plus, Timer, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { useSession } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { Section } from '../../../-shared/screen'
import { DaySummaryCard } from '../-shared/day-summary'
import { DayTableCard } from '../-shared/day-table'
import { MatchRow } from '../-shared/match-row'
import { SessionHub } from '../-shared/session-hub'
import { TallySheet } from '../-shared/tally-sheet'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionDay } from '../-shared/use-session-day'
import { RecordMatchSheet } from './-index/record-match-sheet'
import { LogEvent, type LogDraft } from './-shared/log-event'

export const Route = createFileRoute('/app/pelada/$sessionId/partidas/')({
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
 * Recording is never a mode. The three ways sit side by side from least to
 * most work, can be mixed within a day, and anything can be completed later.
 */
function Matches({ session }: { session: Session }) {
  const intl = useIntl()
  const day = useSessionDay(session)
  const { can, play, squad } = day
  const [recording, setRecording] = useState(false)
  const [tallying, setTallying] = useState(false)
  const [logging, setLogging] = useState<{ matchId: MatchId; number: number; draft: LogDraft }>()
  const loggingMatch = play.matches.find((match) => match.id === logging?.matchId)
  const records = can('board.operate') && session.status !== 'cancelled'
  const runsLive = records && session.status !== 'finished'

  return (
    <SessionHub session={session} tab="matches">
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
                      <Link
                        to="/app/pelada/$sessionId/partidas/$matchId"
                        params={{ sessionId: session.id, matchId: match.id }}
                        data-testid={`open-match-${index + 1}`}
                        className="-mx-2 flex min-w-0 flex-1 rounded-xl px-2 hover:bg-surface-muted"
                      >
                        <MatchRow
                          match={match}
                          number={index + 1}
                          events={play.eventsByMatch.get(match.id) ?? []}
                        />
                      </Link>
                      {/* A sibling of the link, never inside it: logging does not open the match. */}
                      {records && match.status !== 'discarded' ? (
                        <IconButton
                          label={intl.formatMessage(
                            { id: 'matches.logEvent' },
                            { number: index + 1 },
                          )}
                          data-testid={`log-match-${index + 1}`}
                          onClick={() => {
                            setLogging({
                              matchId: match.id,
                              number: index + 1,
                              draft: { step: 'pick' },
                            })
                          }}
                        >
                          <Plus aria-hidden="true" className="size-5" />
                        </IconButton>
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
                onClick={() => {
                  setTallying(true)
                }}
              >
                <Way icon={Hash} titleId="matches.way.tally" hintId="matches.way.tally.hint" />
              </button>
              <button
                type="button"
                data-testid="way-result"
                className={wayClass}
                onClick={() => {
                  setRecording(true)
                }}
              >
                <Way
                  icon={ClipboardList}
                  titleId="matches.way.result"
                  hintId="matches.way.result.hint"
                />
              </button>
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
            <DaySummaryCard day={play.day} leaders={play.leaders} squad={squad} />
            <DayTableCard table={play.table} />
          </div>
        )}
      </div>

      {records ? (
        <>
          <RecordMatchSheet open={recording} onOpenChange={setRecording} day={day} />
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
      ) : null}
    </SessionHub>
  )
}
