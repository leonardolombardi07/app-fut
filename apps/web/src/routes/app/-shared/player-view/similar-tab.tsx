import {
  fullName,
  displayName,
  groupsFor,
  initials,
  mostSimilar,
  type GroupId,
  type Membership,
  type Player,
  type PlayerId,
  type Similar,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useMemberships, usePlayers, type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { Section } from '../screen'
import { ScoreChip, shownScore } from '../skill/score-chip'

/** How many to list per kind of member: enough to browse, few enough to mean something. */
const shown = 5

function SimilarList({
  title,
  entries,
  players,
  insights,
  testId,
}: {
  title: string
  entries: readonly Similar[]
  players: ReadonlyMap<PlayerId, Player>
  insights: GroupInsights
  testId: string
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <Section title={title}>
      <Card className="p-0" data-testid={testId}>
        {entries.length === 0 ? (
          <p className="p-4 text-sm text-text-muted">
            <FormattedMessage id="profile.similar.none" />
          </p>
        ) : (
          <ol className="divide-y divide-border">
            {entries.map((entry, index) => {
              const player = players.get(entry.playerId)
              if (!player) return null
              return (
                <li key={entry.playerId}>
                  <Link
                    to="/app/jogador/$playerId"
                    params={{ playerId: entry.playerId }}
                    data-testid={`similar-${entry.playerId}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action"
                  >
                    <span className="w-5 text-center font-semibold text-text-muted tabular-nums">
                      {intl.formatNumber(index + 1)}
                    </span>
                    <Avatar initials={initials(fullName(player))} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-semibold">{displayName(player)}</span>
                      <span className="flex items-center gap-1.5">
                        <ScoreChip size="sm" value={shownScore(insights.ratings.get(player.id))} />
                        <span className="rounded-full bg-position px-2 text-xs leading-5 font-bold text-on-position">
                          <FormattedMessage id={`position.short.${player.position}`} />
                        </span>
                      </span>
                    </span>
                    <span className="font-display text-2xl">
                      <span className="sr-only">
                        <FormattedMessage
                          id="profile.similar.percent"
                          values={{ percent: format.percent(entry.percent) }}
                        />
                      </span>
                      <span aria-hidden="true">{format.percent(entry.percent)}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </Card>
    </Section>
  )
}

/**
 * Who plays most like this player, by the organizers' attributes, among the
 * group's members and among its guests. Only the group's own people: the
 * product shows no professionals.
 */
export function SimilarTab({
  player,
  membership,
  groupId,
  insights,
}: {
  player: Player
  membership: Membership | undefined
  groupId: GroupId
  insights: GroupInsights
}) {
  const intl = useIntl()
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const lists = useMemo(() => {
    if (!membership) return null
    const candidates = memberships.map((row) => ({
      playerId: row.playerId,
      attributes: row.attributes,
    }))
    const found = mostSimilar(
      { playerId: player.id, attributes: membership.attributes },
      player.position,
      candidates,
    )
    const guests = new Set(
      memberships.filter((row) => row.role === 'guest').map((row) => row.playerId),
    )
    return {
      members: found.filter((entry) => !guests.has(entry.playerId)).slice(0, shown),
      guests: found.filter((entry) => guests.has(entry.playerId)).slice(0, shown),
    }
  }, [membership, memberships, player.id, player.position])

  const rated =
    membership !== undefined &&
    groupsFor(player.position).some((group) => membership.attributes[group] !== undefined)
  if (!lists || !rated) {
    return <EmptyState title={intl.formatMessage({ id: 'profile.similar.unrated' })} />
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-text-muted">
        <FormattedMessage id="profile.similar.hint" />
      </p>
      <div className="grid grid-cols-1 items-start gap-4 @4xl:grid-cols-2">
        <SimilarList
          title={intl.formatMessage({ id: 'profile.similar.members' })}
          entries={lists.members}
          players={players}
          insights={insights}
          testId="similar-members"
        />
        <SimilarList
          title={intl.formatMessage({ id: 'profile.similar.guests' })}
          entries={lists.guests}
          players={players}
          insights={insights}
          testId="similar-guests"
        />
      </div>
    </div>
  )
}
