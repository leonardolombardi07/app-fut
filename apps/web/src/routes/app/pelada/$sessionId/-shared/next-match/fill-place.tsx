import { isReinforcement, squadOf, type PlayerId, type Side } from '@repo/domain'
import { useEffect, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Sheet } from '@/components/ui/sheet'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'

/** What was tapped on the next match's panel. */
export type FillTarget =
  /** An empty place on a side. */
  | { kind: 'place'; side: Side }
  /** Someone on a side. */
  | { kind: 'player'; side: Side; playerId: PlayerId }
  /** Someone in the line outside. */
  | { kind: 'outside'; playerId: PlayerId }
  /** The name of a side that comes in. */
  | { kind: 'team'; side: Side }
  /** A side with nobody of the goal in goal. */
  | { kind: 'keeper'; side: Side }

function Row({
  onPick,
  testId,
  media,
  children,
  detail,
}: {
  onPick: () => void
  testId: string
  media?: ReactNode
  children: ReactNode
  detail?: ReactNode
}) {
  return (
    <li>
      <button
        type="button"
        data-testid={testId}
        onClick={onPick}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-surface-muted"
      >
        {media}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{children}</span>
          {detail === undefined ? null : (
            <span className="block truncate text-sm text-text-muted">{detail}</span>
          )}
        </span>
      </button>
    </li>
  )
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-4 mb-1 px-2 text-xs font-semibold tracking-wide text-text-muted uppercase">
      {children}
    </h3>
  )
}

/**
 * What a tap on a place, a player, someone outside or a side's name opens:
 * the candidates in the order of the line, one tap to choose. Every choice is
 * one change to what was said about the next match.
 *
 * Someone outside with only one side to go to (a place free, or a place owed)
 * comes in on that tap: nothing opens. The sheet asks only which side.
 */
export function FillPlace({
  target: asked,
  onClose,
  matchUp,
  squad,
}: {
  /** Absent: closed. */
  target: FillTarget | undefined
  onClose: () => void
  matchUp: MatchUp
  squad: Squad
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { line, sheetAt } = matchUp
  const atOnce =
    asked?.kind === 'outside' && matchUp.entersAtOnce(asked.playerId) ? asked.playerId : undefined
  const comeIn = matchUp.comeIn
  useEffect(() => {
    if (atOnce === undefined) return
    comeIn(atOnce)
    onClose()
  }, [atOnce, comeIn, onClose])
  const question = atOnce === undefined ? asked : undefined
  /* What was asked stays on screen while the sheet slides away. */
  const [shown, setShown] = useState(question)
  if (question !== undefined && question !== shown) setShown(question)
  const target = question ?? shown

  function person(playerId: PlayerId, onPick: () => void) {
    const row = line.find((entry) => entry.playerId === playerId)
    const player = squad.byId.get(playerId)
    return (
      <Row
        key={playerId}
        testId={`fill-${playerId}`}
        onPick={() => {
          onPick()
          onClose()
        }}
        media={
          player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : undefined
        }
        detail={
          row === undefined ? undefined : (
            <FormattedMessage id="nextMatch.line.games" values={{ count: row.games }} />
          )
        }
      >
        {row?.standing.where === 'outside' ? (
          <span className="mr-1.5 text-text-muted">
            <FormattedMessage id="nextMatch.line.turn" values={{ turn: row.standing.turn }} />
          </span>
        ) : null}
        {nameOf(squad, playerId)}
      </Row>
    )
  }

  /** The line outside, then the other side: who can take a place on `side`. */
  function candidates(side: Side, replacing?: PlayerId): ReactNode {
    const other = sheetAt(side === 'home' ? 'away' : 'home')
    const outside = line.filter((row) => row.standing.where === 'outside')
    const others = other ? squadOf(other.lineup) : []
    if (outside.length + others.length === 0) {
      return (
        <p className="px-2 py-4 text-sm text-text-muted">
          <FormattedMessage id="nextMatch.fill.none" />
        </p>
      )
    }
    return (
      <>
        {outside.length === 0 ? null : (
          <>
            <Heading>
              <FormattedMessage id="nextMatch.fill.fromOutside" />
            </Heading>
            <ul>
              {outside.map((row) =>
                person(row.playerId, () => {
                  matchUp.fill(side, row.playerId, replacing)
                }),
              )}
            </ul>
          </>
        )}
        {others.length === 0 || !other ? null : (
          <>
            <Heading>
              <FormattedMessage id="nextMatch.fill.fromOther" values={{ team: teamName(other) }} />
            </Heading>
            <ul>
              {others.map((playerId) =>
                person(playerId, () => {
                  matchUp.fill(side, playerId, replacing)
                }),
              )}
            </ul>
          </>
        )}
      </>
    )
  }

  function action(testId: string, label: ReactNode, onPick: () => void, detail?: ReactNode) {
    return (
      <Row
        testId={testId}
        onPick={() => {
          onPick()
          onClose()
        }}
        {...(detail === undefined ? {} : { detail })}
      >
        {label}
      </Row>
    )
  }

  function content(): { title: string; body: ReactNode } {
    if (target === undefined)
      return { title: intl.formatMessage({ id: 'nextMatch.title' }), body: null }
    const closed = { title: intl.formatMessage({ id: 'nextMatch.title' }), body: null }
    if (target.kind === 'place') {
      const team = sheetAt(target.side)
      if (!team) return closed
      return {
        title: intl.formatMessage({ id: 'nextMatch.fill.place.title' }, { team: teamName(team) }),
        body: candidates(target.side),
      }
    }
    if (target.kind === 'player') {
      const team = sheetAt(target.side)
      if (!team) return closed
      const { playerId } = target
      const lent = isReinforcement(team, playerId)
      const onBoard = matchUp.boardTeamIds.has(team.id)
      return {
        title: intl.formatMessage(
          { id: 'nextMatch.fill.player.title' },
          { name: nameOf(squad, playerId), team: teamName(team) },
        ),
        body: (
          <>
            <ul>
              {action('fill-sit-out', <FormattedMessage id="nextMatch.fill.sitOut" />, () => {
                matchUp.sitOut(playerId)
              })}
              {lent && onBoard
                ? action(
                    'fill-keep',
                    <FormattedMessage id="nextMatch.fill.keep" values={{ team: teamName(team) }} />,
                    () => {
                      matchUp.keepInTeam(playerId, team.id)
                    },
                    <FormattedMessage id="nextMatch.fill.keep.hint" />,
                  )
                : null}
              {matchUp.named.has(playerId)
                ? action('fill-auto', <FormattedMessage id="nextMatch.fill.auto" />, () => {
                    matchUp.release(playerId)
                  })
                : null}
            </ul>
            <Heading>
              <FormattedMessage id="nextMatch.fill.swap" />
            </Heading>
            {candidates(target.side, playerId)}
          </>
        ),
      }
    }
    if (target.kind === 'keeper') {
      const { side } = target
      const team = sheetAt(side)
      if (!team) return closed
      const inGoal = team.lineup.slots[0] ?? null
      function keeps(playerId: PlayerId): boolean {
        return squad.byId.get(playerId)?.position === 'goalkeeper'
      }
      const own = squadOf(team.lineup).filter((id) => id !== inGoal)
      /* Into an empty goal a goalkeeper from outside goes by themself. */
      const outside =
        inGoal === null
          ? line.filter((row) => row.standing.where === 'outside' && keeps(row.playerId))
          : []
      return {
        title: intl.formatMessage({ id: 'nextMatch.keeper.pick' }),
        body: (
          <>
            {outside.length === 0 ? null : (
              <>
                <Heading>
                  <FormattedMessage id="nextMatch.fill.fromOutside" />
                </Heading>
                <ul>
                  {outside.map((row) =>
                    person(row.playerId, () => {
                      matchUp.fill(side, row.playerId)
                    }),
                  )}
                </ul>
              </>
            )}
            <Heading>
              <FormattedMessage id="nextMatch.keeper.inTeam" />
            </Heading>
            <ul>
              {[...own.filter(keeps), ...own.filter((id) => !keeps(id))].map((playerId) =>
                person(playerId, () => {
                  matchUp.intoGoal(side, playerId)
                }),
              )}
            </ul>
          </>
        ),
      }
    }
    if (target.kind === 'outside') {
      const { playerId } = target
      const resting = matchUp.resting.has(playerId)
      return {
        title: intl.formatMessage(
          { id: 'nextMatch.fill.outside.title' },
          { name: nameOf(squad, playerId) },
        ),
        body: (
          <ul>
            <li className="px-2 pb-1 text-sm text-text-muted">
              <FormattedMessage id="nextMatch.whichSide" />
            </li>
            {(['home', 'away'] as const).map((side) => {
              const team = sheetAt(side)
              return team ? (
                <Row
                  key={side}
                  testId={`fill-enter-${side}`}
                  onPick={() => {
                    matchUp.fill(side, playerId)
                    onClose()
                  }}
                  media={
                    <TeamBadge
                      colours={team.colours}
                      picture={teamPicture(team)}
                      name={teamName(team)}
                      size="sm"
                    />
                  }
                >
                  <FormattedMessage id="nextMatch.fill.enter" values={{ team: teamName(team) }} />
                </Row>
              ) : null
            })}
            {resting
              ? action('fill-back', <FormattedMessage id="nextMatch.fill.back" />, () => {
                  matchUp.release(playerId)
                })
              : action('fill-rest', <FormattedMessage id="nextMatch.fill.rest" />, () => {
                  matchUp.sitOut(playerId)
                })}
          </ul>
        ),
      }
    }
    const { side } = target
    const facing = sheetAt(side === 'home' ? 'away' : 'home')
    const options = matchUp.entry.options.filter((option) => option.teamId !== facing?.id)
    return {
      title: intl.formatMessage({ id: 'nextMatch.fill.team.title' }),
      body:
        options.length === 0 ? (
          <p className="px-2 py-4 text-sm text-text-muted">
            <FormattedMessage id="nextMatch.fill.team.none" />
          </p>
        ) : (
          <ul>
            {options.map((option) => (
              <Row
                key={option.teamId}
                testId={`fill-team-${option.team ? option.teamId : 'outside'}`}
                onPick={() => {
                  matchUp.enter(side, option.teamId)
                  onClose()
                }}
                media={
                  option.team ? (
                    <TeamBadge
                      colours={option.team.colours}
                      picture={teamPicture(option.team)}
                      name={teamName(option.team)}
                      size="sm"
                    />
                  ) : undefined
                }
                detail={
                  option.team ? (
                    <FormattedMessage
                      id="nextMatch.count"
                      values={{ have: option.free, size: option.size }}
                    />
                  ) : (
                    <FormattedMessage id="nextMatch.fill.team.outside.hint" />
                  )
                }
              >
                {option.team ? (
                  teamName(option.team)
                ) : (
                  <FormattedMessage id="nextMatch.fill.team.outside" />
                )}
              </Row>
            ))}
          </ul>
        ),
    }
  }

  const { title, body } = content()
  return (
    <Sheet
      open={question !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={title}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="fill-place"
    >
      {body}
    </Sheet>
  )
}
