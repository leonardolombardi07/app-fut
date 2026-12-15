import { type Competition, type CompetitionId } from '@repo/domain'
import { Gauge } from 'lucide-react'
import { Suspense } from 'react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import { onDemand } from '@/lib/on-demand'
import { useOpenSide, type OpenSide } from '../../../../-shared/player-peek'
import { ReviewButton } from '../../../../-shared/review/review-button'
import { SideLoading } from '../../../../-shared/side-view'
import { useHeaderReview } from './use-championship-review'

/* The same review as a pelada's (architecture.md 18 "The logging review"). */

const side = onDemand(() => import('./review-side').then((module) => module.ReviewSide))
const ReviewSide = side.Component

export function ChampionshipReview({ competition }: { competition: Competition }) {
  const openSide = useOpenSide()
  if (openSide === undefined) return null
  return (
    <Suspense fallback={<span aria-hidden="true" className="size-11 shrink-0" />}>
      <Trigger competition={competition} openSide={openSide} />
    </Suspense>
  )
}

function Trigger({ competition, openSide }: { competition: Competition; openSide: OpenSide }) {
  const review = useHeaderReview(competition)
  if (review.score === null) return null
  return (
    <ReviewButton
      review={review}
      onIntent={side.preload}
      onOpen={() => {
        openReview(openSide, competition.id)
      }}
    />
  )
}

/** For the header's "..." menu, where a narrow header folds it. */
export function ChampionshipReviewItem({ competition }: { competition: Competition }) {
  const openSide = useOpenSide()
  if (openSide === undefined) return null
  return (
    /* Its own reads never hold back the menu. */
    <Suspense fallback={null}>
      <Item competition={competition} openSide={openSide} />
    </Suspense>
  )
}

function Item({ competition, openSide }: { competition: Competition; openSide: OpenSide }) {
  const intl = useIntl()
  const review = useHeaderReview(competition)
  if (review.score === null) return null
  return (
    <MenuItem
      testId="competition-review"
      icon={<Gauge className="size-4" />}
      onSelect={() => {
        side.preload()
        openReview(openSide, competition.id)
      }}
    >
      {intl.formatMessage(
        { id: 'dataReview.open' },
        { score: String(review.score), count: review.count },
      )}
    </MenuItem>
  )
}

function openReview(openSide: OpenSide, competitionId: CompetitionId): void {
  openSide(`review-${competitionId}`, (close) => (
    /* Its frame opens at once; the list comes with its code. */
    <Suspense fallback={<ReviewLoading onClose={close} />}>
      <ReviewSide competitionId={competitionId} onClose={close} />
    </Suspense>
  ))
}

function ReviewLoading({ onClose }: { onClose: () => void }) {
  const intl = useIntl()
  return <SideLoading title={intl.formatMessage({ id: 'dataReview.title' })} onClose={onClose} />
}
