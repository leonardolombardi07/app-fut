import { displayName, type PlayerId, type SubjectKey } from '@repo/domain'
import { useMemo, type MouseEvent } from 'react'
import { useIntl } from 'react-intl'
import { usePlayer } from '@/lib/data'
import { usePeek } from '../player-peek'

export type Back = { label: string; onBack: () => void }

/** The way back for a click, or none when it came from a page that stays in view. */
const noKeys: readonly SubjectKey[] = []

export type BackFrom = (event: MouseEvent) => Back | undefined

/**
 * A view opened from inside a player's panel takes the panel's place, so it
 * leads back to the player, on the tab it was opened from.
 */
export function useBackToPlayer(playerId: PlayerId): BackFrom {
  const intl = useIntl()
  const peek = usePeek()
  /* Opened from the player's panel, which holds the subject they are read from. */
  const player = usePlayer(playerId, noKeys)
  return useMemo(() => {
    const name = player === undefined ? '' : displayName(player)
    return function backFrom(event: MouseEvent) {
      if (peek === undefined) return undefined
      if (event.currentTarget.closest('[data-testid^="player-panel"]') === null) return undefined
      return {
        label: intl.formatMessage({ id: 'stats.backTo.player' }, { name }),
        onBack: () => {
          peek(playerId, { tab: 'estatisticas' })
        },
      }
    }
  }, [intl, peek, player, playerId])
}
