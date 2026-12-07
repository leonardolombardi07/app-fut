import { NotebookPen } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'

/**
 * The way to the drafts (a day's or a championship's) from the Times toolbar,
 * for who may edit the teams: it opens their list. Lit while a draft is the
 * one on screen. On a phone it is the icon and how many there are, as the
 * toolbar's other controls.
 */
export function DraftsButton({
  count,
  active,
  onOpen,
}: {
  count: number
  active: boolean
  onOpen: () => void
}) {
  const intl = useIntl()
  return (
    <Tooltip label={intl.formatMessage({ id: 'drafts.title' })}>
      <button
        type="button"
        className={cn(chipClass(active), 'shrink-0 max-md:min-w-11 max-md:px-3')}
        data-testid="teams-drafts"
        onClick={onOpen}
      >
        <NotebookPen aria-hidden="true" className="size-4" />
        <span className="max-md:sr-only">
          <FormattedMessage id="drafts.open" />
        </span>
        {count > 0 ? <span className="tabular-nums">{count}</span> : null}
      </button>
    </Tooltip>
  )
}
