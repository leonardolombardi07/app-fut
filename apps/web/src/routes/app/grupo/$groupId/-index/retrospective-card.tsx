import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { stageCardClass } from '@/components/ui/card'
import { cn } from '@/lib/cn'

/**
 * Celebration register: the viewer's own year in this group, as a story.
 * Shown with nothing logged too, saying so: the story's page then offers the
 * other years and people. Props only, so the story's code stays in its chunk.
 */
export function RetrospectiveCard({
  groupId,
  viewerId,
  year,
  played,
}: {
  groupId: GroupId
  viewerId: PlayerId
  year: number
  /** Whether the year has anything of the viewer's to tell. */
  played: boolean
}) {
  return (
    <Link
      to="/app/grupo/$groupId/retrospectiva"
      params={{ groupId }}
      search={{ jogador: viewerId, ano: year }}
      data-testid="home-retrospective"
      className={cn(
        stageCardClass,
        'group flex min-h-11 items-center justify-between gap-4 hover:bg-stage-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-volt',
      )}
    >
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-teletext text-lg tracking-widest text-volt uppercase">
          <FormattedMessage id="home.mine.story.kicker" />
        </span>
        <span className="font-stencil text-4xl leading-none uppercase">
          <FormattedMessage id="home.mine.story.title" values={{ year: String(year) }} />
        </span>
        <span className="mt-1 text-sm text-on-stage-muted">
          {played ? (
            <FormattedMessage id="home.mine.story.full" />
          ) : (
            <FormattedMessage id="home.mine.story.empty" />
          )}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-volt text-on-volt group-active:scale-95"
      >
        <ArrowRight className="size-5" />
      </span>
    </Link>
  )
}
