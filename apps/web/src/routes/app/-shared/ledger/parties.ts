import { displayName, type Party, type Player, type PlayerId } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { unknownValue } from '@/lib/punctuation'

/** Names a party for the screen: "Caixa", "Voce", or the player's name. */
export type NameOf = (party: Party, options?: { you?: boolean }) => string

export function usePartyNames(players: ReadonlyMap<PlayerId, Player>, viewer: PlayerId): NameOf {
  const intl = useIntl()
  return useMemo(() => {
    const pot = intl.formatMessage({ id: 'ledger.party.pot' })
    const you = intl.formatMessage({ id: 'ledger.party.you' })
    return (party, options) => {
      if (party === 'pot') return pot
      if (party === viewer && options?.you !== false) return you
      const player = players.get(party)
      return player ? displayName(player) : unknownValue
    }
  }, [intl, players, viewer])
}
