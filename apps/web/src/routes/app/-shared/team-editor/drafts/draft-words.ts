import {
  checkDraft,
  type BoardTeam,
  type DraftCheck,
  type TeamDraft,
  type TeamDraftContext,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { type IntlShape } from 'react-intl'
import { type DraftBoard } from './draft-editor'

/**
 * What differs in the words of a day's drafts and a championship's: who
 * waits is who is present on a day, who is signed up in a championship.
 */
type DraftWords = {
  help: MessageKey
  emptyHint: MessageKey
  full: MessageKey
  gone: MessageKey
  unplaced: MessageKey
  useGone: MessageKey
  useUnplaced: MessageKey
}

const sessionWords: DraftWords = {
  help: 'drafts.help',
  emptyHint: 'drafts.empty.hint',
  full: 'drafts.full',
  gone: 'drafts.gone',
  unplaced: 'drafts.unplaced',
  useGone: 'drafts.use.gone',
  useUnplaced: 'drafts.use.unplaced',
}

const competitionWords: DraftWords = {
  help: 'drafts.championship.help',
  emptyHint: 'drafts.championship.empty.hint',
  full: 'drafts.championship.full',
  gone: 'drafts.championship.gone',
  unplaced: 'drafts.championship.unplaced',
  useGone: 'drafts.championship.use.gone',
  useUnplaced: 'drafts.championship.use.unplaced',
}

export function draftWords(context: TeamDraftContext): DraftWords {
  return context.kind === 'session' ? sessionWords : competitionWords
}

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

/**
 * A draft read against who may be on the place's teams now. Someone the
 * place's own teams keep (a championship's roster keeps who left the group)
 * is never counted as gone, so using a copy of the teams drops nobody.
 */
export function draftCheck(board: DraftBoard, teams: readonly BoardTeam[]): DraftCheck {
  const check = checkDraft(teams, board.squad.poolIds)
  return { ...check, gone: check.gone.filter((id) => !board.stays.has(id)) }
}
