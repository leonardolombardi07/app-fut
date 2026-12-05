import { type MessageKey } from '@repo/i18n'
import { type PlayerId, type TeamId } from '@repo/domain'
import { type ReactNode } from 'react'

/** What is going on with one player, beyond the teams: read-only marks on their card. */
export type CardMark = {
  /** Playing for a team that is not theirs, in words ("no Verde"): their card is dimmed. */
  lent?: ReactNode
  /** How much they played, in words. Shown when this person asks for it (`CardDisplay.games`). */
  games?: ReactNode
  /** Their place in the line of who comes in, while they wait without a team. */
  turn?: number | undefined
}

/**
 * What happens around the teams while they are being used, for a board that
 * has such a thing (a pelada's day being played): read-only marks that cost
 * no room. Everything is said by whoever owns the board, in plain values, so
 * the board knows nothing of matches. Absent, the board is only its teams.
 */
export type BoardStatus = {
  /** What a team's column says first under its name: playing, next, outside for how long. */
  ofTeam: ReadonlyMap<TeamId, ReactNode>
  ofPlayer: ReadonlyMap<PlayerId, CardMark>
  /** The order the people waiting come in, in place of the order they joined in. */
  waiting?: {
    order: readonly PlayerId[]
    /** What that order is called, in the column's menu and under its title. */
    label: MessageKey
  }
  /** The switch that shows `CardMark.games` on the cards, as the card display panel names it. */
  games?: { label: string }
}
