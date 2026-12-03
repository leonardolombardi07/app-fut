import {
  CustomPlaystyle,
  PlaystyleIcon,
  playstyleAboutLength,
  playstyleLabelLength,
} from '@repo/domain'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextArea, TextField } from '@/components/ui/field'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { newId } from '@/lib/data'
import { customPlaystyleIcons } from './playstyle-picker'

/**
 * A playstyle in the group's own words: a name, a line about it and an icon.
 * Kept with a button, unlike the catalog's chips: a half-typed name is not a
 * playstyle yet. `current` edits one that exists; without it a new one is made.
 */
export function PlaystyleSheet({
  open,
  onOpenChange,
  current,
  onKeep,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  current: CustomPlaystyle | undefined
  onKeep: (playstyle: CustomPlaystyle) => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({
        id: current === undefined ? 'playstyles.create.title' : 'playstyles.custom.editTitle',
      })}
      description={intl.formatMessage({ id: 'playstyles.custom.hint' })}
      testId="playstyle-sheet"
    >
      {/* Mounted when opened, so it starts from the playstyle on screen. */}
      {open ? (
        <Form
          current={current}
          onKeep={onKeep}
          onCancel={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </Sheet>
  )
}

function Form({
  current,
  onKeep,
  onCancel,
}: {
  current: CustomPlaystyle | undefined
  onKeep: (playstyle: CustomPlaystyle) => void
  onCancel: () => void
}) {
  const intl = useIntl()
  const formId = useId()
  const iconsId = useId()
  const [label, setLabel] = useState(current?.label ?? '')
  const [about, setAbout] = useState(current?.about ?? '')
  const [icon, setIcon] = useState<PlaystyleIcon>(current?.icon ?? 'star')
  const [showError, setShowError] = useState(false)

  const typedAbout = about.trim()
  const parsed = CustomPlaystyle.safeParse({
    id: current?.id ?? newId(),
    label,
    ...(typedAbout === '' ? {} : { about: typedAbout }),
    icon,
  })

  return (
    <form
      noValidate
      id={formId}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!parsed.success) {
          setShowError(true)
          return
        }
        onKeep(parsed.data)
      }}
    >
      <TextField
        label={intl.formatMessage({ id: 'playstyles.custom.label' })}
        required
        value={label}
        maxLength={playstyleLabelLength}
        data-testid="playstyle-label"
        {...(showError && label.trim() === ''
          ? { error: intl.formatMessage({ id: 'playstyles.custom.label.error' }) }
          : {})}
        onChange={(event) => {
          setLabel(event.target.value)
        }}
      />
      <TextArea
        label={intl.formatMessage({ id: 'playstyles.custom.about' })}
        value={about}
        maxLength={playstyleAboutLength}
        data-testid="playstyle-about"
        onChange={(event) => {
          setAbout(event.target.value)
        }}
      />
      <div className="flex flex-col gap-1.5">
        <span id={iconsId} className="text-sm font-semibold">
          <FormattedMessage id="playstyles.custom.icon" />
        </span>
        <div
          role="radiogroup"
          aria-labelledby={iconsId}
          className="grid grid-cols-6 gap-1 sm:grid-cols-8"
          data-testid="playstyle-icons"
        >
          {PlaystyleIcon.options.map((option) => {
            const Icon = customPlaystyleIcons[option]
            const chosen = option === icon
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={chosen}
                aria-label={intl.formatMessage({ id: 'playstyle.icon' }, { icon: option })}
                data-testid={`playstyle-icon-${option}`}
                className={cn(
                  'flex aspect-square min-h-11 items-center justify-center rounded-xl border',
                  chosen
                    ? 'border-action bg-action text-on-action'
                    : 'border-transparent text-text hover:bg-surface-muted',
                )}
                onClick={() => {
                  setIcon(option)
                }}
              >
                <Icon aria-hidden="true" className="size-5" />
              </button>
            )
          })}
        </div>
      </div>
      <SheetFooter>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onCancel}>
            <FormattedMessage id="common.cancel" />
          </Button>
          <Button type="submit" form={formId} data-testid="playstyle-keep">
            <FormattedMessage
              id={current === undefined ? 'playstyles.custom.add' : 'playstyles.custom.save'}
            />
          </Button>
        </div>
      </SheetFooter>
    </form>
  )
}
