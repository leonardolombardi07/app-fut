import { type Bonds, type SessionId } from '@repo/domain'
import { type Squad } from '../use-squad'

export type TeamPageData = {
  squad: Squad
  bonds: Bonds
  /** A pelada day's, for what a player opened from the page compares within. */
  sessionId?: SessionId | undefined
}
