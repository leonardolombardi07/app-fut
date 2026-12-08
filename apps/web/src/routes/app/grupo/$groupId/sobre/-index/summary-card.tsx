import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { aboutTabById } from '../../../../-shared/about-tabs'
import { type GroupTab } from '../../../../-shared/group-tabs'

/**
 * One part of the group in a few lines; the whole card opens its tab. Never
 * an editor: changes are made in the tab, so each one lives in one place.
 */
export function SummaryCard({
  tab,
  children,
}: {
  tab: Exclude<GroupTab, 'geral'>
  children: ReactNode
}) {
  const intl = useIntl()
  const { label, icon: Icon } = aboutTabById[tab]

  return (
    <Link
      to="."
      search={{ aba: tab }}
      data-testid={`about-summary-${tab}`}
      className="flex h-full min-h-16 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
    >
      <span className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
        <span className="min-w-0 flex-1 truncate font-semibold">
          {intl.formatMessage({ id: label })}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      </span>
      <span className="flex min-w-0 flex-col gap-1 text-sm">{children}</span>
    </Link>
  )
}

/** The first thing to do in an empty part, for who may do it. Reads as an action; the card is the target. */
export function FirstAction({ children }: { children: ReactNode }) {
  return <span className="font-semibold text-action">{children}</span>
}
