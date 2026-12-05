import { type Bonds, type SessionId } from '@repo/domain'
import { type Squad } from '../use-squad'

/**
 * What a team's page reads besides its teams, a pelada day's or a
 * championship's: who the people are and who knows whom.
 */
export type TeamPageData = {
  squad: Squad
  bonds: Bonds
  /** A pelada day's, for what a player opened from the page compares within. */
  sessionId?: SessionId | undefined
}
