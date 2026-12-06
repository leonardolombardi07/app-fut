import { isReinforcement, squadOf, type PlayerId, type Side, type TeamSheet } from '@repo/domain'
import { ChevronDown, Plus } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { teamPicture } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { useTeamName } from '@/lib/team-label'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { levelOf } from '../../../../-shared/team-board/board-state'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type FillTarget } from './fill-place'
import { SidePitch } from './side-pitch'

/** The side nobody knows before the whistle: whoever wins the match being played. */
export function WinnerColumn({ side, of }: { side: Side; of: readonly [TeamSheet, TeamSheet] }) {
  const teamName = useTeamName()
  return (
    <div
      className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-dashed border-border p-3"
      data-testid={`next-side-${side}`}
    >
      <p className="font-display text-xl leading-none uppercase">
        <FormattedMessage id="nextMatch.winner" />
      </p>
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-text-muted">
        {of.map((team) => (
          <TeamBadge
            key={team.id}
            colours={team.colours}
            picture={teamPicture(team)}
            name={teamName(team)}
            size="sm"
          />
        ))}
        <FormattedMessage
          id="nextMatch.winner.of"
          values={{ home: teamName(of[0]), away: teamName(of[1]) }}
        />
      </p>
    </div>
  )
}

/** What one side of the panel needs, whichever way it is drawn. */
type SideProps = {
  side: Side
  team: TeamSheet
  /** How many of its empty places wait for whoever loses the match being played. */
  open: number
  squad: Squad
  /** Who did not play the last match. */
  entering: ReadonlySet<PlayerId>
  /** The team itself can be changed: it is the one coming in. */
  canChange: boolean
  /** Nobody of the goal in goal, and someone who could be. */
  noKeeper: boolean
  /** The team each person is of, when it is not this one: its badge is their mark. */
  lenderOf: (playerId: PlayerId) => TeamSheet | undefined
  /** Which of the two ways of reading the side a narrow panel shows. A wide one shows both. */
  view: 'list' | 'pitch'
  /** A tap on a player: out of this match. Absent: read-only. */
  onLeave: ((playerId: PlayerId) => void) | undefined
  onAsk: ((target: FillTarget) => void) | undefined
  /** Choose who goes in goal. Absent: only said. */
  onKeeper: (() => void) | undefined
}

/**
 * One side of the next match: its shirt and level, then its people as a list
 * (a row per player and per empty place) and as a small pitch. Narrow, one of
 * the two; wide, both.
 */
export function SideColumn({
  side,
  team,
  open,
  squad,
  entering,
  canChange,
  noKeeper,
  lenderOf,
  view,
  onLeave,
  onAsk,
  onKeeper,
}: SideProps) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const members = squadOf(team.lineup)
  const level = levelOf(team.lineup, squad)
  const size = team.lineup.slots.length
  const have = team.lineup.slots.filter((id) => id !== null).length
  const empty = size - have
  const name = teamName(team)
  const header = (
    <>
      <TeamBadge colours={team.colours} picture={teamPicture(team)} name={name} size="sm" />
      <span className="min-w-0 flex-1 truncate font-display text-xl leading-none uppercase">
        {name}
      </span>
      {empty > 0 && members.length > 0 ? (
        <span className="shrink-0 text-xs text-text-muted tabular-nums">
          <FormattedMessage id="nextMatch.count" values={{ have, size }} />
        </span>
      ) : level.average === null ? null : (
        <span className="font-display text-xl leading-none">
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.level" values={{ level: '' }} />
          </span>
          {format.average(level.average)}
        </span>
      )}
    </>
  )
  return (
    <div
      className="flex min-w-0 flex-col rounded-2xl border-2 border-border p-1.5"
      data-testid={`next-side-${side}`}
    >
      {canChange && onAsk ? (
        <button
          type="button"
          data-testid={`next-side-${side}-change`}
          onClick={() => {
            onAsk({ kind: 'team', side })
          }}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-left hover:bg-surface-muted md:min-h-9"
        >
          {header}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.change" />
          </span>
        </button>
      ) : (
        <p className="flex min-h-11 items-center gap-1.5 px-1 md:min-h-9">{header}</p>
      )}
      {noKeeper ? (
        onKeeper ? (
          <button
            type="button"
            data-testid={`next-keeper-${side}`}
            aria-label={intl.formatMessage({ id: 'nextMatch.keeper.label' }, { team: name })}
            onClick={() => {
              onKeeper()
            }}
            className="mx-1 mb-1 flex min-h-9 items-center justify-between gap-1 rounded-lg border border-border px-2 text-left text-xs font-semibold hover:bg-surface-muted"
          >
            <FormattedMessage id="nextMatch.keeper.none" />
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
          </button>
        ) : (
          <p className="mx-1 mb-1 text-xs font-semibold text-text-muted">
            <FormattedMessage id="nextMatch.keeper.none" />
          </p>
        )
      ) : null}
      {members.length === 0 ? (
        <p className="px-1 pb-1 text-sm text-text-muted">
          <FormattedMessage id="next.noLineup" />
        </p>
      ) : (
        <>
          <ul className={cn('flex flex-col', view === 'pitch' && '@max-2xl:hidden')}>
            {members.map((id) => {
              const player = squad.byId.get(id)
              const lender = isReinforcement(team, id) ? lenderOf(id) : undefined
              const body = (
                <>
                  {player ? (
                    <PlayerAvatar player={player.player} size="sm" zoomable={false} />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {nameOf(squad, id)}
                  </span>
                  {lender ? (
                    <span className="shrink-0" data-testid={`next-lent-${id}`}>
                      <TeamBadge
                        colours={lender.colours}
                        picture={teamPicture(lender)}
                        name={teamName(lender)}
                        size="sm"
                      />
                      <span className="sr-only">
                        <FormattedMessage
                          id="nextMatch.fromTeam"
                          values={{ team: teamName(lender) }}
                        />
                      </span>
                    </span>
                  ) : null}
                  {entering.has(id) ? (
                    <span className="shrink-0 text-xs text-positive">
                      <FormattedMessage id="next.enters" />
                    </span>
                  ) : team.lineup.bench.includes(id) ? (
                    <span className="shrink-0 text-xs text-text-muted">
                      <FormattedMessage id="next.bench" />
                    </span>
                  ) : null}
                </>
              )
              return (
                <li key={id}>
                  {onLeave ? (
                    <button
                      type="button"
                      data-testid={`next-player-${id}`}
                      onClick={() => {
                        onLeave(id)
                      }}
                      className="flex min-h-11 w-full items-center gap-1.5 rounded-xl px-1 text-left hover:bg-surface-muted md:min-h-9"
                    >
                      {body}
                      <span className="sr-only">
                        <FormattedMessage id="nextMatch.act.out" />
                      </span>
                    </button>
                  ) : (
                    <div className="flex min-h-11 items-center gap-1.5 px-1 md:min-h-9">{body}</div>
                  )}
                </li>
              )
            })}
            {Array.from({ length: empty }, (_, index) => (
              <li key={`place-${index}`}>
                {onAsk ? (
                  <button
                    type="button"
                    data-testid={`next-place-${side}`}
                    aria-label={intl.formatMessage({ id: 'nextMatch.place.fill' }, { team: name })}
                    onClick={() => {
                      onAsk({ kind: 'place', side })
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-border px-2 text-left text-sm text-text-muted hover:bg-surface-muted md:min-h-9"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                  </button>
                ) : (
                  <div className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-border px-2 text-sm text-text-muted md:min-h-9">
                    <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className={cn('@2xl:mt-1.5', view === 'list' && '@max-2xl:hidden')}>
            <SidePitch
              side={side}
              team={team}
              squad={squad}
              entering={entering}
              onLeave={onLeave}
              onFill={
                onAsk
                  ? () => {
                      onAsk({ kind: 'place', side })
                    }
                  : undefined
              }
            />
          </div>
        </>
      )}
    </div>
  )
}
