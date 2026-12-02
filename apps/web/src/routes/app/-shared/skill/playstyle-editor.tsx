import { playstyleKey, playstyleLimit, type AnyPlaystyle, type Position } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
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
  testId,
}: {
  position: Position
  value: readonly AnyPlaystyle[]
  onChange: (next: AnyPlaystyle[]) => void
  /** What to say while there is still room; once full, how to swap one. */
  hintId: Extract<MessageKey, 'playstyles.editHint' | 'create.player.playstyles.hint'>
  testId?: string
}) {
  const [creating, setCreating] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">
        <FormattedMessage
          id={value.length >= playstyleLimit ? 'playstyles.full' : hintId}
          values={{ limit: playstyleLimit }}
        />
      </p>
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
