import { competitionPlayers, teamRoster, type Competition, type GroupId } from '@repo/domain'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/ui/drawer'
import { WhileOpen } from '@/components/ui/sheet'
import { changeCompetitionPlayers, usePlayers } from '@/lib/data'
import { displayName } from '@repo/domain'
import { PlayersField } from '../../../-shared/entrants'

/**
 * Who is signed up and waiting for a team, picked one by one from the group
 * and taken off the same way. Each pick is saved at once, as every edit of
 * the teams is; someone on a team leaves it on the board first.
 */
export function SignUp({ competition, groupId }: { competition: Competition; groupId: GroupId }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        data-testid="championship-sign-up"
        onClick={() => {
          setOpen(true)
        }}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        <FormattedMessage id="championship.signUp.open" />
      </Button>
      <WhileOpen open={open}>
        <SignUpDrawer
          competition={competition}
          groupId={groupId}
          open={open}
          onOpenChange={setOpen}
        />
      </WhileOpen>
    </>
  )
}

function SignUpDrawer({
  competition,
  groupId,
  open,
  onOpenChange,
}: {
  competition: Competition
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const players = usePlayers()
  const rostered = new Set(competition.teams.flatMap(teamRoster))
  const waiting = competitionPlayers(competition).filter((id) => !rostered.has(id))
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'championship.signUp.title' })}
      description={intl.formatMessage(
        { id: 'championship.signUp.description' },
        { count: rostered.size },
      )}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="championship-sign-up-sheet"
    >
      <PlayersField
        groupId={groupId}
        players={waiting}
        taken={rostered}
        hintId="championship.signUp.hint"
        onChange={(next) => {
          const now = new Set(next)
          const before = new Set(waiting)
          const add = next.filter((id) => !before.has(id))
          const remove = waiting.filter((id) => !now.has(id))
          const one = add[0] ?? remove[0]
          const player = one === undefined ? undefined : players.get(one)
          void changeCompetitionPlayers({
            competitionId: competition.id,
            add,
            remove,
            label:
              remove.length > 0
                ? {
                    id: 'change.competition.players.remove',
                    values: { name: player ? displayName(player) : '' },
                  }
                : { id: 'change.competition.players.add', values: { count: add.length } },
          })
        }}
      />
    </Drawer>
  )
}
