import { ListFilter } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'

/**
 * A list's filters behind one icon on a narrow toolbar (`@2xl:hidden` where
 * the toolbar shows them inline): a sheet with every filter, and a dot with
 * how many are on, so nothing filters the list unseen. Each choice applies
 * at once; the footer only closes it.
 */
export function FiltersButton({
  activeCount,
  testId,
  className,
  children,
}: {
  activeCount: number
  testId: string
  className?: string
  /** The filters, laid out to wrap in the sheet. */
  children: ReactNode
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  return (
    <>
      <IconButton
        label={intl.formatMessage({ id: 'table.filters.count' }, { count: activeCount })}
        data-testid={`${testId}-open`}
        className={cn(
          'relative size-11 md:size-9',
          activeCount > 0 && 'bg-surface-muted',
          className,
        )}
        onClick={() => {
          setOpen(true)
        }}
      >
        <ListFilter aria-hidden="true" className="size-4" />
        {activeCount > 0 ? (
          <span className="absolute top-1 right-1 inline-flex size-4 items-center justify-center rounded-full bg-action text-xs leading-none font-semibold text-on-action tabular-nums md:top-0 md:right-0">
            {activeCount}
          </span>
        ) : null}
      </IconButton>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={intl.formatMessage({ id: 'table.filters' })}
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        testId={`${testId}-sheet`}
        footer={
          <Button
            className="w-full"
            data-testid={`${testId}-done`}
            onClick={() => {
              setOpen(false)
            }}
          >
            <FormattedMessage id="table.filters.done" />
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2">{children}</div>
      </Sheet>
    </>
  )
}
