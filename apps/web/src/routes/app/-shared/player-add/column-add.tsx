import { type PlayerId } from '@repo/domain'
import { Plus, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { PlayerSearch, type CandidateGroup } from './player-search'

/**
 * "Adicionar jogador" at the foot of a list, as Trello adds a card: the button
 * turns into a search box, with "Novo jogador" for someone the group does not
 * have yet. It stays open after each pick, for the next one, until closed by
 * its X or Escape.
 */
export function ColumnAdd({
  groups,
  onPick,
  onCreate,
  buttonClass,
  testId,
}: {
  /** Asked only once the box is open, so a closed one costs nothing. */
  groups: () => readonly CandidateGroup[]
  onPick: (playerId: PlayerId) => void
  /** Someone new, named as typed. Resolves once they are in, or `false`. Absent: nobody new here. */
  onCreate?: ((name: string) => Promise<boolean>) | undefined
  /** The closed button's look, the column's footer style. */
  buttonClass: string
  testId: string
}) {
  const intl = useIntl()
  const [composing, setComposing] = useState(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)

  function close(): void {
    setComposing(false)
    setQuery('')
  }

  if (!composing) {
    return (
      <button
        type="button"
        data-testid={testId}
        className={buttonClass}
        onClick={() => {
          setComposing(true)
        }}
      >
        <Plus aria-hidden="true" className="size-4" />
        <FormattedMessage id="board.addPlayer" />
      </button>
    )
  }

  const name = query.trim()
  return (
    <div data-no-drag className="flex flex-col gap-2 p-1" data-testid={`${testId}-composer`}>
      <PlayerSearch
        label={intl.formatMessage({ id: 'playerAdd.search' })}
        placeholder={intl.formatMessage({ id: 'playerAdd.placeholder' })}
        emptyText={intl.formatMessage({
          id: onCreate === undefined ? 'playerAdd.empty' : 'playerAdd.empty.create',
        })}
        groups={groups()}
        query={query}
        onQueryChange={setQuery}
        onPick={onPick}
        onEscape={close}
        side="top"
        autoFocus
        testId={testId}
      />
      <div className="flex items-center gap-1">
        {onCreate === undefined ? null : (
          <Button
            size="sm"
            disabled={name === ''}
            pending={creating}
            data-testid={`${testId}-new`}
            onClick={() => {
              setCreating(true)
              void onCreate(name).then((added) => {
                setCreating(false)
                if (added) setQuery('')
              })
            }}
          >
            <UserPlus aria-hidden="true" className="size-4" />
            <FormattedMessage id="playerAdd.new" />
          </Button>
        )}
        <IconButton
          label={intl.formatMessage({ id: 'playerAdd.close' })}
          data-testid={`${testId}-close`}
          className="size-11 md:size-9"
          onClick={close}
        >
          <X aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
    </div>
  )
}
