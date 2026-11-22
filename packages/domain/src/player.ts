import { z } from 'zod'
import { PlayerId } from './ids'

export const Position = z.enum(['goalkeeper', 'defender', 'midfielder', 'forward'])
export type Position = z.infer<typeof Position>

/**
 * A Player is the person in the game. It can exist with no account at all
 * (a guest added by an admin or created from an invite link) and be claimed later.
 */
export const PlayerAccount = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('guest') }),
  z.object({
    kind: z.literal('claimed'),
    /** Document plus liveness check passed. We store the result, never the document. */
    identityVerified: z.boolean(),
  }),
])
export type PlayerAccount = z.infer<typeof PlayerAccount>

export const Player = z.object({
  id: PlayerId,
  name: z.string().min(1),
  nickname: z.string().min(1).optional(),
  position: Position,
  account: PlayerAccount,
  /** Teens get restricted defaults: never discoverable, no charges in their name. */
  ageBand: z.enum(['adult', 'teen']),
})
export type Player = z.infer<typeof Player>

export function displayName(player: Pick<Player, 'name' | 'nickname'>): string {
  return player.nickname ?? player.name
}

/** Up to two initials, for generated avatars. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''
  return (first + last).toUpperCase()
}
