import { sessionDeciderRule, type DeciderRule, type Session } from '@repo/domain'
import { useRotationRules, useSessionPlay } from '@/lib/data'
import { type ShootoutDefaults } from '../../../-shared/match/deciders/shootout-flow'

/** A pelada's shoot-out is best of three unless someone says otherwise (design/match-deciders.md 2.5). */
const peladaBestOf = 3

/**
 * What settles a level match on this day: the day's draw rule, which only
 * says what the card at the whistle offers first (every level score is asked
 * about, with every way a championship game has), and how a shoot-out starts
 * (best of three, penalties, the running kind offered on a society court).
 */
export function useSessionDeciders(
  session: Pick<Session, 'groupId' | 'rotation' | 'venueId' | 'courtId' | 'playersPerTeam'>,
): {
  rule: DeciderRule
  defaults: ShootoutDefaults
  asksAlways: true
} {
  const rules = useRotationRules(session)
  const play = useSessionPlay(session)
  return {
    rule: sessionDeciderRule(rules),
    asksAlways: true,
    defaults: { bestOf: peladaBestOf, style: 'penalty', society: play.format === 'society' },
  }
}
