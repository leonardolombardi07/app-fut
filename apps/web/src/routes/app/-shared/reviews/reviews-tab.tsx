import {
  attributesIn,
  currentReviews,
  displayName,
  groupValue,
  groupsFor,
  isOutlier,
  minReviewersShown,
  outlierGap,
  reviewAccess,
  reviewSummary,
  reviewTrend,
  type GroupId,
  type Membership,
  type Player,
  type Review,
  type ReviewAccess,
  type Consensus,
  type ReviewSummary,
  type ReviewTrendPoint,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Sheet } from '@/components/ui/sheet'
import {
  type GroupInsights,
  useNow,
  usePlayerReviews,
  usePlayers,
  useStanding,
  useViewer,
  withdrawReview,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../player-avatar'
import { Section } from '../screen'
import { ScoreChip } from '../skill/score-chip'
import { HistoryChart, swatches, type Series } from '../skill/attribute-history/history-chart'
import { useAboutLabel } from './about-label'
import { useReviewRefusal } from './eligibility'
import { reviewSheet } from './lazy-review-sheet'

/*
 * A player's reviews as the viewer may read them (architecture.md 26 "Who
 * reads what"): the consensus and its trend for everyone in the group once three
 * people reviewed, every review with its author for the organizers, and the
 * viewer's own reviews, which they may take back.
 */
export function ReviewsTab({
  player,
  groupId,
  insights,
}: {
  player: Player
  groupId: GroupId
  insights: GroupInsights
}) {
  const viewer = useViewer()
  const reviews = usePlayerReviews(groupId, player.id)
  const summary = useMemo(() => reviewSummary(reviews), [reviews])
  const trend = useMemo(() => reviewTrend(reviews), [reviews])
  const { standing } = useStanding(groupId, viewer.playerId)
  const { membership } = useStanding(groupId, player.id)
  const access = reviewAccess({
    viewer: standing,
    player,
    reviewers: summary.current.length,
  })
  const mine = useMemo(
    () =>
      reviews
        .filter((review) => review.reviewerId === viewer.playerId)
        .sort((a, b) => b.at.localeCompare(a.at)),
    [reviews, viewer.playerId],
  )
  const reads = access.kind === 'everything' || access.kind === 'consensus'

  return (
    <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-2 @4xl:gap-10">
      <div className="flex min-w-0 flex-col gap-4">
        <SummaryCard summary={summary} access={access} />
        <MineCard player={player} groupId={groupId} insights={insights} mine={mine} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        {reads ? (
          <TrendSection trend={trend} mine={mine} everything={access.kind === 'everything'} />
        ) : null}
        {reads ? (
          <AttributesSection
            player={player}
            summary={summary}
            membership={membership}
            everything={access.kind === 'everything'}
          />
        ) : null}
        {access.kind === 'everything' ? <WhoSection summary={summary} groupId={groupId} /> : null}
      </div>
    </div>
  )
}

function SummaryCard({ summary, access }: { summary: ReviewSummary; access: ReviewAccess }) {
  const format = useFormat()
  const overall = summary.overall
  return (
    <Section title={useIntl().formatMessage({ id: 'review.summary.title' })}>
      <Card className="flex flex-col gap-3" data-testid="review-summary">
        {access.kind === 'none' ? (
          <p className="text-text-muted">
            <FormattedMessage id="review.summary.hiddenMinor" />
          </p>
        ) : access.kind === 'tooFew' ? (
          <p className="text-text-muted">
            <FormattedMessage id="review.summary.tooFew" values={{ count: access.reviewers }} />
          </p>
        ) : overall === null ? (
          <p className="text-text-muted">
            <FormattedMessage id="review.summary.none" />
          </p>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <ScoreChip value={overall.value} />
              <p className="flex flex-col">
                <span className="font-semibold">
                  <FormattedMessage
                    id="review.summary.reviewers"
                    values={{ count: overall.reviewers }}
                  />
                </span>
                {access.kind === 'everything' && summary.lastAt !== null ? (
                  <span className="text-sm text-text-muted">
                    <FormattedMessage
                      id="review.summary.last"
                      values={{ date: format.date(summary.lastAt) }}
                    />
                  </span>
                ) : null}
              </p>
            </div>
            {access.kind === 'everything' ? (
              <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                <Voice messageId="review.summary.organizers" consensus={summary.voices.organizer} />
                <Voice messageId="review.summary.players" consensus={summary.voices.player} />
              </dl>
            ) : null}
          </>
        )}
        <p className="text-sm text-text-muted">
          <FormattedMessage id="review.summary.feeds" />
        </p>
      </Card>
    </Section>
  )
}

function Voice({
  messageId,
  consensus,
}: {
  messageId: MessageKey
  consensus: ReviewSummary['overall']
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm text-text-muted">
        <FormattedMessage id={messageId} />
      </dt>
      <dd className="flex items-center gap-2">
        <ScoreChip value={consensus?.value ?? null} size="sm" />
        {consensus === null ? null : (
          <span className="text-sm text-text-muted">
            <FormattedMessage
              id="review.summary.voiceCount"
              values={{ count: consensus.reviewers }}
            />
          </span>
        )}
      </dd>
    </div>
  )
}

/** The viewer's own reviews of this player: the one that counts, the way to review, and to take back. */
function MineCard({
  player,
  groupId,
  insights,
  mine,
}: {
  player: Player
  groupId: GroupId
  insights: GroupInsights
  mine: readonly Review[]
}) {
  const intl = useIntl()
  const format = useFormat()
  const refusal = useReviewRefusal(groupId, insights)(player.id)
  const [open, setOpen] = useState(false)
  const [withdrawing, setWithdrawing] = useState<Review>()
  const counts = currentReviews(mine)[0]
  const aboutLabel = useAboutLabel(groupId)
  if (refusal === 'self') return null

  return (
    <Section title={intl.formatMessage({ id: 'review.mine.title' })}>
      <Card className="flex flex-col gap-3" data-testid="review-mine">
        {refusal === null ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2">
              {counts === undefined ? (
                <span className="text-text-muted">
                  <FormattedMessage id="review.mine.none" />
                </span>
              ) : (
                <>
                  <ScoreChip value={counts.overall} size="sm" />
                  <span>
                    <FormattedMessage
                      id="review.mine.current"
                      values={{ date: format.date(counts.at) }}
                    />
                  </span>
                </>
              )}
            </p>
            <Button
              className="max-sm:w-full"
              onClick={() => {
                setOpen(true)
              }}
              {...reviewSheet.intent}
              data-testid="review-open"
            >
              <FormattedMessage
                id={counts === undefined ? 'review.action.review' : 'review.action.again'}
              />
            </Button>
          </div>
        ) : (
          <p className="text-text-muted" data-testid="review-refusal">
            <FormattedMessage id={`review.refusal.${refusal}`} />
          </p>
        )}

        {mine.length === 0 ? null : (
          <div className="flex flex-col gap-1 border-t border-border pt-3">
            <h3 className="text-sm font-semibold text-text-muted">
              <FormattedMessage id="review.mine.history" />
            </h3>
            <ul className="divide-y divide-border">
              {mine.map((review) => (
                <li
                  key={review.id}
                  className="flex min-h-11 items-center justify-between gap-3 py-1"
                  data-testid={`review-mine-${review.id}`}
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <ScoreChip value={review.overall} size="sm" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{format.date(review.at)}</span>
                      <span className="truncate text-sm text-text-muted">
                        {aboutLabel(review.about)}
                      </span>
                    </span>
                    {review.withdrawnAt !== undefined ? (
                      <Badge>
                        <FormattedMessage id="review.mine.withdrawn" />
                      </Badge>
                    ) : review.id === counts?.id ? (
                      <Badge tone="positive">
                        <FormattedMessage id="review.mine.counts" />
                      </Badge>
                    ) : null}
                  </span>
                  {review.withdrawnAt === undefined ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setWithdrawing(review)
                      }}
                    >
                      <FormattedMessage id="review.action.withdraw" />
                      <span className="sr-only">
                        {dot}
                        <FormattedMessage
                          id="review.action.withdrawNamed"
                          values={{ date: format.date(review.at) }}
                        />
                      </span>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <reviewSheet.Sheet
        open={open}
        onOpenChange={setOpen}
        groupId={groupId}
        playerId={player.id}
      />
      <WithdrawSheet
        review={withdrawing}
        onClose={() => {
          setWithdrawing(undefined)
        }}
      />
    </Section>
  )
}

/** A short question answered in its footer: a centred dialog is right here. */
function WithdrawSheet({ review, onClose }: { review: Review | undefined; onClose: () => void }) {
  const intl = useIntl()
  const [pending, setPending] = useState(false)
  return (
    <Sheet
      open={review !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'review.mine.withdrawTitle' })}
      description={intl.formatMessage({ id: 'review.mine.withdrawBody' })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="review-withdraw"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            <FormattedMessage id="common.cancel" />
          </Button>
          <Button
            variant="danger"
            pending={pending}
            data-testid="review-withdraw-confirm"
            onClick={() => {
              if (review === undefined) return
              setPending(true)
              void withdrawReview({ reviewId: review.id }).then((done) => {
                setPending(false)
                if (done) onClose()
              })
            }}
          >
            <FormattedMessage id="review.action.withdraw" />
          </Button>
        </>
      }
    />
  )
}

function TrendSection({
  trend,
  mine,
  everything,
}: {
  trend: readonly ReviewTrendPoint[]
  mine: readonly Review[]
  /** Organizers see every point; others only those three or more people made. */
  everything: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const end = useNow()
  const shown = everything ? trend : trend.filter((point) => point.reviewers >= minReviewersShown)
  const own = mine
    .filter((review) => review.withdrawnAt === undefined)
    .map((review) => ({ at: review.at, value: review.overall }))
    .sort((a, b) => a.at.localeCompare(b.at))
  const series: Series[] = [
    {
      id: 'group',
      name: intl.formatMessage({ id: 'review.trend.group' }),
      points: shown,
      slot: 1,
    },
    ...(own.length === 0
      ? []
      : [
          {
            id: 'mine',
            name: intl.formatMessage({ id: 'review.trend.mine' }),
            points: own,
            slot: 2 as const,
          },
        ]),
  ]
  return (
    <Section title={intl.formatMessage({ id: 'review.trend.title' })}>
      <Card className="flex flex-col gap-3" data-testid="review-trend">
        {shown.length < 2 ? (
          <p className="text-text-muted">
            <FormattedMessage id="review.trend.empty" />
          </p>
        ) : (
          <>
            <ul className="flex flex-wrap gap-3 text-sm" aria-hidden="true">
              {series.map((line) => (
                <li key={line.id} className="inline-flex items-center gap-2">
                  <span className={cn('h-0.5 w-4 rounded-full', swatches[line.slot])} />
                  {line.name}
                </li>
              ))}
            </ul>
            <HistoryChart series={series} end={end} />
            {/* The chart's table view, for whoever does not see it. */}
            <ol className="sr-only">
              {shown.map((point) => (
                <li key={point.at}>
                  <FormattedMessage
                    id="review.trend.point"
                    values={{
                      date: format.date(point.at),
                      score: format.score(point.value),
                      count: point.reviewers,
                    }}
                  />
                </li>
              ))}
            </ol>
          </>
        )}
      </Card>
    </Section>
  )
}

/**
 * The group's view of each attribute beside the organizers' numbers. Others
 * than the organizers see an attribute only once three people rated it, as
 * with the main score: fewer would give one opinion away.
 */
function AttributesSection({
  player,
  summary,
  membership,
  everything,
}: {
  player: Player
  summary: ReviewSummary
  membership: Membership | undefined
  everything: boolean
}) {
  const intl = useIntl()
  function shown(consensus: Consensus | undefined): consensus is Consensus {
    return consensus !== undefined && (everything || consensus.reviewers >= minReviewersShown)
  }
  const groups = groupsFor(player.position).filter((group) => shown(summary.groups.get(group)))
  return (
    <Section title={intl.formatMessage({ id: 'review.attributes.title' })}>
      <Card className="flex flex-col gap-2" data-testid="review-attributes-summary">
        {groups.length === 0 ? (
          <p className="text-text-muted">
            <FormattedMessage
              id={summary.groups.size === 0 ? 'review.attributes.none' : 'review.attributes.tooFew'}
            />
          </p>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="review.attributes.hint" />
            </p>
            <table className="w-full text-left">
              <thead className="text-xs text-text-muted uppercase">
                <tr>
                  <th scope="col" className="py-1 font-semibold">
                    <FormattedMessage id="review.attributes.attribute" />
                  </th>
                  <th scope="col" className="py-1 text-right font-semibold">
                    <FormattedMessage id="review.attributes.group" />
                  </th>
                  <th scope="col" className="py-1 text-right font-semibold">
                    <FormattedMessage id="review.attributes.organizers" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {groups.flatMap((group) => {
                  const consensus = summary.groups.get(group)
                  const rows = [
                    <tr key={group}>
                      <th scope="row" className="py-2 font-semibold">
                        <FormattedMessage id={`attribute.group.${group}`} />
                      </th>
                      <td className="py-2 text-right">
                        <span className="inline-flex items-center gap-2">
                          <span className="text-xs text-text-muted max-sm:sr-only">
                            <FormattedMessage
                              id="review.attributes.count"
                              values={{ count: consensus?.reviewers ?? 0 }}
                            />
                          </span>
                          <ScoreChip value={consensus?.value ?? null} size="sm" />
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        <ScoreChip
                          value={membership ? groupValue(membership.attributes, group) : null}
                          size="sm"
                        />
                      </td>
                    </tr>,
                  ]
                  for (const detail of attributesIn(group)) {
                    const value = summary.details.get(detail.name)
                    if (!shown(value)) continue
                    rows.push(
                      <tr key={detail.name} className="text-sm">
                        <th scope="row" className="py-1.5 pl-4 font-normal">
                          <FormattedMessage id={`attribute.${detail.name}`} />
                        </th>
                        <td className="py-1.5 text-right">
                          <ScoreChip value={value.value} size="sm" />
                        </td>
                        <td />
                      </tr>,
                    )
                  }
                  return rows
                })}
              </tbody>
            </table>
          </>
        )}
      </Card>
    </Section>
  )
}

/** Every review that counts, with who gave it: for the organizers, who answer for the numbers. */
function WhoSection({ summary, groupId }: { summary: ReviewSummary; groupId: GroupId }) {
  const intl = useIntl()
  const format = useFormat()
  const players = usePlayers()
  const aboutLabel = useAboutLabel(groupId)
  const rows = [...summary.current].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Section
      title={intl.formatMessage({ id: 'review.list.title' })}
      help={intl.formatMessage({ id: 'review.list.hint' })}
    >
      <Card className="p-0" data-testid="review-list">
        {rows.length === 0 ? (
          <p className="p-4 text-text-muted">
            <FormattedMessage id="review.list.empty" />
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((review) => {
              const reviewer = players.get(review.reviewerId)
              const rated = Object.keys(review.attributes).length
              return (
                <li
                  key={review.id}
                  className="flex min-h-14 items-center gap-3 px-4 py-2"
                  data-testid={`review-row-${review.id}`}
                >
                  {reviewer ? <PlayerAvatar player={reviewer} size="sm" /> : null}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate font-semibold">
                        {reviewer ? displayName(reviewer) : null}
                      </span>
                      {review.voice === 'organizer' ? (
                        <Badge>
                          <FormattedMessage id="review.list.organizer" />
                        </Badge>
                      ) : null}
                      {isOutlier(review, summary) ? (
                        <Badge tone="warning">
                          <FormattedMessage id="review.list.outlier" />
                          <span className="sr-only">
                            {dot}
                            <FormattedMessage
                              id="review.list.outlierHint"
                              values={{ gap: outlierGap }}
                            />
                          </span>
                        </Badge>
                      ) : null}
                    </span>
                    <span className="text-sm text-text-muted">
                      {format.date(review.at)}
                      {dot}
                      <span data-testid="review-about-label">{aboutLabel(review.about)}</span>
                      {rated === 0 ? null : (
                        <>
                          {dot}
                          <FormattedMessage
                            id="review.list.withAttributes"
                            values={{ count: rated }}
                          />
                        </>
                      )}
                    </span>
                  </div>
                  <ScoreChip value={review.overall} size="sm" />
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </Section>
  )
}
