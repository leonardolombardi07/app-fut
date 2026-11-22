import {
  displayName,
  evaluateEntry,
  leafRules,
  spotsLeft,
  type GroupId,
  type OpenCall,
  type PlayerId,
  type TrustProfile,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { Check, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import {
  applyToCall,
  decideApplication,
  now,
  openCall,
  useAllSessions,
  useGroupInsights,
  useGroups,
  useHomeGroupId,
  useOpenCalls,
  usePlayer,
  usePlayers,
  useStanding,
  useTrustProfile,
  useVenues,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Screen, Section } from '../-shared/screen'
import { ruleLabel, sessionWhen } from '../-shared/session-panel'

export const Route = createFileRoute('/app/descobrir/')({
  component: DiscoverScreen,
})

/*
 * Cross-group play under policies. Trust is the base register: plain, exact,
 * never playful. An outsider sees one session, never the group behind it.
 */

function CallCard({
  call,
  viewerId,
  profile,
  own,
}: {
  call: OpenCall
  viewerId: PlayerId
  profile: TrustProfile | undefined
  /** The viewer administers the group that opened this call. */
  own: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const groups = useGroups()
  const sessions = useAllSessions()
  const venues = useVenues()
  const players = usePlayers()

  const group = groups.find((row) => row.id === call.groupId)
  const session = sessions.find((row) => row.id === call.sessionId)
  if (!group || !session) return null
  const venue = venues.find((row) => row.id === session.venueId)
  const rules = leafRules(call.policy).filter((rule) => rule.kind !== 'open')
  const decision = profile ? evaluateEntry(call.policy, profile) : undefined
  const unmet = new Set(
    decision && !decision.allowed ? decision.unmet.map((rule) => JSON.stringify(rule)) : [],
  )
  const mine = call.applications.find((application) => application.playerId === viewerId)
  const left = spotsLeft(call)

  return (
    <Card className="flex flex-col gap-3" data-testid={`call-${call.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            <FormattedMessage id={`discover.role.${call.role}`} />
          </p>
          <p className="text-sm text-text-muted first-letter:uppercase">
            {sessionWhen(intl, format, session)}
          </p>
          {venue ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage
                id="session.venue"
                values={{ venue: venue.name, neighborhood: venue.neighborhood }}
              />
            </p>
          ) : null}
        </div>
        <Badge tone={left > 0 ? 'positive' : 'neutral'}>
          {left > 0 ? (
            <FormattedMessage id="discover.spots" values={{ count: left }} />
          ) : (
            <FormattedMessage id="discover.filled" />
          )}
        </Badge>
      </div>

      {call.pays === undefined ? null : (
        <p className="font-semibold">
          <FormattedMessage id="discover.pays" values={{ amount: format.money(call.pays) }} />
        </p>
      )}

      <div>
        <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="discover.requires" />
        </p>
        {rules.length === 0 ? (
          <p className="text-sm">
            <FormattedMessage id="discover.requires.open" />
          </p>
        ) : (
          <ul className="mt-1 flex flex-col gap-1">
            {rules.map((rule) => {
              const failed = unmet.has(JSON.stringify(rule))
              return (
                <li key={JSON.stringify(rule)} className="flex items-center gap-2 text-sm">
                  {own ? null : failed ? (
                    <X aria-hidden="true" className="size-4 shrink-0 text-danger" />
                  ) : (
                    <Check aria-hidden="true" className="size-4 shrink-0 text-positive" />
                  )}
                  <span>{ruleLabel(intl, format, rule)}</span>
                  {own ? null : (
                    <span className="sr-only">
                      <FormattedMessage id={failed ? 'discover.unmet' : 'discover.met'} />
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {own ? (
        <div className="border-t border-border pt-3">
          <p className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="discover.applicants" />
          </p>
          {call.applications.length === 0 ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="discover.applicants.empty" />
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {call.applications.map((application) => {
                const applicant = players.get(application.playerId)
                if (!applicant) return null
                return (
                  <li key={application.playerId} className="flex min-h-14 items-center gap-2 py-2">
                    {/* Plain text: an outsider's profile is not linked from here. */}
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {displayName(applicant)}
                    </span>
                    {application.status === 'pending' ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            decideApplication({
                              callId: call.id,
                              playerId: application.playerId,
                              decision: 'declined',
                            })
                          }}
                        >
                          <FormattedMessage id="discover.decline" />
                        </Button>
                        <Button
                          size="sm"
                          data-testid={`accept-${application.playerId}`}
                          onClick={() => {
                            decideApplication({
                              callId: call.id,
                              playerId: application.playerId,
                              decision: 'accepted',
                            })
                          }}
                        >
                          <FormattedMessage id="discover.accept" />
                        </Button>
                      </>
                    ) : (
                      <Badge tone={application.status === 'accepted' ? 'positive' : 'neutral'}>
                        <FormattedMessage id={`discover.${application.status}`} />
                      </Badge>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      ) : mine ? (
        <p role="status" className="font-semibold">
          <FormattedMessage
            id={
              mine.status === 'pending'
                ? 'discover.applied'
                : mine.status === 'accepted'
                  ? 'discover.accepted'
                  : 'discover.declined'
            }
          />
        </p>
      ) : decision?.allowed === false ? (
        <p className="rounded-xl border border-border bg-surface-muted p-3 text-sm">
          <FormattedMessage id="discover.blocked" />
        </p>
      ) : (
        <Button
          fullWidth
          disabled={left === 0}
          data-testid={`apply-${call.id}`}
          onClick={() => {
            applyToCall({ callId: call.id, playerId: viewerId })
          }}
        >
          <FormattedMessage id="discover.apply" />
        </Button>
      )}
    </Card>
  )
}

function OpenCallForm({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const sessions = useAllSessions()
  const [role, setRole] = useState<'outfield' | 'goalkeeper'>('outfield')
  const next = useMemo(
    () =>
      sessions
        .filter(
          (session) =>
            session.groupId === groupId &&
            session.status === 'scheduled' &&
            session.startsAt > now(),
        )
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0],
    [sessions, groupId],
  )

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <p className="font-semibold">
          <FormattedMessage id="discover.open.title" />
        </p>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="discover.open.description" />
        </p>
      </div>
      {next ? (
        <>
          <Segmented
            label={intl.formatMessage({ id: 'discover.open.role' })}
            value={role}
            onValueChange={setRole}
            options={[
              {
                value: 'outfield',
                label: intl.formatMessage({ id: 'discover.open.role.outfield' }),
              },
              {
                value: 'goalkeeper',
                label: intl.formatMessage({ id: 'discover.open.role.goalkeeper' }),
              },
            ]}
          />
          <Button
            variant="secondary"
            data-testid="call-open"
            onClick={() => {
              openCall({
                groupId,
                sessionId: next.id,
                role,
                spots: 1,
                policy: {
                  kind: 'all',
                  rules: [
                    { kind: 'signal', signal: 'phone' },
                    { kind: 'minReliability', percent: 85 },
                  ],
                },
              })
            }}
          >
            <FormattedMessage id="discover.open.submit" />
          </Button>
        </>
      ) : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="discover.open.none" />
        </p>
      )}
    </Card>
  )
}

function DiscoverScreen() {
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  return groupId === undefined ? (
    <Discover viewerId={viewer.playerId} groupId={undefined} profile={undefined} manage={false} />
  ) : (
    <WithGroup viewerId={viewer.playerId} groupId={groupId} />
  )
}

function WithGroup({ viewerId, groupId }: { viewerId: PlayerId; groupId: GroupId }) {
  const player = usePlayer(viewerId)
  const insights = useGroupInsights(groupId)
  const profile = useTrustProfile(groupId, player, insights)
  const { can } = useStanding(groupId, viewerId)
  return (
    <Discover viewerId={viewerId} groupId={groupId} profile={profile} manage={can('call.manage')} />
  )
}

function Discover({
  viewerId,
  groupId,
  profile,
  manage,
}: {
  viewerId: PlayerId
  groupId: GroupId | undefined
  profile: TrustProfile | undefined
  manage: boolean
}) {
  const intl = useIntl()
  const calls = useOpenCalls()
  const own = calls.filter((call) => manage && call.groupId === groupId)
  const others = calls.filter((call) => call.groupId !== groupId && call.status === 'open')

  return (
    <Screen title={intl.formatMessage({ id: 'discover.title' })} back={{ to: '/app/mais' }}>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="discover.intro" />
      </p>

      {others.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'discover.empty.title' })}
          description={intl.formatMessage({ id: 'discover.empty.description' })}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {others.map((call) => (
            <li key={call.id}>
              <CallCard call={call} viewerId={viewerId} profile={profile} own={false} />
            </li>
          ))}
        </ul>
      )}

      {manage && groupId !== undefined ? (
        <Section title={intl.formatMessage({ id: 'discover.mine' })}>
          <ul className="flex flex-col gap-3">
            {own.map((call) => (
              <li key={call.id}>
                <CallCard call={call} viewerId={viewerId} profile={profile} own />
              </li>
            ))}
          </ul>
          <OpenCallForm groupId={groupId} />
        </Section>
      ) : null}

      <p className="text-center text-xs text-text-muted">
        <FormattedMessage id="discover.minors" />
      </p>
    </Screen>
  )
}
