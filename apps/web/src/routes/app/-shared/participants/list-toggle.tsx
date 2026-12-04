import { UserMinus, UserPlus } from 'lucide-react'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'

/*
 * The pieces of a list of who takes part, picked one by one: the pelada's
 * "Lista de confirmados" and the players of a new championship. Each list
 * keeps its own state and words; these only draw.
 */

/**
 * Takes someone off the list, or puts them on it, in one tap as big as a
 * thumb: what it does is its icon and its name, never a box to read.
 */
export function ListToggle({
  label,
  going,
  busy = false,
  testId,
  onToggle,
}: {
  /** What a tap does, with the person's name: "Tirar Ana da lista". */
  label: string
  /** On the list: the tap takes them off. */
  going: boolean
  /** A change on its way: the button waits for it. */
  busy?: boolean
  testId: string
  onToggle: () => void
}) {
  return (
    <IconButton
      label={label}
      disabled={busy}
      aria-busy={busy}
      data-testid={testId}
      className={cn(
        '-my-1 -mr-2 text-text-muted',
        going ? 'hover:text-danger' : 'hover:text-positive',
      )}
      onClick={onToggle}
    >
      {going ? (
        <UserMinus aria-hidden="true" className="size-5" />
      ) : (
        <UserPlus aria-hidden="true" className="size-5" />
      )}
    </IconButton>
  )
}
