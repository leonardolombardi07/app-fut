import { type MessageKey } from '@repo/i18n'
import { type PlayerId, type TeamId } from '@repo/domain'
import { type ReactNode } from 'react'

/** Read-only marks on a player's card. */
export type CardMark = {
  /** Playing for a team that is not theirs, in words ("no Verde"): their card is dimmed. */
  lent?: ReactNode
  /** Shown when this person asks for it (`CardDisplay.games`). */
  games?: ReactNode
  /** Their place in the line of who comes in, while they wait without a team. */
  turn?: number | undefined
}

/**
 * Read-only marks around the teams (a pelada's day being played). Everything
 * is said by whoever owns the board, in plain values, so the board knows
 * nothing of matches.
 */
export type BoardStatus = {
  /** What a team's column says first under its name: playing, next, outside for how long. */
  ofTeam: ReadonlyMap<TeamId, ReactNode>
  ofPlayer: ReadonlyMap<PlayerId, CardMark>
  /** The order the people waiting come in, in place of the order they joined in. */
  waiting?: {
    order: readonly PlayerId[]
    label: MessageKey
  }
  /** The switch that shows `CardMark.games` on the cards, as the card display panel names it. */
  games?: { label: string }
}
