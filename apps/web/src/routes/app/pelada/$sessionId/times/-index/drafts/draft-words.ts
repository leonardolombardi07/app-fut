import { type TeamDraft } from '@repo/domain'
import { type IntlShape } from 'react-intl'

/** What a draft is called: its name, else its number ("Rascunho 3"). */
export function draftName(intl: IntlShape, draft: Pick<TeamDraft, 'name' | 'number'>): string {
  return draft.name ?? intl.formatMessage({ id: 'drafts.numbered' }, { number: draft.number })
}

const units = [
  { unit: 'day', ms: 24 * 60 * 60_000 },
  { unit: 'hour', ms: 60 * 60_000 },
  { unit: 'minute', ms: 60_000 },
] as const

/** "há 2 h": how long ago a draft was made, in its largest whole unit. */
export function ago(intl: IntlShape, at: string, now: string): string {
  const elapsed = Math.max(0, Date.parse(now) - Date.parse(at))
  for (const { unit, ms } of units) {
    if (elapsed >= ms) {
      return intl.formatRelativeTime(-Math.floor(elapsed / ms), unit, { style: 'short' })
    }
  }
  return intl.formatMessage({ id: 'drafts.justNow' })
}
