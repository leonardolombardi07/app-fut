import {
  balanceTeams,
  displayName,
  type BalancerPlayer,
  type GroupId,
  type Kit,
  type Pair,
  type Player,
  type PlayerId,
  type Roster,
  type SessionId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { KitBadge } from '@/components/ui/kit-badge'
import { Segmented } from '@/components/ui/segmented'
import { saveTeams, useGroupInsights, useMemberships } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { buzz } from './buzz'
import { dot } from '@/lib/punctuation'

const kits: readonly Kit[] = ['blue', 'orange', 'green', 'yellow']
const counts = ['2', '3', '4'] as const
type Count = (typeof counts)[number]

function qualityOf(spread: number): { tone: 'positive' | 'warning' | 'danger'; label: MessageKey } {
  if (spread <= 1) return { tone: 'positive', label: 'teams.balance.good' }
  if (spread <= 2.5) return { tone: 'warning', label: 'teams.balance.fair' }
  return { tone: 'danger', label: 'teams.balance.poor' }
}

/**
 * Step 2. The balancer runs on whoever is present and can re-run at any moment.
 * The admin adjusts by swapping two players, with live balance feedback.
 */
export function TeamsStep({
  sessionId,
  groupId,
  roster,
  players,
  onDone,
}: {
  sessionId: SessionId
  groupId: GroupId
  roster: Roster
  players: Map<PlayerId, Player>
  onDone: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const insights = useGroupInsights(groupId)
  const memberships = useMemberships(groupId)

  const present = useMemo<BalancerPlayer[]>(
    () =>
      roster.confirmed
        .filter((attendance) => attendance.present !== false)
        .flatMap((attendance) => {
          const player = players.get(attendance.playerId)
          if (!player) return []
          return [
            {
              id: player.id,
              position: player.position,
              rating: insights.ratings.get(player.id)?.value ?? 3,
            },
          ]
        }),
    [roster.confirmed, players, insights.ratings],
  )

  /* Affinity: a guest plays with whoever invited them. */
  const affinity = useMemo<Pair[]>(() => {
    const here = new Set(present.map((player) => player.id))
    return memberships.flatMap((membership) =>
      membership.role === 'guest' &&
      membership.invitedBy !== undefined &&
      here.has(membership.playerId) &&
      here.has(membership.invitedBy)
        ? [[membership.playerId, membership.invitedBy] as const]
        : [],
    )
  }, [memberships, present])

  const [count, setCount] = useState<Count>('2')
  /* `undefined` means "use the balancer's answer"; a manual swap pins the teams. */
  const [manual, setManual] = useState<PlayerId[][]>()
  const [picked, setPicked] = useState<PlayerId>()

  const balanced = useMemo(
    () =>
      present.length >= 4
        ? balanceTeams({ players: present, teamCount: Number(count), keepTogether: affinity })
        : undefined,
    [present, count, affinity],
  )

  const ratingOf = useMemo(
    () => new Map(present.map((player) => [player.id, player.rating])),
    [present],
  )
  const teams = manual ?? balanced?.teams.map((team) => team.playerIds) ?? []
  const totals = teams.map((team) =>
    team.reduce((sum, playerId) => sum + (ratingOf.get(playerId) ?? 0), 0),
  )
  const spread = totals.length > 0 ? Math.max(...totals) - Math.min(...totals) : 0
  const quality = qualityOf(spread)

  if (!balanced) {
    return <EmptyState title={intl.formatMessage({ id: 'teams.few' })} />
  }

  function tap(playerId: PlayerId) {
    buzz()
    if (picked === undefined) {
      setPicked(playerId)
      return
    }
    if (picked !== playerId) {
      setManual(
        teams.map((team) =>
          team.map((id) => (id === picked ? playerId : id === playerId ? picked : id)),
        ),
      )
    }
    setPicked(undefined)
  }

  const pickedPlayer = picked === undefined ? undefined : players.get(picked)

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="teams.title" />
      </h2>
      <Segmented
        label={intl.formatMessage({ id: 'teams.count' })}
        value={count}
        onValueChange={(next) => {
          setCount(next)
          setManual(undefined)
          setPicked(undefined)
        }}
        options={counts.map((value) => ({
          value,
          label: intl.formatMessage({ id: 'teams.count.option' }, { count: Number(value) }),
        }))}
      />
      <div
        className="flex items-center justify-between gap-3"
        role="status"
        data-testid="teams-balance"
      >
        <span className="font-semibold">
          <FormattedMessage id="teams.balance" values={{ spread: format.rating(spread) }} />
        </span>
        <Badge tone={quality.tone}>
          <FormattedMessage id={quality.label} />
        </Badge>
      </div>
      <p className="text-sm text-text-muted" role="status">
        {pickedPlayer ? (
          <FormattedMessage id="teams.swapPicked" values={{ name: displayName(pickedPlayer) }} />
        ) : (
          <FormattedMessage id="teams.swapHint" />
        )}
      </p>

      <div className="grid grid-cols-2 gap-3">
        {teams.map((team, index) => {
          const kit = kits[index] ?? 'blue'
          const teamName = intl.formatMessage({ id: `kit.${kit}` })
          const hasKeeper = team.some((id) => players.get(id)?.position === 'goalkeeper')
          return (
            <section
              key={kit}
              className="rounded-2xl border-2 border-text p-3"
              data-testid={`team-${kit}`}
            >
              <header className="flex items-center gap-2">
                <KitBadge kit={kit} name={teamName} />
                <div className="min-w-0">
                  <h3 className="truncate font-display text-2xl leading-none uppercase">
                    {teamName}
                  </h3>
                  <p className="text-xs text-text-muted">
                    <FormattedMessage
                      id="teams.total"
                      values={{ total: format.rating(totals[index] ?? 0) }}
                    />
                    {hasKeeper ? null : (
                      <>
                        {dot}
                        <FormattedMessage id="teams.noKeeper" />
                      </>
                    )}
                  </p>
                </div>
              </header>
              <ul className="mt-2 flex flex-col gap-1">
                {team.map((playerId) => {
                  const player = players.get(playerId)
                  if (!player) return null
                  return (
                    <li key={playerId}>
                      <button
                        type="button"
                        aria-pressed={picked === playerId}
                        onClick={() => {
                          tap(playerId)
                        }}
                        className={cn(
                          'flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2 text-left font-semibold',
                          picked === playerId ? 'bg-action text-on-action' : 'bg-surface-muted',
                        )}
                      >
                        <span className="truncate">{displayName(player)}</span>
                        <span className="shrink-0 text-sm">
                          {player.position === 'goalkeeper'
                            ? intl.formatMessage({ id: 'teams.keeper' })
                            : format.rating(ratingOf.get(playerId) ?? 0)}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>

      {affinity.map(([guestId, inviterId]) => {
        const guest = players.get(guestId)
        const inviter = players.get(inviterId)
        return guest && inviter ? (
          <p key={guestId} className="text-sm text-text-muted">
            <FormattedMessage
              id="teams.affinity"
              values={{ guest: displayName(guest), inviter: displayName(inviter) }}
            />
          </p>
        ) : null
      })}

      <Button
        variant="secondary"
        disabled={manual === undefined}
        onClick={() => {
          setManual(undefined)
          setPicked(undefined)
        }}
      >
        <FormattedMessage id="teams.rebalance" />
      </Button>
      <Button
        size="court"
        fullWidth
        data-testid="teams-save"
        onClick={() => {
          buzz([20, 40, 20])
          void saveTeams({
            sessionId,
            teams: teams.map((playerIds, index) => {
              const kit = kits[index] ?? 'blue'
              return { name: intl.formatMessage({ id: `kit.${kit}` }), kit, playerIds }
            }),
          }).then((saved) => {
            if (saved) onDone()
          })
        }}
      >
        <FormattedMessage id="teams.save" />
      </Button>
    </div>
  )
}
