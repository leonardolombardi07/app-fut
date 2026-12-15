import { type GroupId, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Clapperboard } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'

/**
 * To one player's year as a story. Only for the group's own people, and for
 * someone with something to tell. Its words are in an area every place that
 * shows it already loads: the story's own texts come with the story.
 */
export function RetrospectiveLink({
  groupId,
  playerId,
  year,
  className,
}: {
  groupId: GroupId
  playerId: PlayerId
  /** Without it, the newest year they are in. */
  year?: number | undefined
  className?: string
}) {
  return (
    <Link
      to="/app/grupo/$groupId/retrospectiva"
      params={{ groupId }}
      search={{ jogador: playerId, ano: year }}
      data-testid="retrospective-link"
      className={cn(
        buttonClass({ variant: 'secondary', size: 'sm' }),
        'max-md:min-h-11',
        className,
      )}
    >
      <Clapperboard aria-hidden="true" className="size-4" />
      <FormattedMessage id="yearStory.action" />
    </Link>
  )
}
