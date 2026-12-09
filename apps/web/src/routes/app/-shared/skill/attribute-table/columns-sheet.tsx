import { AttributeGroup } from '@repo/domain'
import { type ReactNode, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { FieldHelp } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { factLabel } from './columns'
import {
  defaultLayout,
  facts,
  isShown,
  toggled,
  withShown,
  type HideableColumnId,
  type Layout,
} from './filters'

function Section({
  title,
  help,
  children,
}: {
  title: string
  help?: string
  children: ReactNode
}) {
  return (
    <fieldset className="flex flex-col">
      {/* The "?" inside the legend: a fieldset's legend must be its first child. */}
      <legend className="flex items-center gap-1 text-sm font-semibold">
        {title}
        {help === undefined ? null : <FieldHelp label={title} help={help} />}
      </legend>
      <div className="mt-2">{children}</div>
    </fieldset>
  )
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function ColumnsSheet(props: ComponentProps<typeof ColumnsSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <ColumnsSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Applies as it changes: the table is right behind the sheet on a wide screen.
 * Showing a column and opening a group into its details are separate
 * sections, so every switch lines up and the details read as one set of
 * choices.
 */
function ColumnsSheetContent({
  open,
  onOpenChange,
  layout,
  onChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  layout: Layout
  onChange: (next: Layout) => void
}) {
  const intl = useIntl()
  const allOpen = AttributeGroup.options.every((group) => layout.open.has(group))

  function shown(id: HideableColumnId, label: string) {
    return (
      <div key={id} data-testid={`column-toggle-${id}`}>
        <Switch
          label={label}
          checked={isShown(layout, id)}
          onCheckedChange={(checked) => {
            onChange(withShown(layout, id, checked))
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
            data-testid="columns-reset"
            onClick={() => {
              onChange({ ...defaultLayout, wrap: layout.wrap })
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="attribute.table.columns.reset" />
          </Button>
          <Button
            data-testid="columns-done"
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="common.close" />
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6" data-testid="attribute-columns">
        <Section title={intl.formatMessage({ id: 'attribute.table.columns.shown' })}>
          <div className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
            {shown('position', intl.formatMessage({ id: 'attribute.table.position' }))}
            {shown('overall', intl.formatMessage({ id: 'attribute.rating' }))}
            {shown('general', intl.formatMessage({ id: 'attribute.table.general' }))}
            {AttributeGroup.options.map((group) =>
              shown(group, intl.formatMessage({ id: `attribute.group.${group}` })),
            )}
          </div>
        </Section>

        <Section
          title={intl.formatMessage({ id: 'attribute.table.columns.facts' })}
          help={intl.formatMessage({ id: 'attribute.table.columns.facts.description' })}
        >
          <div className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
            {facts.map((fact) => shown(fact, intl.formatMessage({ id: factLabel[fact] })))}
          </div>
        </Section>

        <Section
          title={intl.formatMessage({ id: 'attribute.table.details' })}
          help={intl.formatMessage({ id: 'attribute.table.details.description' })}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {AttributeGroup.options.map((group) => (
              <Chip
                key={group}
                active={layout.open.has(group)}
                disabled={layout.hidden.has(group)}
                data-testid={`column-details-${group}`}
                onClick={() => {
                  onChange({ ...layout, open: toggled(layout.open, group) })
                }}
              >
                <FormattedMessage id={`attribute.group.${group}`} />
              </Chip>
            ))}
            <Button
              variant="ghost"
              size="sm"
              data-testid={allOpen ? 'columns-close-all' : 'columns-open-all'}
              onClick={() => {
                onChange({ ...layout, open: allOpen ? new Set() : new Set(AttributeGroup.options) })
              }}
            >
              <FormattedMessage
                id={
                  allOpen ? 'attribute.table.details.closeAll' : 'attribute.table.details.openAll'
                }
              />
            </Button>
          </div>
        </Section>

        <Section title={intl.formatMessage({ id: 'attribute.table.display' })}>
          <div data-testid="column-wrap">
            <Switch
              label={intl.formatMessage({ id: 'attribute.table.wrap' })}
              help={intl.formatMessage({ id: 'attribute.table.wrap.description' })}
              checked={layout.wrap}
              onCheckedChange={(wrap) => {
                onChange({ ...layout, wrap })
              }}
            />
          </div>
        </Section>
      </div>
    </Sheet>
  )
}
