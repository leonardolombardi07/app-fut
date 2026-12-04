import { type Session } from '@repo/domain'
import { ListChecks } from 'lucide-react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { useRoster } from '@/lib/data'
import { fillText, fillTone } from './fill'
import { useOpenParticipants } from './participants-side'

/**
 * The header's way to the list of who is going, with how many are confirmed
 * over the icon, coloured by how full the day is. It reads only the answers.
 */
export function ParticipantsButton({ session }: { session: Session }) {
  const intl = useIntl()
  const roster = useRoster(session.id, session.capacity)
  const open = useOpenParticipants(session.id)
  if (open === undefined) return null
  const count = roster.confirmed.length
  return (
    <IconButton
      label={intl.formatMessage({ id: 'participants.open' }, { count })}
      aria-haspopup="dialog"
      data-testid="participants-open"
      className="relative sm:size-9 [&>svg]:size-4.5"
      onClick={open}
    >
      <ListChecks aria-hidden="true" />
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-0 -right-1 min-w-4 rounded-full bg-surface px-0.5 text-center text-xs leading-4 font-bold tabular-nums',
          fillText[fillTone(count, session.capacity)],
        )}
        data-testid="participants-open-count"
      >
        {count}
      </span>
    </IconButton>
  )
}
