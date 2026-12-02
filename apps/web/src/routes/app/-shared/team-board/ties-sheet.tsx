import {
  bondOf,
  closenessOf,
  type Bond,
  type Bonds,
  type GroupId,
  type PlayerId,
  type Tie,
} from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Combobox } from '@/components/ui/combobox'
import { Sheet } from '@/components/ui/sheet'
import { setTie, useMemberships } from '@/lib/data'
import { nameOf, type Squad } from '../use-squad'

const choices = ['none', 'together', 'apart'] as const satisfies readonly (Tie['kind'] | 'none')[]

function Evidence({ bond }: { bond: Bond }) {
  const intl = useIntl()
  const facts = [
    ...(bond.invited ? [intl.formatMessage({ id: 'ties.evidence.invited' })] : []),
    ...(bond.vouched ? [intl.formatMessage({ id: 'ties.evidence.vouched' })] : []),
    ...(bond.teammateMatches > 0
      ? [intl.formatMessage({ id: 'ties.evidence.matches' }, { count: bond.teammateMatches })]
      : []),
    ...(bond.sessionsTogether > 0
      ? [intl.formatMessage({ id: 'ties.evidence.sessions' }, { count: bond.sessionsTogether })]
      : []),
  ]
  return (
    <p className="text-xs text-text-muted">
      {facts.length === 0 ? (
        <FormattedMessage id="ties.evidence.none" />
      ) : (
        intl.formatList(facts, { type: 'unit' })
      )}
    </p>
  )
}

/**
 * One player's ties. The history is shown next to each choice, because the
 * organizer decides: the app only supplies what it knows.
 */
export function TiesSheet({
  groupId,
  playerId,
  squad,
  bonds,
  onClose,
}: {
  groupId: GroupId
  playerId: PlayerId | undefined
  squad: Squad
  bonds: Bonds
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={playerId !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={
        playerId === undefined
          ? ''
          : intl.formatMessage({ id: 'ties.title' }, { name: nameOf(squad, playerId) })
      }
      description={intl.formatMessage({ id: 'ties.description' })}
    >
      {playerId === undefined ? null : (
        /* Keyed by the person: the order is fixed while their sheet is open. */
        <TieRows key={playerId} groupId={groupId} playerId={playerId} squad={squad} bonds={bonds} />
      )}
    </Sheet>
  )
}

function TieRows({
  groupId,
  playerId,
  squad,
  bonds,
}: {
  groupId: GroupId
  playerId: PlayerId
  squad: Squad
  bonds: Bonds
}) {
  const memberships = useMemberships(groupId)
  const intl = useIntl()
  /* Ordered once on open, closest first: a row must not jump away when it is changed. */
  const [others] = useState(() => {
    function strength(id: PlayerId): number {
      const bond = bondOf(bonds, playerId, id)
      return (bond.tie ? 100 : 0) + closenessOf(bond) * 20 + bond.teammateMatches / 100
    }
    return memberships
      .map((membership) => membership.playerId)
      .filter((id) => id !== playerId)
      .sort(
        (a, b) =>
          strength(b) - strength(a) || nameOf(squad, a).localeCompare(nameOf(squad, b), 'pt-BR'),
      )
  })

  return (
    <ul className="divide-y divide-border pb-2" data-testid="ties">
      {others.map((otherId) => {
        const bond = bondOf(bonds, playerId, otherId)
        return (
          <li key={otherId} className="py-2">
            <Combobox
              label={nameOf(squad, otherId)}
              value={bond.tie ?? 'none'}
              data-testid={`tie-${otherId}`}
              options={choices.map((choice) => ({
                value: choice,
                label: intl.formatMessage({ id: `ties.choice.${choice}` }),
              }))}
              onValueChange={(kind) => {
                void setTie({ groupId, a: playerId, b: otherId, kind })
              }}
            />
            <Evidence bond={bond} />
          </li>
        )
      })}
    </ul>
  )
}
