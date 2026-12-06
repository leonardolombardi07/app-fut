import { type BoardTeam, type TeamId } from '@repo/domain'
import { Plus, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip } from '@/components/ui/chip'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { useTeamName } from '@/lib/team-label'
import { ColumnAdd } from '../player-add/column-add'
import { addingOffers, newPlayerIn, type BoardAdding } from '../team-board/adding'

/* The search box's own look in the sheet, should it be shut and opened again. */
const addClass =
  'flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold text-text-muted hover:bg-surface-muted hover:text-text'

/**
 * A phone's actions button over the Campo (C12.36): small, in the corner over
 * the bottom navigation, for what is otherwise under each pitch or up in the
 * people waiting: add a player to a team or to who waits, and the list of who
 * plays. Nothing it does is only here. From tablet width up those controls
 * are in sight, so there is no button.
 */
export function PitchActions({
  teams,
  adding,
  onParticipants,
}: {
  teams: readonly BoardTeam[]
  /** Who can be added, and where. Absent: only the list. */
  adding: BoardAdding | undefined
  onParticipants: () => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [open, setOpen] = useState(false)
  /* Where the next person goes: a team, or `null` for the people waiting. */
  const [column, setColumn] = useState<TeamId | null>(null)
  const into = column !== null && teams.some((team) => team.id === column) ? column : null

  return (
    <>
      <Menu
        trigger={
          /* No tooltip: it shows on phones only, where nothing hovers. Its name is in it. */
          <button
            type="button"
            data-testid="pitch-actions"
            className="flex size-11 items-center justify-center rounded-full bg-action text-on-action shadow-lg transition-transform active:scale-90 md:hidden"
          >
            <Plus aria-hidden="true" className="size-5" />
            <span className="sr-only">
              <FormattedMessage id="board.actions" />
            </span>
          </button>
        }
      >
        {adding === undefined ? null : (
          <MenuItem
            icon={<UserPlus />}
            testId="pitch-actions-add"
            onSelect={() => {
              setOpen(true)
            }}
          >
            <FormattedMessage id="board.addPlayer" />
          </MenuItem>
        )}
        <MenuItem icon={<Users />} testId="pitch-actions-participants" onSelect={onParticipants}>
          <FormattedMessage id="board.participants" />
        </MenuItem>
      </Menu>

      {adding === undefined ? null : (
        <Sheet
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          open={open}
          onOpenChange={setOpen}
          title={intl.formatMessage({ id: 'board.addPlayer' })}
          testId="pitch-actions-sheet"
        >
          <div className="flex flex-col gap-4">
            {/* The box first: its list opens over what is above it, never over where they go. */}
            {addingOffers(adding, into) ? (
              <ColumnAdd
                key={into ?? 'waiting'}
                groups={() => adding.groups(into)}
                onPick={(playerId) => {
                  adding.pick(playerId, into)
                }}
                onCreate={newPlayerIn(adding, into)}
                buttonClass={addClass}
                testId="pitch-actions-search"
                defaultOpen
              />
            ) : null}
            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">
                <FormattedMessage id="board.addPlayer.to" />
              </legend>
              <div className="flex flex-wrap gap-2">
                <Chip
                  active={into === null}
                  onClick={() => {
                    setColumn(null)
                  }}
                >
                  <FormattedMessage id="board.add.waiting" />
                </Chip>
                {teams.map((team) => (
                  <Chip
                    key={team.id}
                    active={into === team.id}
                    onClick={() => {
                      setColumn(team.id)
                    }}
                  >
                    <TeamBadge
                      colours={team.colours}
                      picture={teamPicture(team)}
                      name={teamName(team)}
                      size="sm"
                      className="-ml-1"
                    />
                    {teamName(team)}
                  </Chip>
                ))}
              </div>
            </fieldset>
          </div>
        </Sheet>
      )}
    </>
  )
}
