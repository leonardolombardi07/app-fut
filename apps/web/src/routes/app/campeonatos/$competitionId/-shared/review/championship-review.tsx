import { type Competition, type CompetitionId } from '@repo/domain'
import { Suspense } from 'react'
import { onDemand } from '@/lib/on-demand'
import { useOpenSide, type OpenSide } from '../../../../-shared/player-peek'
import { ReviewButton } from '../../../../-shared/review/review-button'
import { useHeaderReview } from './use-championship-review'

/*
 * The data assistant of a championship (C6.4), for its organizers: the same
 * review as a pelada's, game by game, in the same place, the header.
 */

const side = onDemand(() => import('./review-side').then((module) => module.ReviewSide))
const ReviewSide = side.Component

/** The header's way in, beside the championship's other icons. */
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

function openReview(openSide: OpenSide, competitionId: CompetitionId): void {
  openSide(`review-${competitionId}`, (close) => (
    <Suspense fallback={null}>
      <ReviewSide competitionId={competitionId} onClose={close} />
    </Suspense>
  ))
}
