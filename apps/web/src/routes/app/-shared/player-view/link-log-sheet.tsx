import { PlayerId, displayName, type GroupId, type Player, type PlayerLink } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { coreSubject, usePlayerLinkLog, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'

/**
 * The group's log of who this Player is (owner's decision 8, 2026-12-12):
 * who took it, who undid it and when, and the records joined into it. For
 * the organizers; the person reads the lines naming them in their own Voce.
 */
export function LinkLogSheet({
  groupId,
  player,
  open,
  onOpenChange,
}: {
  groupId: GroupId
  player: Player
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'link.log.title' }, { name: displayName(player) })}
      description={intl.formatMessage({ id: 'link.log.description' })}
      testId="link-log"
    >
      <WhileOpen open={open}>
        <Lines groupId={groupId} player={player} />
      </WhileOpen>
    </Sheet>
  )
}

function Lines({ groupId, player }: { groupId: GroupId; player: Player }) {
  const intl = useIntl()
  const format = useFormat()
  const lines = usePlayerLinkLog(groupId, player.id)
  const players = usePlayers([coreSubject(groupId)])
  /* A person outside the group is no longer theirs to name: the log says someone. */
  function nameOf(id: string | undefined): string {
    const found = id === undefined ? undefined : players.get(PlayerId.parse(id))
    return found === undefined ? intl.formatMessage({ id: 'link.log.someone' }) : displayName(found)
  }
  function textOf(line: PlayerLink) {
    if (line.kind === 'linked') {
      return (
        <FormattedMessage
          id={line.via === 'claim' ? 'link.log.linked.claim' : 'link.log.linked.invitation'}
          values={{ person: nameOf(line.personId) }}
        />
      )
    }
    if (line.kind === 'unlinked') {
      /* Never who: the account is gone, and the group keeps only its own record (C27.14). */
      if (line.erased === true) return <FormattedMessage id="link.log.unlinked.erased" />
      return line.by === undefined ? (
        <FormattedMessage id="link.log.unlinked.self" values={{ person: nameOf(line.personId) }} />
      ) : (
        <FormattedMessage
          id="link.log.unlinked.by"
          values={{ by: nameOf(line.by), person: nameOf(line.personId) }}
        />
      )
    }
    if (line.merged === player.id) {
      return <FormattedMessage id="link.log.joined.into" values={{ kept: nameOf(line.playerId) }} />
    }
    return line.by === undefined ? (
      <FormattedMessage
        id="link.log.joined.person"
        values={{ person: nameOf(line.personId), merged: line.mergedName }}
      />
    ) : (
      <FormattedMessage
        id="link.log.joined.by"
        values={{ by: nameOf(line.by), merged: line.mergedName }}
      />
    )
  }
  if (lines.length === 0) {
    return (
      <p className="text-sm text-text-muted" data-testid="link-log-empty">
        <FormattedMessage id="link.log.empty" />
      </p>
    )
  }
  return (
    <ol className="flex flex-col divide-y divide-border" data-testid="link-log-lines">
      {lines.map((line) => (
        <li key={line.id} className="flex flex-col gap-0.5 py-3">
          <span>{textOf(line)}</span>
          <time dateTime={line.at} className="text-sm text-text-muted">
            {format.date(line.at)}
          </time>
        </li>
      ))}
    </ol>
  )
}
