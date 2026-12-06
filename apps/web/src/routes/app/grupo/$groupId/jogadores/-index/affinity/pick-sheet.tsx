import { displayName, type Bonds, type GroupId, type PlayerId } from '@repo/domain'
import { ArrowLeftRight } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Sheet } from '@/components/ui/sheet'
import { TieEditor } from '../../../../../-shared/affinity/tie-editor'
import { SearchBox } from '../../../../../-shared/data-table/search-box'
import { PlayerAvatar } from '../../../../../-shared/player-avatar'
import { useVirtualList } from '../../../../../-shared/virtual-list'
import { matches, type Person } from './people'

/** A row's height: an avatar and a name, a whole 56px target. */
const rowHeight = 56

/**
 * The fast way to one pair, made for phones: pick a player, then find the
 * other in their editor (the same one as everywhere, with its search and the
 * closest first) and set the level with one tap. A sheet from the bottom on a
 * phone, from the right from tablets up. Edits are live, so it has no footer.
 */
export function PickSheet({
  open,
  onOpenChange,
  groupId,
  people,
  bonds,
  editable,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: GroupId
  people: readonly Person[]
  bonds: Bonds
  editable: boolean
}) {
  const intl = useIntl()
  const [first, setFirst] = useState<PlayerId>()
  const chosen = people.find((person) => person.player.id === first)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={(next) => {
        if (!next) setFirst(undefined)
        onOpenChange(next)
      }}
      title={
        chosen === undefined
          ? intl.formatMessage({ id: 'affinity.pick.title' })
          : intl.formatMessage({ id: 'ties.title' }, { name: displayName(chosen.player) })
      }
      description={intl.formatMessage({
        id: chosen === undefined ? 'affinity.pick.description' : 'ties.description',
      })}
      testId="affinity-pick"
    >
      <div className="pb-4">
        {chosen === undefined ? (
          <Chooser people={people} onPick={setFirst} />
        ) : (
          <div className="flex flex-col gap-3">
            {/* Who was picked, and the way to pick someone else: in the body, so a phone's title keeps its width. */}
            <div className="flex items-center gap-3 border-b border-border pb-3">
              <PlayerAvatar player={chosen.player} size="sm" zoomable={false} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {displayName(chosen.player)}
              </span>
              <Button
                size="sm"
                variant="secondary"
                data-testid="affinity-pick-change"
                className="max-md:min-h-11"
                onClick={() => {
                  setFirst(undefined)
                }}
              >
                <ArrowLeftRight aria-hidden="true" className="size-4" />
                {intl.formatMessage({ id: 'affinity.pick.change' })}
              </Button>
            </div>
            {/* Keyed by the person: the order is fixed while they are picked. */}
            <TieEditor
              key={chosen.player.id}
              groupId={groupId}
              playerId={chosen.player.id}
              bonds={bonds}
              editable={editable}
              autoFocus
            />
          </div>
        )}
      </div>
    </Sheet>
  )
}

function Chooser({
  people,
  onPick,
}: {
  people: readonly Person[]
  onPick: (id: PlayerId) => void
}) {
  const intl = useIntl()
  const [query, setQuery] = useState('')
  const found = people.filter((person) => matches(query, person))
  const { ref, start, end } = useVirtualList({ count: found.length, estimate: rowHeight })
  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <SearchBox
          query={query}
          onQueryChange={setQuery}
          testId="affinity-pick-search"
          label={intl.formatMessage({ id: 'affinity.pick.first' })}
          placeholder={intl.formatMessage({ id: 'ties.search' })}
          inputRef={(input: HTMLInputElement | null) => {
            /* Phones would open the keyboard over the list they came to see. */
            if (input && window.matchMedia('(pointer: fine)').matches) input.focus()
          }}
        />
      </div>
      {found.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'ties.empty' })} />
      ) : (
        <ul ref={ref} aria-label={intl.formatMessage({ id: 'affinity.pick.first' })}>
          {found.slice(start, end).map(({ player }) => (
            <li key={player.id} className="border-b border-border">
              <button
                type="button"
                data-testid={`affinity-pick-${player.id}`}
                className="flex min-h-14 w-full min-w-0 items-center gap-3 py-1.5 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                onClick={() => {
                  onPick(player.id)
                }}
              >
                <PlayerAvatar player={player} size="sm" zoomable={false} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {displayName(player)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
