import { displayName, type Membership, type Player } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { useViewer } from '@/lib/data'
import { DetailsEditor } from '../../details-editor'
import { MemberEditor } from '../../player-view/member-editor'

/** Everything saves as it is used; giving up one's own organizer role asks first. */
export function PlayerSheet({
  open,
  onOpenChange,
  player,
  membership,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  player: Player | undefined
  membership: Membership | undefined
}) {
  const intl = useIntl()
  const viewer = useViewer()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={player ? displayName(player) : ''}
      description={intl.formatMessage({ id: 'attribute.table.editPlayer.description' })}
      size="wide"
    >
      {player && membership ? (
        <div className="flex flex-col gap-4" data-testid="player-sheet">
          <MemberEditor
            key={membership.id}
            membership={membership}
            player={player}
            self={viewer.playerId === player.id}
          />
          <DetailsEditor key={player.id} player={player} />
        </div>
      ) : null}
    </Sheet>
  )
}
