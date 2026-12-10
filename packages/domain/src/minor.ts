import type { Instant } from './ids'
import type { Player } from './player'

/*
 * Who is a minor on a given day (architecture.md section 6, "Minors"). A leaf
 * module, importing types alone, so `contact.ts`, which `player.ts` imports,
 * can ask it too.
 */

/**
 * Whether someone is a minor on the day of `at`: the one question every rule
 * and screen asks. A minor stops being one on their `adultFrom`, by the date
 * alone: no command, no job, no row rewritten. A minor without one (registered
 * before it was kept, or whose birth date nobody gave) stays a minor. So does
 * a `withheld` band (a row served to a stranger, which never has `adultFrom`):
 * an age nobody may know gets a minor's care on every day. The day is the
 * instant's UTC date, as `ageOn` reads it.
 */
export function isMinorOn(player: Pick<Player, 'ageBand' | 'adultFrom'>, at: Instant): boolean {
  if (player.ageBand === 'adult') return false
  return player.adultFrom === undefined || at.slice(0, 10) < player.adultFrom
}
