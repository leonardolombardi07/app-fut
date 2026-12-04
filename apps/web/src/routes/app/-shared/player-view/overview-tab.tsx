import {
  fullName,
  displayName,
  otherPositionsOf,
  shownAge,
  type GroupId,
  type Membership,
  type Player,
  type Rating,
  type RatingSource,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Star } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Segmented } from '@/components/ui/segmented'
import {
  type GroupInsights,
  ratePeer,
  useNow,
  usePeerRatings,
  useStanding,
  useTrustProfile,
  useViewer,
  vouchFor,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { Flag } from '../country'
import { DetailsEditor } from '../details-editor'
import { ContactCard } from '../hiring/contact-card'
import { ContactEditor } from '../hiring/contact-editor'
import { sectionOf } from '../roster-section'
import { Section } from '../screen'
import { shownScore } from '../skill/score-chip'
import { MemberEditor } from './member-editor'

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

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 @xl:gap-1">
      <dt className="truncate text-xs text-text-muted @xl:text-sm">{label}</dt>
      <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold @xl:text-lg">
        {children}
      </dd>
    </div>
  )
}

/** One to five stars (weak foot, talent), read out as a number. */
function Stars({ count }: { count: number }) {
  return (
    <span className="flex items-center gap-0.5">
      <span className="sr-only">
        <FormattedMessage id="profile.fact.weakFootValue" values={{ stars: count }} />
      </span>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={cn('size-5', star <= count ? 'fill-action text-action' : 'text-text-muted')}
        />
      ))}
    </span>
  )
}

/** Who the player is in this group: plain facts, each one the player's or the group's. */
function Facts({ player, membership }: { player: Player; membership: Membership | undefined }) {
  const intl = useIntl()
  const age = shownAge(player, useNow())
  const others = otherPositionsOf(player)
  return (
    <Card>
      <dl
        /* Two short facts a line even on a phone: name and position side by side. */
        className="grid grid-cols-2 gap-x-4 gap-y-3 @xl:gap-y-4 @5xl:grid-cols-3"
        data-testid="profile-facts"
      >
        {player.nickname === undefined ? null : (
          <Fact label={intl.formatMessage({ id: 'profile.fact.name' })}>
            <span className="truncate">{fullName(player)}</span>
          </Fact>
        )}
        <Fact label={intl.formatMessage({ id: 'profile.fact.position' })}>
          <span className="rounded-full bg-position px-2 text-sm leading-6 font-bold text-on-position">
            <FormattedMessage id={`position.short.${player.position}`} />
          </span>
          <FormattedMessage id={`position.${player.position}`} />
        </Fact>
        <Fact label={intl.formatMessage({ id: 'profile.fact.country' })}>
          {player.country === undefined ? (
            unknownValue
          ) : (
            <>
              <Flag code={player.country} className="h-4 w-6" />
              <span className="truncate">
                {intl.formatDisplayName(player.country, { type: 'region' }) ?? player.country}
              </span>
            </>
          )}
        </Fact>
        <Fact label={intl.formatMessage({ id: 'profile.fact.age' })}>
          {age === null ? (
            unknownValue
          ) : (
            <FormattedMessage id="profile.fact.ageValue" values={{ age }} />
          )}
        </Fact>
        <Fact label={intl.formatMessage({ id: 'profile.fact.foot' })}>
          {player.foot === undefined ? (
            unknownValue
          ) : (
            <FormattedMessage id={`foot.${player.foot}`} />
          )}
        </Fact>
        {player.foot === 'both' ? null : (
          <Fact label={intl.formatMessage({ id: 'profile.fact.weakFoot' })}>
            {player.weakFoot === undefined ? unknownValue : <Stars count={player.weakFoot} />}
          </Fact>
        )}
        <Fact label={intl.formatMessage({ id: 'person.skillMoves' })}>
          {player.skillMoves === undefined ? unknownValue : <Stars count={player.skillMoves} />}
        </Fact>
        <Fact label={intl.formatMessage({ id: 'person.club' })}>
          <span className="truncate">{player.club ?? unknownValue}</span>
        </Fact>
        {/* A minor's body is nobody's business here: shown only for adults, as age is. */}
        {player.ageBand === 'teen' ? null : (
          <>
            <Fact label={intl.formatMessage({ id: 'profile.fact.height' })}>
              {player.heightCm === undefined ? (
                unknownValue
              ) : (
                <FormattedMessage id="profile.fact.heightValue" values={{ cm: player.heightCm }} />
              )}
            </Fact>
            <Fact label={intl.formatMessage({ id: 'profile.fact.weight' })}>
              {player.weightKg === undefined ? (
                unknownValue
              ) : (
                <FormattedMessage id="profile.fact.weightValue" values={{ kg: player.weightKg }} />
              )}
            </Fact>
          </>
        )}
        <Fact label={intl.formatMessage({ id: 'profile.fact.otherPositions' })}>
          {others.length === 0
            ? unknownValue
            : others.map((position) => (
                <span
                  key={position}
                  className="rounded-full bg-position px-2 text-sm leading-6 font-bold text-on-position"
                >
                  <span aria-hidden="true">
                    <FormattedMessage id={`position.short.${position}`} />
                  </span>
                  <span className="sr-only">
                    <FormattedMessage id={`position.${position}`} />
                  </span>
                </span>
              ))}
        </Fact>
        {membership ? (
          <>
            <Fact label={intl.formatMessage({ id: 'profile.fact.role' })}>
              <FormattedMessage id={`profile.standing.${sectionOf(membership)}`} />
            </Fact>
            <Fact label={intl.formatMessage({ id: 'profile.fact.billing' })}>
              <FormattedMessage id={`billing.${membership.billing}`} />
            </Fact>
            <Fact label={intl.formatMessage({ id: 'profile.fact.joined' })}>
              {intl.formatDate(membership.joinedAt, { month: 'long', year: 'numeric' })}
            </Fact>
          </>
        ) : null}
      </dl>
    </Card>
  )
}

function RatingCard({ rating, isSelf }: { rating: Rating; isSelf: boolean }) {
  const format = useFormat()
  return (
    <Card>
      <p className="font-display text-7xl leading-none" data-testid="profile-rating">
        {format.score(shownScore(rating))}
      </p>
      <p className="mt-1 text-sm text-text-muted">
        <FormattedMessage
          id="profile.rating.confidence"
          values={{ percent: format.percent(rating.confidence * 100) }}
        />
      </p>
      <details className="mt-3 border-t border-border pt-3">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold" data-testid="rating-how">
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
                  format.score(part.value)
                )}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </Card>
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

/**
 * Facts, the rating and how it is made, the viewer's own rating of the player,
 * trust, and for whoever may, the editors. Trust stays here, away from the card.
 */
export function OverviewTab({
  player,
  groupId,
  insights,
}: {
  player: Player
  groupId: GroupId
  insights: GroupInsights
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const playerId = player.id
  const trust = useTrustProfile(groupId, player, insights)
  const viewerStanding = useStanding(groupId, viewer.playerId)
  const { membership } = useStanding(groupId, playerId)
  const peerRatings = usePeerRatings(groupId)

  const rating = insights.ratings.get(playerId)
  const isSelf = viewer.playerId === playerId
  const isAdmin = viewerStanding.standing === 'admin'
  /* Teammates rate each other; you cannot rate yourself or a group you are not in. */
  const canRate = !isSelf && viewerStanding.standing !== 'outsider' && membership !== undefined
  const mine = peerRatings.find(
    (peer) => peer.raterId === viewer.playerId && peer.playerId === playerId,
  )
  const myRating: PeerChoice =
    peerChoices.find((choice) => choice === String(Math.round(mine?.value ?? 0))) ?? 'none'
  /* Reliability stays private: only the player and the admins see it. */
  const showReliability = isSelf || isAdmin

  return (
    <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-2 @4xl:gap-10">
      <div className="flex min-w-0 flex-col gap-4">
        <Facts player={player} membership={membership} />

        {rating ? (
          <Section title={intl.formatMessage({ id: 'profile.rating.title' })}>
            <RatingCard rating={rating} isSelf={isSelf} />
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
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        {isAdmin && membership && !isSelf ? (
          <MemberEditor membership={membership} player={player} />
        ) : null}
        {membership && (isSelf || isAdmin) ? <DetailsEditor player={player} /> : null}
        {isSelf ? <ContactEditor player={player} /> : <ContactCard player={player} />}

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
      </div>
    </div>
  )
}
