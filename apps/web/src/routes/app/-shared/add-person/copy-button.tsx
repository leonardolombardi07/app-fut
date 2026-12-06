import { displayName, playingProfileOf } from '@repo/domain'
import { Copy } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { PlayerAvatar } from '../player-avatar'
import { type Source } from './start-from'

/** The parts of a new player that can be copied from someone else, one at a time. */
export type CopySection = 'position' | 'details' | 'playstyles' | 'attributes'

/** Whether someone has anything to copy in a section. */
export function hasSection(section: CopySection, member: Source): boolean {
  switch (section) {
    case 'position':
      return member.player.position !== undefined
    case 'details':
      return Object.keys(playingProfileOf(member.player)).some((key) => key !== 'position')
    case 'playstyles':
      return (member.membership.playstyles ?? []).length > 0
    case 'attributes':
      return Object.keys(member.membership.attributes).length > 0
  }
}

/**
 * Copy one section from the player the form starts from. Its words name the
 * section, so several of them on one form are told apart by ear too.
 */
export function CopyButton({
  section,
  name,
  variant = 'secondary',
  testId,
  onCopy,
}: {
  section: CopySection
  /** Who it copies from, as shown. */
  name: string
  variant?: 'primary' | 'secondary'
  testId?: string
  onCopy: () => void
}) {
  return (
    <Button
      size="sm"
      variant={variant}
      /* A finger needs 44px; a mouse is fine with the smaller one. */
      className="max-md:min-h-11"
      data-testid={testId ?? `person-copy-${section}`}
      onClick={onCopy}
    >
      <Copy aria-hidden="true" className="size-4" />
      <FormattedMessage id={`create.player.copy.${section}`} values={{ name }} />
    </Button>
  )
}

/**
 * Copy one section where it is: from the player the form starts from when
 * they have it, else from anyone in the group who has, picked right here so
 * nobody scrolls back to the top. Nothing when nobody has it.
 */
export function CopyFrom({
  section,
  source,
  members,
  onCopy,
}: {
  section: CopySection
  /** The player the form starts from, if one was picked. */
  source: Source | undefined
  members: readonly Source[]
  /** Copies the section from them; picked here, they become the form's starting player too. */
  onCopy: (from: Source) => void
}) {
  const intl = useIntl()
  if (source !== undefined && hasSection(section, source)) {
    return (
      <span className="self-start">
        <CopyButton
          section={section}
          name={displayName(source.player)}
          onCopy={() => {
            onCopy(source)
          }}
        />
      </span>
    )
  }
  const having = members.filter((member) => hasSection(section, member))
  if (having.length === 0) return null
  const label = intl.formatMessage({ id: `create.player.copyFrom.${section}` })
  return (
    <span className="self-start">
      <ComboboxMenu
        label={label}
        value={undefined}
        testId={`person-copy-from-${section}`}
        options={having.map((member) => ({
          value: member.membership.id,
          label: displayName(member.player),
          media: <PlayerAvatar player={member.player} size="sm" zoomable={false} />,
          detail: intl.formatMessage({
            id: `position.short.${member.player.position ?? 'none'}`,
          }),
        }))}
        onValueChange={(id) => {
          const picked = having.find((member) => member.membership.id === id)
          if (picked) onCopy(picked)
        }}
        trigger={
          <Button
            size="sm"
            variant="secondary"
            className="max-md:min-h-11"
            data-testid={`person-copy-${section}`}
          >
            <Copy aria-hidden="true" className="size-4" />
            {label}
          </Button>
        }
      />
    </span>
  )
}
