import {
  displayName,
  scoreOf,
  splitEvenly,
  topScorers,
  type Group,
  type Match,
  type MatchEvent,
  type Player,
  type PlayerId,
  type Roster,
  type Session,
  type SessionId,
  type SessionTeam,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { KitBadge } from '@/components/ui/kit-badge'
import { chargeDropIns, finishSession, splitCourt, useMemberships } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { buzz } from './buzz'
import { scoreText } from '@/lib/punctuation'

/** Step 4. Summary, who still owes, and the handoff to the recap. */
export function WrapStep({
  sessionId,
  session,
  group,
  roster,
  teams,
  matches,
  events,
  eventsByMatch,
  players,
  onFinished,
}: {
  sessionId: SessionId
  session: Session
  group: Group
  roster: Roster
  teams: SessionTeam[]
  matches: Match[]
  events: readonly MatchEvent[]
  eventsByMatch: ReadonlyMap<Match['id'], readonly MatchEvent[]>
  players: Map<PlayerId, Player>
  onFinished: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const memberships = useMemberships(group.id)
  const [charged, setCharged] = useState(false)
  const [split, setSplit] = useState(false)
  const present = roster.confirmed.filter((attendance) => attendance.present !== false).length

  const finished = matches.filter((match) => match.status === 'finished')
  const scorers = useMemo(() => topScorers(events).slice(0, 5), [events])
  const dropIns = useMemo(() => {
    const billing = new Set(
      memberships.filter((m) => m.billing === 'dropIn').map((m) => m.playerId),
    )
    return roster.confirmed.filter(
      (attendance) => attendance.present !== false && billing.has(attendance.playerId),
    ).length
  }, [memberships, roster.confirmed])

  return (
    <div className="flex flex-col gap-5">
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
            {finished.map((match) => {
              const home = teams.find((team) => team.id === match.homeTeamId)
              const away = teams.find((team) => team.id === match.awayTeamId)
              if (!home || !away) return null
              const score = scoreOf(match, eventsByMatch.get(match.id) ?? [])
              return (
                <li
                  key={match.id}
                  className="flex min-h-12 items-center justify-between gap-2 py-2"
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <KitBadge kit={home.kit} name={home.name} size="sm" />
                    <span className="truncate">{home.name}</span>
                  </span>
                  <span className="font-display text-3xl">{scoreText(score)}</span>
                  <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                    <span className="truncate">{away.name}</span>
                    <KitBadge kit={away.kit} name={away.name} size="sm" />
                  </span>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      {scorers.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="wrap.scorers" />
          </h3>
          <ol className="divide-y divide-border">
            {scorers.map((row) => {
              const player = players.get(row.playerId)
              return player ? (
                <li key={row.playerId} className="flex min-h-11 items-center justify-between py-2">
                  <span className="font-semibold">{displayName(player)}</span>
                  <span>
                    <FormattedMessage id="common.goals" values={{ count: row.goals }} />
                  </span>
                </li>
              ) : null
            })}
          </ol>
        </section>
      )}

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
        {intl.formatMessage({ id: 'wrap.finishHint' })}
      </p>
    </div>
  )
}
