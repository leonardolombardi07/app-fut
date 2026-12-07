import { type GroupId, type PlayerId } from '@repo/domain'
import { Plus, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import { PlayerSearch, type CandidateGroup } from './player-search'

const addPerson = lazySheet(() =>
  import('../add-person-sheet').then((module) => module.AddPersonSheet),
)

export type NewPlayer = {
  groupId: GroupId
  /** Each person the sheet added, "add and continue" too. */
  onAdded: (playerId: PlayerId) => void
}

/**
 * The button turns into a search box that stays open after each pick, until
 * closed by its X or Escape. "Novo jogador" opens the same sheet as the
 * group's Jogadores, with the name typed so far already in, so there is one
 * way to add a person.
 */
export function ColumnAdd({
  groups,
  onPick,
  onCreate,
  buttonClass,
  testId,
  defaultOpen = false,
}: {
  /** Asked only once the box is open, so a closed one costs nothing. */
  groups: () => readonly CandidateGroup[]
  onPick: (playerId: PlayerId) => void
  /** Absent: nobody new here. */
  onCreate?: NewPlayer | undefined
  buttonClass: string
  testId: string
  /** The search box from the start, where the button that opens it was already pressed. */
  defaultOpen?: boolean
}) {
  const intl = useIntl()
  const [composing, setComposing] = useState(defaultOpen)
  const [query, setQuery] = useState('')
  /* Kept while open or closing, so a day that fills meanwhile does not take it away. */
  const [creating, setCreating] = useState<{ name: string; to: NewPlayer; open: boolean }>()

  function close(): void {
    setComposing(false)
    setQuery('')
  }

  const name = query.trim()
  return (
    <>
      {composing ? (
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
                variant="secondary"
                data-testid={`${testId}-new`}
                {...addPerson.intent}
                onClick={() => {
                  setCreating({ name, to: onCreate, open: true })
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
      ) : (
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
      )}
      {/* In one place whichever way the foot is drawn, so it never remounts while open. */}
      {creating === undefined ? null : (
        <addPerson.Sheet
          groupId={creating.to.groupId}
          open={creating.open}
          onOpenChange={(open) => {
            setCreating({ ...creating, open })
          }}
          initialName={creating.name}
          onEach={(playerId) => {
            creating.to.onAdded(playerId)
            setQuery('')
          }}
        />
      )}
    </>
  )
}
