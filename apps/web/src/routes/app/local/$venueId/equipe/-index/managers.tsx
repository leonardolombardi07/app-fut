import {
  displayName,
  membershipOfPlayer,
  type Club,
  PlayerId,
  type Venue,
  PersonId,
} from '@repo/domain'
import { UserMinus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import {
  useOwnSubjects,
  addClubManager,
  removeClubManager,
  useMembershipsOf,
  useKnownPlayers,
  useViewer,
} from '@/lib/data'
import { space } from '@/lib/punctuation'
import { bookingsShown } from '@/lib/unfinished'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { Section } from '../../../../-shared/screen'

/** The last manager stays. Confirmed first: who runs a place is a statement others act on. */
export function Managers({
  venue,
  club,
  manages,
}: {
  venue: Venue
  club: Club | undefined
  manages: boolean
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const players = useKnownPlayers()
  const [sending, setSending] = useState(false)
  /*
   * Only people from the viewer's own groups are offered: the lists may hold
   * others for a moment (a public championship's players, in their visitor
   * version), and who runs a place is not picked from strangers.
   */
  const mine = useMembershipsOf(viewer.playerId, useOwnSubjects())
  const known = useMemo(() => {
    const groups = new Set<string>(mine.map((row) => row.groupId))
    return new Set<PlayerId>(
      [...players.values()].flatMap((player) => {
        const membership = membershipOfPlayer(player)
        return membership !== undefined && groups.has(membership.groupId) ? [player.id] : []
      }),
    )
  }, [mine, players])

  if (venue.claim.kind === 'unclaimed' || club === undefined) {
    return (
      <Section title={intl.formatMessage({ id: 'venue.managers' })}>
        <Card className="flex flex-col gap-1">
          <p className="font-semibold">
            <FormattedMessage id="venue.claim.community" />
          </p>
          <p className="text-sm text-text-muted">
            <FormattedMessage id="venue.managers.unclaimed" />
          </p>
        </Card>
      </Section>
    )
  }

  function run(command: Promise<boolean>): void {
    setSending(true)
    void command.then(() => {
      setSending(false)
    })
  }
  const candidates = [...players.values()]
    .filter((player) => known.has(player.id) && !club.managers.includes(PersonId.parse(player.id)))
    .sort((a, b) => displayName(a).localeCompare(displayName(b)))

  return (
    <Section
      title={intl.formatMessage({ id: 'venue.managers' })}
      help={intl.formatMessage(
        { id: 'venue.managers.hint' },
        { club: club.name, bookings: String(bookingsShown) },
      )}
    >
      <Card className="py-1">
        <ul className="divide-y divide-border" data-testid="venue-managers">
          {club.managers.map((id) => {
            /* A manager is a Person, listed as the Player of today's shape that shares their id. */
            const player = players.get(PlayerId.parse(id))
            if (!player) return null
            const name = displayName(player)
            return (
              <li key={id} className="flex min-h-14 items-center gap-3 py-2">
                <PlayerAvatar player={player} size="sm" />
                <p className="min-w-0 flex-1 truncate font-semibold">
                  {name}
                  {id === PersonId.parse(viewer.playerId) ? (
                    <span className="font-normal text-text-muted">
                      {space}
                      <FormattedMessage id="venue.managers.you" />
                    </span>
                  ) : null}
                </p>
                {manages && club.managers.length > 1 ? (
                  <IconButton
                    label={intl.formatMessage({ id: 'venue.managers.remove' }, { name })}
                    disabled={sending}
                    data-testid="manager-remove"
                    onClick={() => {
                      run(removeClubManager({ clubId: club.id, personId: id }))
                    }}
                  >
                    <UserMinus aria-hidden="true" className="size-5" />
                  </IconButton>
                ) : null}
              </li>
            )
          })}
        </ul>
      </Card>
      {manages ? (
        <Combobox<PlayerId>
          label={intl.formatMessage({ id: 'venue.managers.add' })}
          placeholder={intl.formatMessage({ id: 'venue.managers.add.placeholder' })}
          value={undefined}
          disabled={sending}
          data-testid="manager-add"
          options={candidates.map((player) => ({ value: player.id, label: displayName(player) }))}
          onValueChange={(playerId) => {
            run(addClubManager({ clubId: club.id, personId: PersonId.parse(playerId) }))
          }}
        />
      ) : null}
    </Section>
  )
}
