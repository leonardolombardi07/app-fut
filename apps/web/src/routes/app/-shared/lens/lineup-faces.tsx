import { UserRound } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip } from '@/components/ui/chip'
import { Tooltip } from '@/components/ui/tooltip'

/*
 * Whether a lineup's marks hold the players' faces instead of their initials
 * (C16.5): a view of this person on this device, kept for every lineup (a
 * pelada's and a championship's) and never part of the match.
 */

const storageKey = 'lineup:faces'
const listeners = new Set<() => void>()

function read(): boolean {
  return window.localStorage.getItem(storageKey) === 'on'
}

/* Initials until the device says otherwise. */
function onServer(): boolean {
  return false
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return function unsubscribe() {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useLineupFaces(): boolean {
  return useSyncExternalStore(subscribe, read, onServer)
}

function setLineupFaces(faces: boolean): void {
  if (faces) window.localStorage.setItem(storageKey, 'on')
  else window.localStorage.removeItem(storageKey)
  for (const listener of listeners) listener()
}

/** The lineup's control: faces in the marks, or initials. */
export function FacesToggle() {
  const intl = useIntl()
  const faces = useLineupFaces()
  return (
    <Tooltip label={intl.formatMessage({ id: 'lens.faces.tooltip' })}>
      <Chip
        active={faces}
        data-testid="lineup-faces"
        onClick={() => {
          setLineupFaces(!faces)
        }}
      >
        <UserRound aria-hidden="true" className="size-4" />
        <FormattedMessage id="lens.faces" />
      </Chip>
    </Tooltip>
  )
}
