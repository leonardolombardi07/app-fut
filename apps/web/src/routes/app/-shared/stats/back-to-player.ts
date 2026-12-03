import { displayName, type PlayerId } from '@repo/domain'
import { useMemo, type MouseEvent } from 'react'
import { useIntl } from 'react-intl'
import { usePlayer } from '@/lib/data'
import { usePeek } from '../player-peek'

/** The way back to what a view beside the screen was opened from. */
export type Back = { label: string; onBack: () => void }

/** The way back for a click, or none when it came from a page that stays in view. */
export type BackFrom = (event: MouseEvent) => Back | undefined

/**
 * A view opened from inside a player's panel takes the panel's place, so it
 * leads back to the player, on the tab it was opened from. Opened from the
 * player's own page, the page stays beside it and needs no way back.
 */
export function useBackToPlayer(playerId: PlayerId): BackFrom {
  const intl = useIntl()
  const peek = usePeek()
  const player = usePlayer(playerId)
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
