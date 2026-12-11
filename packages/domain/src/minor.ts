import type { Instant } from './ids'
import type { Player } from './player'

/*
 * Who is a minor on a given day (architecture.md section 6, "Age"). A leaf
 * module, importing types alone, so `contact.ts`, which `player.ts` imports,
 * can ask it too.
 */

/**
 * Whether the app treats someone as a minor on the day of `at`: the one
 * question every rule and screen that protects a minor asks, and the only
 * place that answers it. Age is ignored (the owner, 2026-12-10, C24.2): any
 * age may use the app, so nobody is one, whatever their row holds. A row's
 * `ageBand` and `adultFrom` are what was recorded, not a rule. An age rule
 * comes back by answering here, once the legal consultation has set it.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- every caller says whom and when, so an age rule comes back here alone
export function isMinorOn(_player: Pick<Player, 'ageBand' | 'adultFrom'>, _at: Instant): boolean {
  return false
}

/**
 * The day an age rule reads `at` as: an answer that asks `isMinorOn` holds it
 * in its tag, so it is asked again when who is a minor may have changed. An
 * age rule that comes back reads its day here too.
 */
export function ageDayOf(at: Instant): string {
  return at.slice(0, 10)
}
