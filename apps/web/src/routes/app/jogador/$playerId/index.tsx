import { PlayerId, displayName, initials, type GroupId, type RatingSource } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
import { Minus, Plus } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import {
  ratePeer,
  setAdminRating,
  useGroup,
  useGroupInsights,
  useHomeGroupId,
  usePeerRatings,
  usePlayer,
  useStanding,
  useTrustProfile,
  useViewer,
  vouchFor,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { NotFound } from '../../-shared/not-found'
import { Screen, Section } from '../../-shared/screen'
import { MemberEditor } from './-index/member-editor'
import { dot } from '@/lib/punctuation'

export const Route = createFileRoute('/app/jogador/$playerId/')({
  params: { parse: (raw) => ({ playerId: PlayerId.parse(raw.playerId) }) },
  component: ProfileScreen,
})

const sourceLabel: Record<RatingSource, MessageKey> = {
  admin: 'profile.rating.source.admin',
  peer: 'profile.rating.source.peer',
  results: 'profile.rating.source.results',
}

const peerChoices = ['1', '2', '3', '4', '5'] as const
/** `none` is the state before the viewer has rated; it is never offered as an option. */
type PeerChoice = (typeof peerChoices)[number] | 'none'
const peerOptions: readonly { value: PeerChoice; label: string }[] = peerChoices.map((value) => ({
  value,
  label: value,
}))

function ProfileScreen() {
  const { playerId } = Route.useParams()
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  const player = usePlayer(playerId)
  if (!player || groupId === undefined) return <NotFound />
  return <Profile playerId={playerId} groupId={groupId} />
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border p-3 text-center">
      <p className="font-display text-4xl leading-none">{value}</p>
      <p className="mt-1 text-xs font-semibold tracking-wide text-text-muted uppercase">{label}</p>
    </div>
  )
}

function Signal({ label, value }: { label: string; value: boolean }) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-3 py-2">
      <span>{label}</span>
      <Badge tone={value ? 'positive' : 'neutral'}>
        <FormattedMessage id={value ? 'profile.trust.yes' : 'profile.trust.no'} />
      </Badge>
    </li>
  )
}

function Profile({ playerId, groupId }: { playerId: PlayerId; groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const player = usePlayer(playerId)
  const group = useGroup(groupId)
  const insights = useGroupInsights(groupId)
  const trust = useTrustProfile(groupId, player, insights)
  const viewerStanding = useStanding(groupId, viewer.playerId)
  const { membership } = useStanding(groupId, playerId)
  const peerRatings = usePeerRatings(groupId)

  if (!player) return <NotFound />

  const record = insights.records.get(playerId)
  const rating = insights.ratings.get(playerId)
  const isSelf = viewer.playerId === playerId
  const isAdmin = viewerStanding.standing === 'admin'
  /* Teammates rate each other; you cannot rate yourself or a group you are not in. */
  const canRate = !isSelf && viewerStanding.standing !== 'outsider' && membership !== undefined
  const mine = peerRatings.find(
    (rating) => rating.raterId === viewer.playerId && rating.playerId === playerId,
  )
  const myRating: PeerChoice =
    peerChoices.find((choice) => choice === String(Math.round(mine?.value ?? 0))) ?? 'none'
  /* Reliability stays private: only the player and the admins see it. */
  const showReliability = isSelf || isAdmin

  return (
    <Screen
      kicker={group?.name ?? ''}
      title={intl.formatMessage({ id: 'profile.title' })}
      back={{ to: '/app/grupo/$groupId/elenco', params: { groupId } }}
    >
      <header className="flex items-center gap-4">
        <Avatar initials={initials(player.name)} size="lg" />
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-semibold">{displayName(player)}</h2>
          <p className="text-text-muted">
            <FormattedMessage id={`position.${player.position}`} />
            {membership ? (
              <>
                {dot}
                <FormattedMessage id={`billing.${membership.billing}`} />
              </>
            ) : null}
          </p>
          {player.account.kind === 'guest' ? (
            <Badge className="mt-1">
              <FormattedMessage id="profile.guest" />
            </Badge>
          ) : null}
        </div>
      </header>

      <div className="grid grid-cols-4 gap-2" data-testid="profile-stats">
        <Stat
          label={intl.formatMessage({ id: 'profile.stats.games' })}
          value={record?.games ?? 0}
        />
        <Stat label={intl.formatMessage({ id: 'profile.stats.wins' })} value={record?.won ?? 0} />
        <Stat
          label={intl.formatMessage({ id: 'profile.stats.goals' })}
          value={record?.goals ?? 0}
        />
        <Stat
          label={intl.formatMessage({ id: 'profile.stats.assists' })}
          value={record?.assists ?? 0}
        />
      </div>

      {rating ? (
        <Section title={intl.formatMessage({ id: 'profile.rating.title' })}>
          <Card>
            <p className="font-display text-7xl leading-none" data-testid="profile-rating">
              {format.rating(rating.value)}
            </p>
            <p className="mt-1 text-sm text-text-muted">
              <FormattedMessage
                id="profile.rating.confidence"
                values={{ percent: format.percent(rating.confidence * 100) }}
              />
            </p>
            <details className="mt-3 border-t border-border pt-3">
              <summary
                className="min-h-11 cursor-pointer py-2 font-semibold"
                data-testid="rating-how"
              >
                <FormattedMessage id={isSelf ? 'profile.rating.how' : 'profile.rating.howOther'} />
              </summary>
              <p className="text-sm text-text-muted">
                <FormattedMessage id="profile.rating.explain" />
              </p>
              <ul className="mt-2 divide-y divide-border">
                {rating.parts.map((part) => (
                  <li key={part.source} className="flex items-center justify-between gap-3 py-2">
                    <div>
                      <p className="font-semibold">
                        <FormattedMessage id={sourceLabel[part.source]} />
                      </p>
                      <p className="text-sm text-text-muted">
                        <FormattedMessage
                          id="profile.rating.weight"
                          values={{ percent: format.percent(part.weight * 100) }}
                        />
                      </p>
                    </div>
                    <span className="font-display text-3xl">
                      {part.value === null ? (
                        <span className="font-sans text-sm text-text-muted">
                          <FormattedMessage id="profile.rating.noData" />
                        </span>
                      ) : (
                        format.rating(part.value)
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </Card>
        </Section>
      ) : null}

      {canRate ? (
        <Card className="flex flex-col gap-2" data-testid="peer-rating">
          <p className="font-semibold">
            <FormattedMessage id="profile.peer.title" />
          </p>
          <Segmented
            label={intl.formatMessage({ id: 'profile.peer.label' })}
            value={myRating}
            onValueChange={(value) => {
              if (value === 'none') return
              void ratePeer({ groupId, playerId, value: Number(value) })
            }}
            options={peerOptions}
          />
          <p className="text-sm text-text-muted">
            <FormattedMessage id="profile.peer.hint" />
          </p>
        </Card>
      ) : null}

      {isAdmin && membership && !isSelf ? (
        <Card className="flex items-center justify-between gap-3">
          <p className="font-semibold">
            <FormattedMessage id="profile.adminRating" />
          </p>
          <div className="flex items-center gap-2">
            <IconButton
              label={intl.formatMessage(
                { id: 'profile.adminRating.set' },
                { value: format.rating(membership.adminRating - 0.5) },
              )}
              disabled={membership.adminRating <= 1}
              onClick={() => {
                void setAdminRating({
                  membershipId: membership.id,
                  rating: membership.adminRating - 0.5,
                })
              }}
            >
              <Minus aria-hidden="true" />
            </IconButton>
            <span className="w-10 text-center font-display text-3xl" data-testid="admin-rating">
              {format.rating(membership.adminRating)}
            </span>
            <IconButton
              label={intl.formatMessage(
                { id: 'profile.adminRating.set' },
                { value: format.rating(membership.adminRating + 0.5) },
              )}
              disabled={membership.adminRating >= 5}
              onClick={() => {
                void setAdminRating({
                  membershipId: membership.id,
                  rating: membership.adminRating + 0.5,
                })
              }}
            >
              <Plus aria-hidden="true" />
            </IconButton>
          </div>
        </Card>
      ) : null}

      {isAdmin && membership && !isSelf ? (
        <MemberEditor membership={membership} player={player} />
      ) : null}

      {trust ? (
        <Section title={intl.formatMessage({ id: 'profile.trust.title' })}>
          <Card>
            <ul className="divide-y divide-border">
              <Signal
                label={intl.formatMessage({ id: 'profile.trust.phone' })}
                value={trust.phone}
              />
              <Signal
                label={intl.formatMessage({ id: 'profile.trust.identity' })}
                value={trust.identity}
              />
              <Signal
                label={intl.formatMessage({ id: 'profile.trust.vouched' })}
                value={trust.vouched}
              />
              {showReliability ? (
                <li className="flex min-h-11 items-center justify-between gap-3 py-2">
                  <span>
                    <FormattedMessage id="profile.trust.reliability" />
                  </span>
                  <span className="font-semibold">
                    {trust.reliability === null ? (
                      <FormattedMessage id="profile.trust.noHistory" />
                    ) : (
                      format.percent(trust.reliability)
                    )}
                  </span>
                </li>
              ) : null}
            </ul>
            {showReliability ? (
              <p className="mt-2 text-sm text-text-muted">
                <FormattedMessage id="profile.trust.reliabilityPrivate" />
              </p>
            ) : null}
            {!isSelf && !trust.vouched && viewerStanding.standing !== 'outsider' ? (
              <div className="mt-3 border-t border-border pt-3">
                <Button
                  variant="secondary"
                  fullWidth
                  data-testid="vouch"
                  onClick={() => {
                    void vouchFor({ groupId, playerId })
                  }}
                >
                  <FormattedMessage id="profile.vouch" values={{ name: displayName(player) }} />
                </Button>
                <p className="mt-2 text-sm text-text-muted">
                  <FormattedMessage id="profile.vouch.hint" />
                </p>
              </div>
            ) : null}
          </Card>
        </Section>
      ) : null}
    </Screen>
  )
}
