import { agreedPrice, takesPrice, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Hand } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { now, useAllSessions, useMembershipsOf, useNetworkCards, useOpenCalls } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { Section } from '../-shared/screen'

/**
 * A goalkeeper's work at a glance: offers they could take, answers they owe,
 * answers they wait for, and the next game they were hired for. The agenda
 * itself is one tap away. Read the same way as that agenda, across groups,
 * since a hired keeper often has no group of their own.
 */
export function KeeperCard({ playerId }: { playerId: PlayerId }) {
  const intl = useIntl()
  const format = useFormat()
  const calls = useOpenCalls()
  const sessions = useAllSessions()
  const memberships = useMembershipsOf(playerId)
  const ids = useMemo(() => [playerId], [playerId])
  /* A minor has no network card: never offered work outside their groups. */
  const minor = useNetworkCards(ids).get(playerId) === undefined

  const summary = useMemo(() => {
    const at = now()
    const byId = new Map(sessions.map((session) => [session.id, session]))
    const mine = new Set(memberships.map((row) => row.groupId))
    let offers = 0
    let invited = 0
    let waiting = 0
    let next: { startsAt: string; pay: number | undefined } | undefined
    for (const call of calls) {
      if (call.kind !== 'session' || !takesPrice(call)) continue
      const session = byId.get(call.sessionId)
      if (session?.status !== 'scheduled' || session.startsAt <= at) continue
      const application = call.applications.find((row) => row.playerId === playerId)
      const status = application?.status
      if (
        (application === undefined || status === 'withdrawn') &&
        call.status === 'open' &&
        !mine.has(call.groupId)
      ) {
        offers += 1
      } else if (status === 'invited') invited += 1
      else if (status === 'pending') waiting += 1
      else if (application && status === 'accepted') {
        if (next === undefined || session.startsAt < next.startsAt) {
          next = { startsAt: session.startsAt, pay: agreedPrice(call, application) }
        }
      }
    }
    return { offers, invited, waiting, next }
  }, [calls, sessions, memberships, playerId])

  if (minor) return null
  const nothing =
    summary.offers === 0 &&
    summary.invited === 0 &&
    summary.waiting === 0 &&
    summary.next === undefined

  return (
    <Section title={intl.formatMessage({ id: 'home.keeper.title' })}>
      <Card className="flex flex-col gap-3" data-testid="home-keeper">
        {nothing ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="home.keeper.none" />
          </p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {summary.invited > 0 ? (
              <li className="font-semibold">
                <FormattedMessage id="home.keeper.invited" values={{ count: summary.invited }} />
              </li>
            ) : null}
            {summary.offers > 0 ? (
              <li>
                <FormattedMessage id="home.keeper.offers" values={{ count: summary.offers }} />
              </li>
            ) : null}
            {summary.waiting > 0 ? (
              <li className="text-text-muted">
                <FormattedMessage id="home.keeper.waiting" values={{ count: summary.waiting }} />
              </li>
            ) : null}
            {summary.next ? (
              <li>
                <FormattedMessage
                  id="home.keeper.next"
                  values={{
                    when: [
                      format.shortDay(summary.next.startsAt),
                      format.time(summary.next.startsAt),
                    ].join(dot),
                    pay: summary.next.pay === undefined ? 'none' : format.money(summary.next.pay),
                  }}
                />
              </li>
            ) : null}
          </ul>
        )}
        <Link
          to="/app/goleiro"
          className={buttonClass({ variant: 'secondary', size: 'sm' })}
          data-testid="home-keeper-open"
        >
          <Hand aria-hidden="true" className="size-4" />
          <FormattedMessage id="home.keeper.open" />
        </Link>
      </Card>
    </Section>
  )
}
