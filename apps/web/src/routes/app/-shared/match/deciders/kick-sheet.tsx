import { KickOutcome, type PlayerId } from '@repo/domain'
import { Trash2 } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { PlayerAvatar } from '../../player-avatar'
import { nameOf, type Squad } from '../../use-squad'
import { type BoardKick, type KickChange } from './use-shootout'

/** No one named: the value of the "nobody" option. */
const nobody = ''

/**
 * One kick, to put right: its outcome, who kicked and who was in goal, each
 * change applied at once, and taking it out in the footer. A bottom sheet on
 * a phone, a sidebar from a tablet up.
 */
export function KickSheet({
  kick,
  round,
  team,
  takers,
  keepers,
  squad,
  onChange,
  onRemove,
  onClose,
}: {
  kick: BoardKick | undefined
  /** Its round for its side, from 1. */
  round: number
  team: string
  /** Who may have kicked: the kicking side's people. */
  takers: readonly PlayerId[]
  /** Who may have been in goal: the other side's. */
  keepers: readonly PlayerId[]
  squad: Squad
  onChange: (change: KickChange) => void
  onRemove: () => void
  onClose: () => void
}) {
  const intl = useIntl()
  function options(
    ids: readonly PlayerId[],
    named: PlayerId | undefined,
  ): ComboboxOption<string>[] {
    const listed = named === undefined || ids.includes(named) ? ids : [...ids, named]
    return [
      { value: nobody, label: intl.formatMessage({ id: 'shootout.kick.nobody' }) },
      ...listed.map((id) => {
        const person = squad.byId.get(id)
        return {
          value: id,
          label: nameOf(squad, id),
          ...(person === undefined
            ? {}
            : { media: <PlayerAvatar player={person.player} size="sm" zoomable={false} /> }),
        }
      }),
    ]
  }
  function personOf(value: string, ids: readonly PlayerId[]): PlayerId | undefined {
    return ids.find((id) => id === value)
  }
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={kick !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={intl.formatMessage({ id: 'shootout.kick.title' }, { round, team })}
      testId="kick-sheet"
      footer={
        <Button
          variant="danger"
          fullWidth
          data-testid="kick-remove"
          onClick={() => {
            onRemove()
            onClose()
          }}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          <FormattedMessage id="shootout.kick.remove" />
        </Button>
      }
    >
      {kick ? (
        <div className="flex flex-col gap-4">
          <Segmented
            label={intl.formatMessage({ id: 'shootout.kick.outcome' })}
            value={kick.outcome}
            onValueChange={(outcome) => {
              onChange({ outcome, takerId: kick.takerId, keeperId: kick.keeperId })
            }}
            options={KickOutcome.options.map((outcome) => ({
              value: outcome,
              label: intl.formatMessage({ id: 'shootout.outcome' }, { outcome }),
            }))}
          />
          <Combobox
            label={intl.formatMessage({ id: 'shootout.taker' })}
            value={kick.takerId ?? nobody}
            data-testid="kick-taker"
            options={options(takers, kick.takerId)}
            onValueChange={(value) => {
              onChange({
                outcome: kick.outcome,
                takerId: personOf(value, [
                  ...takers,
                  ...(kick.takerId === undefined ? [] : [kick.takerId]),
                ]),
                keeperId: kick.keeperId,
              })
            }}
          />
          <Combobox
            label={intl.formatMessage({ id: 'shootout.keeper.pick' })}
            value={kick.keeperId ?? nobody}
            data-testid="kick-keeper"
            options={options(keepers, kick.keeperId)}
            onValueChange={(value) => {
              onChange({
                outcome: kick.outcome,
                takerId: kick.takerId,
                keeperId: personOf(value, [
                  ...keepers,
                  ...(kick.keeperId === undefined ? [] : [kick.keeperId]),
                ]),
              })
            }}
          />
        </div>
      ) : null}
    </Sheet>
  )
}
