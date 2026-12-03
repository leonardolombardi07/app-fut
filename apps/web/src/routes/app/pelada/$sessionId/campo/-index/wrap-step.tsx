import { splitEvenly, type Group, type Roster, type Session, type SessionId } from '@repo/domain'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { chargeDropIns, finishSession, splitCourt, useMemberships } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { DaySummaryCard } from '../../-shared/day-summary'
import { DayTableCard } from '../../-shared/day-table'
import { MatchRow } from '../../-shared/match-row'
import { TallySheet } from '../../-shared/tally-sheet'
import { useTeamPages } from '../../-shared/team-link'
import { type SessionPlay } from '../../-shared/use-session-play'
import { type Squad } from '../../../../-shared/use-squad'
import { buzz } from './buzz'

/** Step 4. Summary, who still owes, and the handoff to the recap. */
export function WrapStep({
  sessionId,
  session,
  group,
  roster,
  play,
  squad,
  onFinished,
}: {
  sessionId: SessionId
  session: Session
  group: Group
  roster: Roster
  play: SessionPlay
  squad: Squad
  onFinished: () => void
}) {
  const intl = useIntl()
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

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="wrap.matches" />
        </h3>
        {finished.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage id="wrap.noMatches" />
          </p>
        ) : (
          <ol className="divide-y divide-border" data-testid="wrap-matches">
            {finished.map((match, index) => (
              <li key={match.id}>
                <MatchRow
                  match={match}
                  number={index + 1}
                  events={play.eventsByMatch.get(match.id) ?? []}
                />
              </li>
            ))}
          </ol>
        )}
      </section>

      {play.day.detail === 'none' ? null : <DaySummaryCard play={play} squad={squad} />}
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
