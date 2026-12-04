import { type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { metrics } from '../metrics'
import { metricGroupIds, metricGroups, toggled, type HideableColumnId } from './filters'

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function ColumnsSheet(props: ComponentProps<typeof ColumnsSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <ColumnsSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Which statistics the table shows, family by family, with a switch to take a
 * whole family on or off. Applies as it changes: the table is right behind
 * the sheet on a wide screen.
 */
function ColumnsSheetContent({
  open,
  onOpenChange,
  hidden,
  onChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  hidden: ReadonlySet<HideableColumnId>
  onChange: (next: ReadonlySet<HideableColumnId>) => void
}) {
  const intl = useIntl()

  function toggle(id: HideableColumnId, label: string) {
    return (
      <div key={id} data-testid={`stats-column-toggle-${id}`}>
        <Switch
          label={label}
          checked={!hidden.has(id)}
          onCheckedChange={() => {
            onChange(toggled(hidden, id))
          }}
        />
      </div>
    )
  }

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      phone="full"
      title={intl.formatMessage({ id: 'attribute.table.columns' })}
      size="wide"
      footer={
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          <Button
            variant="secondary"
            data-testid="stats-columns-reset"
            onClick={() => {
              onChange(new Set())
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="attribute.table.columns.reset" />
          </Button>
          <Button
            data-testid="stats-columns-done"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="common.close" />
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6" data-testid="stats-columns">
        <div className="grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2">
          {metricGroupIds.map((group) => {
            const ids = metricGroups[group]
            const allShown = ids.every((id) => !hidden.has(id))
            return (
              <fieldset key={group} className="flex flex-col">
                <legend className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    <FormattedMessage id={`stats.table.group.${group}`} />
                  </span>
                </legend>
                <div className="mt-1">
                  {ids.map((id) => toggle(id, intl.formatMessage({ id: metrics[id].label })))}
                  {group === 'results'
                    ? toggle('form', intl.formatMessage({ id: 'stats.table.form' }))
                    : null}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  data-testid={`stats-columns-group-${group}`}
                  onClick={() => {
                    const next = new Set(hidden)
                    for (const id of ids) {
                      if (allShown) next.add(id)
                      else next.delete(id)
                    }
                    onChange(next)
                  }}
                >
                  <FormattedMessage
                    id={allShown ? 'stats.table.group.hideAll' : 'stats.table.group.showAll'}
                  />
                </Button>
              </fieldset>
            )
          })}
        </div>
      </div>
    </Sheet>
  )
}
