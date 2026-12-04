import { splitEvenly, timelineOf, type Group } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { chargeDropIns, finishSession, splitCourt, useMemberships } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { cn } from '@/lib/cn'
import { DayTableCard } from '../../-shared/day-table'
import { MatchRow } from '../../-shared/match-row'
import { useSessionMediaScope } from '../../-shared/media-scope'
import { ReviewList } from '../../-shared/review/review-list'
import { useSessionReview } from '../../-shared/review/use-session-review'
import { TallySheet } from '../../-shared/tally-sheet'
import { useTeamPages } from '../../-shared/team-link'
import { type SessionDay } from '../../-shared/use-session-day'
import { useLineMedia } from '../../../../-shared/media/line-media'
import { ReviewSummary } from '../../../../-shared/review/review-summary'
import { buzz } from './buzz'
import { MatchLines } from './match-lines'

/**
 * Step 4. Review and fix the day's data, who still owes, and the handoff to
 * the recap. The numbers of the day are the recap's; here the organizer
 * checks what was logged while everyone is still around to ask.
 */
export function WrapStep({
  day,
  group,
  onPresence,
  onFinished,
}: {
  day: SessionDay
  group: Group
  /** Back to the list of who came, to mark who missed. */
  onPresence: () => void
  onFinished: () => void
}) {
  const { session, roster, play, squad } = day
  const sessionId = session.id
  const intl = useIntl()
  const review = useSessionReview(session, play, roster, true)
  const lineMedia = useLineMedia(useSessionMediaScope(session, play))
  const [opened, setOpened] = useState<string>()
  const format = useFormat()
  const memberships = useMemberships(group.id)
  const teamPages = useTeamPages(session)
  const [charged, setCharged] = useState(false)
  const [split, setSplit] = useState(false)
  const present = roster.confirmed.filter((attendance) => attendance.present !== false).length

  const finished = play.matches.filter((match) => match.status === 'finished')
  const playing = play.matches.some((match) => match.status === 'live')
  const [tallying, setTallying] = useState(false)
  const dropIns = useMemo(() => {
    const billing = new Set(
      memberships.filter((m) => m.billing === 'dropIn').map((m) => m.playerId),
    )
    return roster.confirmed.filter(
      (attendance) => attendance.present !== false && billing.has(attendance.playerId),
    ).length
  }, [memberships, roster.confirmed])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <h2 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="wrap.title" />
      </h2>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="wrap-review"
        data-testid="wrap-review"
      >
        <h3
          id="wrap-review"
          className="text-sm font-semibold tracking-wide text-text-muted uppercase"
        >
          <FormattedMessage id="dataReview.day.title" />
        </h3>
        <ReviewSummary
          review={review}
          lead={intl.formatMessage({ id: 'dataReview.lead.session' })}
        />
        <ReviewList day={day} review={review} onPresence={onPresence} />
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="dataReview.day.matches" />
        </h3>
        {finished.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage id="wrap.noMatches" />
          </p>
        ) : (
          <ol className="flex flex-col gap-3" data-testid="wrap-matches">
            {finished.map((match, index) => {
              const events = play.eventsByMatch.get(match.id) ?? []
              const open = opened === match.id
              const title = intl.formatMessage({ id: 'match.title' }, { number: index + 1 })
              return (
                <li key={match.id} className="flex flex-col gap-2">
                  <MatchRow match={match} number={index + 1} events={events} />
                  <button
                    type="button"
                    aria-expanded={open}
                    data-testid="wrap-lines"
                    onClick={() => {
                      setOpened(open ? undefined : match.id)
                    }}
                    className="flex min-h-12 items-center justify-between gap-2 rounded-xl border-2 border-text px-3 font-semibold"
                  >
                    <span>
                      {title}
                      {dot}
                      <FormattedMessage
                        id="dataReview.day.lines"
                        values={{ count: effectiveCount(events) }}
                      />
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn('size-5 transition-transform', open && 'rotate-180')}
                    />
                  </button>
                  {open ? (
                    <MatchLines
                      match={match}
                      events={events}
                      day={day}
                      title={title}
                      titled={false}
                      onAttach={lineMedia.onAttach}
                    />
                  ) : null}
                </li>
              )
            })}
          </ol>
        )}
        {lineMedia.sheet}
      </section>

      <DayTableCard table={play.table} sessionId={sessionId} pages={teamPages} />
      <Button
        variant="secondary"
        data-testid="wrap-tally"
        onClick={() => {
          setTallying(true)
        }}
      >
        <FormattedMessage id="matches.way.tally" />
      </Button>
      <TallySheet
        open={tallying}
        onOpenChange={setTallying}
        sessionId={sessionId}
        play={play}
        squad={squad}
      />

      {/* Money: base register, even on the board. */}
      <Card className="flex flex-col gap-2">
        <p className="font-semibold">
          <FormattedMessage id="wrap.split.title" />
        </p>
        {session.courtCost <= 0 || present === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="wrap.split.none" />
          </p>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="wrap.split.description"
                values={{
                  cost: format.money(session.courtCost),
                  count: present,
                  share: format.money(splitEvenly(session.courtCost, present)[0] ?? 0),
                }}
              />
            </p>
            <Button
              variant="secondary"
              disabled={split}
              data-testid="wrap-split"
              onClick={() => {
                void splitCourt({ sessionId }).then((applied) => {
                  if (applied) setSplit(true)
                })
              }}
            >
              {split ? (
                <FormattedMessage id="wrap.split.done" />
              ) : (
                <FormattedMessage id="wrap.split.action" />
              )}
            </Button>
          </>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <p className="font-semibold">
          <FormattedMessage id="wrap.charge.title" />
        </p>
        {dropIns === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="wrap.charge.none" />
          </p>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="wrap.charge.description"
                values={{ count: dropIns, amount: format.money(group.dropInFee) }}
              />
            </p>
            <Button
              variant="secondary"
              disabled={charged}
              data-testid="wrap-charge"
              onClick={() => {
                void chargeDropIns({ sessionId }).then((applied) => {
                  if (applied) setCharged(true)
                })
              }}
            >
              {charged ? (
                <FormattedMessage id="wrap.charge.done" />
              ) : (
                <FormattedMessage id="wrap.charge.action" />
              )}
            </Button>
          </>
        )}
      </Card>

      <Button
        size="court"
        fullWidth
        data-testid="wrap-finish"
        disabled={playing}
        onClick={() => {
          buzz([60, 40, 60, 40, 120])
          void finishSession({ sessionId }).then((applied) => {
            if (applied) onFinished()
          })
        }}
      >
        <FormattedMessage id="wrap.finish" />
      </Button>
      <p className="text-center text-sm text-text-muted">
        {intl.formatMessage({ id: playing ? 'wrap.finishBlocked' : 'wrap.finishHint' })}
      </p>
    </div>
  )
}

function effectiveCount(events: Parameters<typeof timelineOf>[0]): number {
  return timelineOf(events).length
}
