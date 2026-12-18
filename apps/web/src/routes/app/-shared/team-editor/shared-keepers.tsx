import { displayName, maxSharedKeepers, type PlayerId } from '@repo/domain'
import { type ReactElement } from 'react'
import { useIntl } from 'react-intl'
import { ComboboxMenu } from '@/components/ui/combobox'
import { PlayerAvatar } from '../player-avatar'
import { type Squad } from '../use-squad'

/**
 * Who may be added, goalkeepers first: they are who this is for, though anyone
 * may keep goal. The squad's pool already leaves the listed ones out.
 */
function candidatesOf(squad: Squad, keepers: readonly PlayerId[]) {
  const listed = new Set(keepers)
  return squad.pool
    .filter((person) => !listed.has(person.id))
    .sort(
      (a, b) =>
        Number(b.position === 'goalkeeper') - Number(a.position === 'goalkeeper') ||
        a.name.localeCompare(b.name),
    )
}

/** "Adicionar goleiro", with whoever may be one. Nothing when the list is full or no one is left. */
export function KeeperAdd({
  keepers,
  squad,
  onAdd,
  trigger,
}: {
  keepers: readonly PlayerId[]
  squad: Squad
  onAdd: (playerId: PlayerId) => void
  trigger: ReactElement<Record<string, unknown>>
}) {
  const intl = useIntl()
  const candidates = candidatesOf(squad, keepers)
  if (keepers.length >= maxSharedKeepers || candidates.length === 0) return null
  return (
    <ComboboxMenu
      label={intl.formatMessage({ id: 'keepers.add' })}
      testId="shared-keepers-add"
      value={undefined}
      options={candidates.map((person) => ({
        value: person.id,
        label: displayName(person.player),
        media: <PlayerAvatar player={person.player} size="sm" zoomable={false} />,
        detail: intl.formatMessage({ id: `position.short.${person.position ?? 'none'}` }),
      }))}
      onValueChange={(id) => {
        onAdd(id)
      }}
      trigger={trigger}
    />
  )
}
