import { type PlayerId } from '@repo/domain'
import { useSyncExternalStore, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'
import { nameOf, type Squad } from '../use-squad'

/* Below the width where a sheet turns into a side column (`Sheet`'s `md`). */
const phoneQuery = '(max-width: 47.999rem)'

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(phoneQuery)
  media.addEventListener('change', listener)
  return function unsubscribe() {
    media.removeEventListener('change', listener)
  }
}

/**
 * Whether the screen is a phone's: who scored and who kicked are then asked
 * on the whole screen, with targets a thumb hits at the side of the pitch.
 * The server renders the wider layout; nothing is open there anyway.
 */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  )
}

/**
 * One question about a person on the whole of a phone's screen: big faces
 * and names, close in the header (the same as skipping: what was tapped
 * before it already counts), its own toast anchor, and the actions in a
 * footer that stays in reach while the list scrolls.
 */
export function PickScreen({
  open,
  title,
  description,
  people,
  squad,
  chosen,
  first,
  footer,
  testId,
  onPick,
  onClose,
}: {
  open: boolean
  title: string
  /** Whose: the team's name. */
  description?: string | undefined
  people: readonly PlayerId[]
  squad: Squad
  /** Already named: marked, and a tap on it keeps it. */
  chosen?: PlayerId | undefined
  /** An answer before the people, as big as they are, such as "Sem assistência". */
  first?: ReactNode
  footer: ReactNode
  testId: string
  onPick: (playerId: PlayerId) => void
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      phone="full"
      title={title}
      {...(description === undefined ? {} : { description })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      footer={footer}
      testId={testId}
    >
      <ul className="grid grid-cols-2 gap-3 pb-2">
        {first === undefined ? null : <li className="min-w-0">{first}</li>}
        {people.map((playerId) => {
          const person = squad.byId.get(playerId)
          const picked = chosen === playerId
          return (
            <li key={playerId} className="min-w-0">
              <button
                type="button"
                aria-pressed={chosen === undefined ? undefined : picked}
                data-testid={`${testId}-${playerId}`}
                onClick={() => {
                  onPick(playerId)
                }}
                className={cn(
                  pickTarget,
                  picked ? 'border-action bg-surface-muted' : 'border-border',
                )}
              >
                {person === undefined ? null : (
                  <PlayerAvatar player={person.player} size="lg" zoomable={false} />
                )}
                <span className="line-clamp-2 max-w-full text-center break-words">
                  {nameOf(squad, playerId)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

/** A target of the list: the whole card is the button, far above 44px. */
export const pickTarget =
  'flex min-h-32 w-full min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border-2 p-2 text-base font-semibold transition-transform active:scale-95 active:bg-surface-muted'
