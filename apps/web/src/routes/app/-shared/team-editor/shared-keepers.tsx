import { displayName, maxSharedKeepers, type PlayerId } from '@repo/domain'
import { Plus, X } from 'lucide-react'
import { type ReactElement } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { ComboboxMenu } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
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

/**
 * The goalkeepers of the whole day or championship, on no team
 * (architecture.md 18, "Shared goalkeepers"), above the pitches: the board
 * has them in a column of their own. A way to add one and to send one back
 * among the people waiting.
 */
export function SharedKeepers({
  of,
  keepers,
  squad,
  onAdd,
  onRemove,
}: {
  of: 'session' | 'competition'
  keepers: readonly PlayerId[]
  /** Everyone who could be one, keepers included, so their names are known. */
  squad: Squad
  /** Absent for who may only look. */
  onAdd: ((playerId: PlayerId) => void) | undefined
  onRemove: ((playerId: PlayerId) => void) | undefined
}) {
  const intl = useIntl()
  const title = intl.formatMessage({ id: `keepers.title.${of}` })
  return (
    <section
      aria-label={title}
      data-testid="shared-keepers"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border p-2"
    >
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: `keepers.help.${of}` })} />
      </div>
      {keepers.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="keepers.empty" />
        </p>
      ) : (
        <ul className="flex flex-wrap items-center gap-2">
          {keepers.map((id) => {
            const person = squad.byId.get(id)
            const name = person ? displayName(person.player) : id
            return (
              <li
                key={id}
                data-testid={`shared-keeper-${id}`}
                className="flex min-h-11 items-center gap-2 rounded-full bg-surface-muted py-1 ps-1 pe-1"
              >
                {person ? <PlayerAvatar player={person.player} size="sm" /> : null}
                <span className="max-w-40 truncate text-sm">{name}</span>
                {onRemove ? (
                  <IconButton
                    label={intl.formatMessage({ id: 'keepers.remove' }, { name })}
                    data-testid={`shared-keeper-remove-${id}`}
                    className="size-9"
                    onClick={() => {
                      onRemove(id)
                    }}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </IconButton>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
      {onAdd ? (
        <KeeperAdd
          keepers={keepers}
          squad={squad}
          onAdd={onAdd}
          trigger={
            <Button variant="ghost" size="sm" data-testid="shared-keepers-add-button">
              <Plus aria-hidden="true" />
              <FormattedMessage id="keepers.add" />
            </Button>
          }
        />
      ) : null}
    </section>
  )
}
