import {
  playstyleKey,
  playstyleLimit,
  playstylesFor,
  type AnyPlaystyle,
  type Position,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { CircleHelp } from 'lucide-react'
import { Popover } from '@/components/ui/popover'
import { lazySheet } from '@/components/ui/sheet'
import { PlaystylePicker, playstyleIcons } from './playstyle-picker'

/* Writing a playstyle of the group's own is rare: its sheet loads when opened. */
const playstyleSheet = lazySheet(() =>
  import('./playstyle-sheet').then((module) => module.PlaystyleSheet),
)

/**
 * Everything a player can be marked with: the catalog's chips, the position's
 * usual ones first, and a playstyle in the group's own words. Controlled, like
 * the picker: the caller decides whether a change is a live write or part of a
 * person not added yet.
 */
export function PlaystyleEditor({
  position,
  value,
  onChange,
  hintId,
  label,
  testId,
}: {
  position: Position | undefined
  value: readonly AnyPlaystyle[]
  onChange: (next: AnyPlaystyle[]) => void
  /** What to say while there is still room; once full, how to swap one. */
  hintId: Extract<MessageKey, 'playstyles.editHint' | 'create.player.playstyles.hint'>
  /**
   * A heading of its own, with the hint behind its "?". Left out, the hint
   * shows as a line: the caller has no heading to put a "?" on.
   */
  label?: string
  testId?: string
}) {
  const intl = useIntl()
  const [creating, setCreating] = useState(false)
  const full = value.length >= playstyleLimit
  return (
    <div className="flex flex-col gap-3">
      {label === undefined ? null : (
        <h3 className="flex items-center gap-1 font-semibold">
          {label}
          <PlaystylesHelp
            label={label}
            hint={intl.formatMessage({ id: hintId }, { limit: playstyleLimit })}
            position={position}
          />
        </h3>
      )}
      {/* Full is said aloud: it is why the chips stop answering. */}
      {full || label === undefined ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage
            id={full ? 'playstyles.full' : hintId}
            values={{ limit: playstyleLimit }}
          />
        </p>
      ) : null}
      <PlaystylePicker
        position={position}
        value={value}
        onChange={onChange}
        onCreate={() => {
          setCreating(true)
        }}
        {...(testId === undefined ? {} : { testId })}
      />
      <playstyleSheet.Sheet
        open={creating}
        onOpenChange={setCreating}
        current={undefined}
        onKeep={(playstyle) => {
          const key = playstyleKey(playstyle)
          if (!value.some((style) => playstyleKey(style) === key)) onChange([...value, playstyle])
          setCreating(false)
        }}
      />
    </div>
  )
}

/**
 * The heading's "?": the hint, then what each playstyle means, those usual
 * for the position first. A tap opens it too, so touch reads it as a mouse
 * does; the chips themselves toggle on a tap and cannot explain themselves.
 */
function PlaystylesHelp({
  label,
  hint,
  position,
}: {
  label: string
  hint: string
  position: Position | undefined
}) {
  const intl = useIntl()
  return (
    <Popover
      openOnHover
      align="start"
      title={label}
      className="max-h-96 w-80 overflow-y-auto text-sm leading-relaxed"
      trigger={
        <button
          type="button"
          data-testid="playstyles-help"
          className="-m-2 inline-flex size-8 items-center justify-center rounded-full text-text-muted hover:text-text focus-visible:text-text"
        >
          <CircleHelp aria-hidden="true" className="size-4" />
          <span className="sr-only">{intl.formatMessage({ id: 'field.help' }, { label })}</span>
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-text-muted">{hint}</p>
        <dl className="flex flex-col gap-2">
          {playstylesFor(position).map((playstyle) => {
            const Icon = playstyleIcons[playstyle]
            return (
              <div key={playstyle}>
                <dt className="flex items-center gap-1.5 font-semibold">
                  <Icon aria-hidden="true" className="size-4" />
                  {intl.formatMessage({ id: `playstyle.${playstyle}` })}
                </dt>
                <dd className="text-text-muted">
                  {intl.formatMessage({ id: `playstyle.${playstyle}.about` })}
                </dd>
              </div>
            )
          })}
        </dl>
      </div>
    </Popover>
  )
}
