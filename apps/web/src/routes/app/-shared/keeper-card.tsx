import { agreedPrice, takesPrice, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Hand } from 'lucide-react'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  useOwnSubjects,
  now,
  useCallSessions,
  useMembershipsOf,
  useMyCalls,
  useNetworkCards,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { ItemClock } from './item-clock'
import { Section } from './screen'

/** Read across groups, as the agenda is, since a hired keeper often has no group of their own. */
export function KeeperCard({ playerId }: { playerId: PlayerId }) {
  const intl = useIntl()
  const format = useFormat()
  /* The keeper's own calls and offers, from every group, by query: a list gives only their groups'. */
  const { calls } = useMyCalls()
  /* Their peladas are read by query too. */
  const byId = useCallSessions(calls)
  const memberships = useMembershipsOf(playerId, useOwnSubjects())
  const ids = useMemo(() => [playerId], [playerId])
  /* A minor has no network card: never offered work outside their groups. */
  const minor = useNetworkCards(ids).get(playerId) === undefined

  const summary = useMemo(() => {
    const at = now()
    const mine = new Set(memberships.map((row) => row.groupId))
    let offers = 0
    let invited = 0
    let waiting = 0
    let next:
      { startsAt: string; timeZone: string | undefined; pay: number | undefined } | undefined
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
          next = {
            startsAt: session.startsAt,
            timeZone: session.timeZone,
            pay: agreedPrice(call, application),
          }
        }
      }
    }
    return { offers, invited, waiting, next }
  }, [calls, byId, memberships, playerId])

  if (minor) return null
  const nothing =
    summary.offers === 0 &&
    summary.invited === 0 &&
    summary.waiting === 0 &&
    summary.next === undefined
  const { next } = summary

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
            {next ? (
              <li>
                {/* The pelada's group's clock, often not the keeper's own. */}
                <ItemClock timeZone={next.timeZone}>
                  {({ format: onClock, note }) => {
                    const zone = note(next.startsAt)
                    return (
                      <>
                        <FormattedMessage
                          id="home.keeper.next"
                          values={{
                            when: [
                              onClock.shortDay(next.startsAt),
                              onClock.time(next.startsAt),
                            ].join(dot),
                            pay: next.pay === undefined ? 'none' : format.money(next.pay),
                          }}
                        />
                        {zone === undefined ? null : (
                          <>
                            {dot}
                            {zone}
                          </>
                        )}
                      </>
                    )
                  }}
                </ItemClock>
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
