import { type GroupId } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { ChevronRight, ListOrdered } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { type ScopeSearch } from './scope-search'

/**
 * The group's general ranking, by everyone's overall: the list view of the
 * group's Elenco (C15.6), not one more ranking of the period, so it says what
 * makes it different. It is everyone in the group, from a pelada too: the
 * list has the roster's filters, not the statistics'.
 */
export function OverallLink({
  groupId,
  hintId,
}: {
  groupId: GroupId
  /** Who counted where it was opened: not read since the list is the roster's (kept for its callers). */
  search?: ScopeSearch
  hintId: MessageKey
}) {
  return (
    <Link
      to="/app/grupo/$groupId/jogadores"
      params={{ groupId }}
      search={{ vista: 'lista' }}
      data-testid="stats-overall-ranking"
      className="flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-2 hover:border-text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action @3xl:self-start"
    >
      <ListOrdered aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          <FormattedMessage id="stats.overall.link" />
        </span>
        <span className="block text-sm text-text-muted">
          <FormattedMessage id={hintId} />
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
    </Link>
  )
}
