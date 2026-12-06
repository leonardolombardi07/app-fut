import { playstyleKey, playstyleLimit, type AnyPlaystyle, type Position } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { PlaystylePicker } from './playstyle-picker'
import { PlaystyleSheet } from './playstyle-sheet'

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
          <FieldHelp
            label={label}
            help={intl.formatMessage({ id: hintId }, { limit: playstyleLimit })}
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
      <PlaystyleSheet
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
