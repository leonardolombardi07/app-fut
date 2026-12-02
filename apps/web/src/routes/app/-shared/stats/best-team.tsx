import {
  bestTeam,
  displayName,
  initials,
  type GroupStats,
  type Player,
  type PlayerId,
  type Position,
  type TeamSize,
} from '@repo/domain'
import { useMemo } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { StageCard } from '@/components/ui/card'
import { useFormat } from '@/lib/format'
import { space, unknownValue } from '@/lib/punctuation'
import { Pitch } from '../pitch'
import { PlayerAvatar } from '../player-avatar'
import { PlayerLink } from '../player-peek'
import { type CardOrigin } from './highlight-card'
import { type PosterPlace } from './poster'
import { PosterShare } from './poster-share'

/**
 * The period's best team on a pitch, in the group's usual formation. The rule
 * that picks it is written beside it: a team of the year nobody can check is
 * only an opinion.
 */
/**
 * Their photo when there is one, else initials; a name with no player left is
 * initials alone. Not zoomable: the whole place is a link to the player.
 */
function PlaceAvatar({ player, name }: { player: Player | undefined; name: string }) {
  return player === undefined ? (
    <Avatar initials={initials(name)} />
  ) : (
    <PlayerAvatar player={player} zoomable={false} />
  )
}

export function BestTeam({
  stats,
  players,
  size,
  minGames,
  origin,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  size: TeamSize
  minGames: number
  origin: CardOrigin
}) {
  const intl = useIntl()
  const format = useFormat()
  const team = useMemo(() => {
    const positions = new Map<PlayerId, Position>()
    for (const [id, player] of players) positions.set(id, player.position)
    return bestTeam(stats, positions, size, minGames)
  }, [stats, players, size, minGames])
  const title = intl.formatMessage({ id: 'stats.team.title' })
  const rule = intl.formatMessage({ id: 'stats.team.rule' }, { count: minGames })

  if (!team) {
    return (
      <div
        className="flex flex-col gap-1 rounded-2xl border border-dashed border-border p-4"
        data-testid="best-team-missing"
      >
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-text-muted">
          <FormattedMessage id="stats.team.missing" values={{ count: minGames }} />
        </span>
      </div>
    )
  }

  const { lineup, scores, keeperConceded } = team
  const keeperId = lineup.slots[0] ?? null
  function nameOf(id: PlayerId): string {
    const player = players.get(id)
    return player ? displayName(player) : ''
  }
  function noteOf(id: PlayerId): string {
    if (id === keeperId) return keeperConceded === null ? '' : format.average(keeperConceded)
    const score = scores.get(id)
    return score === undefined ? '' : format.average(score)
  }
  /** From the attack down to the goal, as the poster draws them. */
  function posterLines(): PosterPlace[][] {
    const lines: PosterPlace[][] = []
    let from = 1
    for (const count of lineup.formation) {
      lines.push(
        lineup.slots
          .slice(from, from + count)
          .flatMap((id) => (id === null ? [] : [{ name: nameOf(id), note: noteOf(id) }])),
      )
      from += count
    }
    lines.reverse()
    if (keeperId !== null) lines.push([{ name: nameOf(keeperId), note: noteOf(keeperId) }])
    return lines
  }
  const everyone = intl.formatList(
    lineup.slots.flatMap((id) => (id === null ? [] : [nameOf(id)])),
    { type: 'conjunction' },
  )

  return (
    <StageCard
      className="flex flex-col gap-4 @4xl:flex-row @4xl:items-stretch"
      data-testid="best-team"
    >
      <Pitch
        lineup={lineup}
        className="w-full rounded-xl @4xl:max-w-md"
        renderPlace={(place) =>
          place.playerId === null ? (
            <span className="flex flex-col items-center gap-1 text-center text-sm">
              <Avatar initials={unknownValue} />
              <FormattedMessage id="stats.team.noKeeper" />
            </span>
          ) : (
            /* The whole place opens the player: a big target on a small pitch. */
            <PlayerLink
              playerId={place.playerId}
              tab="estatisticas"
              testId="best-team-player"
              className="flex max-w-full min-w-0 flex-col items-center gap-1 rounded-lg p-1 text-center hover:bg-stage-line focus-visible:outline-2 focus-visible:outline-volt"
            >
              <PlaceAvatar player={players.get(place.playerId)} name={nameOf(place.playerId)} />
              <span className="max-w-full truncate text-sm font-semibold">
                {nameOf(place.playerId)}
              </span>
              <span className="rounded-full bg-stage px-2 font-teletext text-base leading-tight text-volt tabular-nums">
                <span className="sr-only">
                  <FormattedMessage
                    id={place.playerId === keeperId ? 'stats.team.conceded' : 'stats.team.score'}
                  />
                  {space}
                </span>
                {noteOf(place.playerId)}
              </span>
            </PlayerLink>
          )
        }
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p className="font-teletext text-lg leading-none tracking-widest text-volt uppercase">
          {title}
        </p>
        <h3 className="font-stencil text-3xl leading-none break-words uppercase">{everyone}</h3>
        <p className="text-sm text-on-stage-muted">{rule}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-stage-line pt-3">
          <span className="truncate font-teletext text-base tracking-wider text-on-stage-muted uppercase">
            {origin.periodLabel}
          </span>
          <PosterShare
            testId="best-team-share"
            fileName="selecao"
            text={intl.formatMessage(
              { id: 'stats.team.shareText' },
              { names: everyone, group: origin.groupName, period: origin.periodLabel },
            )}
            url={origin.url}
            poster={() => ({
              kind: 'team',
              group: origin.groupName,
              period: origin.periodLabel,
              app: intl.formatMessage({ id: 'app.name' }),
              title,
              lines: posterLines(),
              detail: rule,
            })}
          />
        </div>
      </div>
    </StageCard>
  )
}
