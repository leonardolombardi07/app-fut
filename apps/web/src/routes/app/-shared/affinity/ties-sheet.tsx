import { displayName, type Bonds, type GroupId, type PlayerId } from '@repo/domain'
import { useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { useBonds, usePlayers, type GroupInsights } from '@/lib/data'
import { TieEditor } from './tie-editor'

/** `insights` are read into ties only while the sheet is open. */
export type TiesSource =
  { kind: 'bonds'; bonds: Bonds } | { kind: 'insights'; insights: GroupInsights }

export function TiesSheet({
  groupId,
  playerId,
  source,
  first,
  onClose,
}: {
  groupId: GroupId
  /** `undefined` closes it. */
  playerId: PlayerId | undefined
  source: TiesSource
  first?: readonly PlayerId[] | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const players = usePlayers()
  const player = playerId === undefined ? undefined : players.get(playerId)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={playerId !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={player ? intl.formatMessage({ id: 'ties.title' }, { name: displayName(player) }) : ''}
      description={intl.formatMessage({ id: 'ties.description' })}
      testId="ties-sheet"
    >
      {playerId === undefined ? null : source.kind === 'bonds' ? (
        /* Keyed by the person: the order is fixed while their sheet is open. */
        <div className="pb-4">
          <TieEditor
            key={playerId}
            groupId={groupId}
            playerId={playerId}
            bonds={source.bonds}
            editable
            first={first}
            autoFocus
          />
        </div>
      ) : (
        <FromInsights
          key={playerId}
          groupId={groupId}
          playerId={playerId}
          insights={source.insights}
          first={first}
        />
      )}
    </Sheet>
  )
}

function FromInsights({
  groupId,
  playerId,
  insights,
  first,
}: {
  groupId: GroupId
  playerId: PlayerId
  insights: GroupInsights
  first: readonly PlayerId[] | undefined
}) {
  const bonds = useBonds(groupId, insights, true)
  return (
    <div className="pb-4">
      <TieEditor
        groupId={groupId}
        playerId={playerId}
        bonds={bonds}
        editable
        first={first}
        autoFocus
      />
    </div>
  )
}
