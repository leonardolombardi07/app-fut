import { displayName, type Player, type PlayerId, type SkillScore } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Stepper } from '@/components/ui/stepper'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { PlayerAvatar } from '../../player-avatar'
import { GuideHelp } from '../attribute-guide/guide-help'

/** Someone in a test team, at the Nota the balancer read: the draft already in it. */
export type TestPlayer = { player: Player; rating: SkillScore }
export type TestTeam = { players: readonly TestPlayer[]; average: number }

export const fewestTeams = 2
export const mostTeams = 6

/* The guide's own words for a gap: about equal, seen over a match, seen in every play. */
function gapKind(gap: number): 'none' | 'small' | 'large' {
  return gap <= 2 ? 'none' : gap <= 7 ? 'small' : 'large'
}

/**
 * What the numbers do: the teams the balancer makes from them now, for the
 * organizer's eye to judge, and the swap test between any two of its players.
 */
export function TeamPreview({
  teams,
  left,
  teamCount,
  onTeamCountChange,
  onShow,
}: {
  /** `undefined`: too few rated players to make teams of. */
  teams: readonly TestTeam[] | undefined
  /** How many are on the scale with no number, and so in no team. */
  left: number
  teamCount: number
  onTeamCountChange: (teamCount: number) => void
  /** Takes a player in hand on the scale. */
  onShow: (playerId: PlayerId) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const [picked, setPicked] = useState<readonly PlayerId[]>([])

  function teamOf(playerId: PlayerId): number {
    return (teams ?? []).findIndex((team) =>
      team.players.some((each) => each.player.id === playerId),
    )
  }
  /* Teams change under a pick as numbers move: someone no longer there is let go. */
  const held = picked.filter((id) => teamOf(id) !== -1)
  const [first, second] = held.map((id) => {
    const index = teamOf(id)
    const team = teams?.[index]
    const person = team?.players.find((each) => each.player.id === id)
    return team && person ? { index, team, person } : undefined
  })

  function pick(playerId: PlayerId): void {
    if (held.includes(playerId)) {
      setPicked(held.filter((id) => id !== playerId))
      return
    }
    const [one] = held
    /* A swap is between teams: a second pick on the same team takes the first one's place. */
    if (one === undefined || held.length === 2 || teamOf(one) === teamOf(playerId)) {
      setPicked([playerId])
      return
    }
    setPicked([one, playerId])
  }

  function teamName(index: number): string {
    return intl.formatMessage({ id: 'ratingScale.teams.team' }, { number: index + 1 })
  }

  const gap = first && second ? Math.abs(first.person.rating - second.person.rating) : 0

  return (
    <section
      aria-label={intl.formatMessage({ id: 'ratingScale.teams.title' })}
      className="@container flex flex-col gap-3"
      data-testid="scale-teams"
    >
      <Stepper
        label={intl.formatMessage({ id: 'ratingScale.teams.count' })}
        help={intl.formatMessage({ id: 'ratingScale.teams.help' })}
        decreaseLabel={intl.formatMessage({ id: 'ratingScale.teams.less' })}
        increaseLabel={intl.formatMessage({ id: 'ratingScale.teams.more' })}
        value={teamCount}
        onValueChange={onTeamCountChange}
        min={fewestTeams}
        max={mostTeams}
        testId="scale-teams-count"
      />

      {teams === undefined ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="ratingScale.teams.few" />
        </p>
      ) : (
        <>
          <div
            className="sticky top-0 z-10 flex flex-col gap-2 rounded-xl bg-surface-muted p-3 text-sm"
            aria-live="polite"
            data-testid="scale-swap"
          >
            <p className="flex items-center gap-1 font-semibold">
              <FormattedMessage id="ratingScale.swap.title" />
              <GuideHelp target="scale" />
            </p>
            {first && second ? (
              <>
                <p>
                  <FormattedMessage
                    id="ratingScale.swap.result"
                    values={{
                      a: displayName(first.person.player),
                      aScore: format.score(first.person.rating),
                      b: displayName(second.person.player),
                      bScore: format.score(second.person.rating),
                      teamA: teamName(first.index),
                      teamB: teamName(second.index),
                      aBefore: format.average(first.team.average),
                      aAfter: format.average(
                        first.team.average +
                          (second.person.rating - first.person.rating) / first.team.players.length,
                      ),
                      bBefore: format.average(second.team.average),
                      bAfter: format.average(
                        second.team.average +
                          (first.person.rating - second.person.rating) / second.team.players.length,
                      ),
                    }}
                  />
                </p>
                <p className="text-text-muted">
                  <FormattedMessage id={`ratingScale.swap.gap.${gapKind(gap)}`} values={{ gap }} />
                </p>
                <div className="flex flex-wrap gap-x-3">
                  {[first, second].map(({ person }) => (
                    <Button
                      key={person.player.id}
                      variant="ghost"
                      size="sm"
                      className="px-0 max-md:min-h-11"
                      onClick={() => {
                        onShow(person.player.id)
                      }}
                    >
                      <FormattedMessage
                        id="ratingScale.swap.show"
                        values={{ name: displayName(person.player) }}
                      />
                    </Button>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="px-0 max-md:min-h-11"
                    data-testid="scale-swap-clear"
                    onClick={() => {
                      setPicked([])
                    }}
                  >
                    <FormattedMessage id="ratingScale.swap.clear" />
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-text-muted">
                {first ? (
                  <FormattedMessage
                    id="ratingScale.swap.one"
                    values={{ name: displayName(first.person.player) }}
                  />
                ) : (
                  <FormattedMessage id="ratingScale.swap.pick" />
                )}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
            {teams.map((team, index) => (
              <section
                key={index}
                aria-label={teamName(index)}
                className="flex flex-col rounded-xl border border-border"
                data-testid={`scale-team-${String(index)}`}
              >
                <p className="flex items-baseline justify-between gap-2 px-3 pt-2 font-semibold">
                  {teamName(index)}
                  <span className="text-sm font-normal text-text-muted tabular-nums">
                    <FormattedMessage
                      id="ratingScale.teams.average"
                      values={{ average: format.average(team.average) }}
                    />
                  </span>
                </p>
                <ul className="p-1">
                  {team.players.map(({ player, rating }) => {
                    const on = held.includes(player.id)
                    return (
                      <li key={player.id}>
                        <button
                          type="button"
                          aria-pressed={on}
                          aria-label={intl.formatMessage(
                            { id: 'ratingScale.teams.player' },
                            { name: displayName(player), rating: format.score(rating) },
                          )}
                          data-testid={`scale-team-player-${player.id}`}
                          className={cn(
                            'flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm md:min-h-9',
                            on ? 'bg-action text-on-action' : 'hover:bg-surface-muted',
                          )}
                          onClick={() => {
                            pick(player.id)
                          }}
                        >
                          <PlayerAvatar player={player} size="sm" zoomable={false} />
                          <span className="min-w-0 flex-1 truncate font-semibold">
                            {displayName(player)}
                          </span>
                          <span className="tabular-nums">{format.score(rating)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
          {left === 0 ? null : (
            <p className="text-xs text-text-muted">
              <FormattedMessage id="ratingScale.teams.left" values={{ count: left }} />
            </p>
          )}
        </>
      )}
    </section>
  )
}
