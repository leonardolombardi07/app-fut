import { type PlayerId, type Side, type TeamSheet } from '@repo/domain'
import { Dices, Ellipsis, LogIn, LogOut, Plus, X } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PositionAbbreviation } from '../../../../-shared/position-abbreviation'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'
import { type FillTarget } from './fill-place'
import { TeamMark } from '@/lib/team-mark'

const chip =
  'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border pr-3 pl-1.5 text-sm font-semibold md:min-h-9'

type Way = 'leaves' | 'enters'

/*
 * Out and in read at a glance: the danger and positive tokens, and never the
 * colour alone (an arrow out of or into the door, and the row's own heading).
 */
const ways = {
  leaves: { edge: 'border-danger', text: 'text-danger', Icon: LogOut },
  enters: { edge: 'border-positive', text: 'text-positive', Icon: LogIn },
} as const satisfies Record<Way, { edge: string; text: string; Icon: typeof LogIn }>

function WayIcon({ way }: { way: Way }) {
  const { Icon, text } = ways[way]
  return <Icon aria-hidden="true" className={cn('size-4 shrink-0', text)} />
}

function PersonChip({
  way,
  squad,
  playerId,
  waits = false,
  label,
  testId,
  onTap,
}: {
  way: Way
  squad: Squad
  playerId: PlayerId
  /** Listed to come in, with no place yet. */
  waits?: boolean
  label: string
  testId: string
  /** Absent: read-only. */
  onTap: (() => void) | undefined
}) {
  const player = squad.byId.get(playerId)
  const body = (
    <>
      <WayIcon way={way} />
      {player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : null}
      <span className="min-w-0 truncate">{nameOf(squad, playerId)}</span>
      {player?.position === undefined ? null : (
        /* Plain, so the chip's colour stays the one of out or in. */
        <PositionAbbreviation
          position={player.position}
          look="plain"
          size="sm"
          within={onTap ? 'control' : undefined}
          className="text-text-muted"
        />
      )}
      {waits ? (
        <span className="sr-only">
          <FormattedMessage id="nextMatch.enters.waits" />
        </span>
      ) : null}
    </>
  )
  const look = cn(chip, ways[way].edge, waits && 'border-dashed text-text-muted')
  return onTap ? (
    <button
      type="button"
      data-testid={testId}
      onClick={onTap}
      className={cn(look, 'hover:bg-surface-muted')}
    >
      {body}
      <span className="sr-only">{label}</span>
      <X aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
    </button>
  ) : (
    <span className={look} data-testid={testId}>
      {body}
    </span>
  )
}

/** A whole team that leaves or comes in: one chip, not a list of names. */
function TeamChip({ way, team, count }: { way: Way; team: TeamSheet; count: number }) {
  const teamName = useTeamName()
  const name = teamName(team)
  return (
    <span className={cn(chip, ways[way].edge)} data-testid={`next-change-team-${team.id}`}>
      <WayIcon way={way} />
      <TeamMark team={team} name={name} size="sm" />
      <span className="min-w-0 truncate">
        <FormattedMessage id="nextMatch.team.count" values={{ team: name, count }} />
      </span>
    </span>
  )
}

function Row({
  way,
  testId,
  heading,
  detail,
  action,
  children,
}: {
  way: Way
  testId: string
  /** Absent: whoever draws the row names it. */
  heading: ReactNode | undefined
  /** What is owed, or which criterion listed the names. */
  detail?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex min-w-0 flex-col gap-1.5" data-testid={testId}>
      {heading === undefined && detail === undefined && action === undefined ? null : (
        <div className="flex min-h-6 items-center gap-2">
          {heading === undefined ? null : (
            <h3
              className={cn(
                'flex shrink-0 items-center gap-1 text-xs font-semibold tracking-wide uppercase',
                ways[way].text,
              )}
            >
              <WayIcon way={way} />
              {heading}
            </h3>
          )}
          {detail === undefined ? null : (
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">{detail}</p>
          )}
          {action}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
  )
}

/**
 * "Sai" and "Entra". Under "Sai" the count of who must still leave is always
 * in sight: it is the one thing the organizer has to read before starting.
 */
export function ChangeRows({
  part,
  matchUp,
  squad,
  onAsk,
  bare = false,
}: {
  /** Inside a block that already asks the question and says what is owed: only the answer. */
  bare?: boolean
  part: 'leaves' | 'enters'
  matchUp: MatchUp
  squad: Squad
  /** Opens the sheet for what one tap cannot answer. Absent: read-only. */
  onAsk: ((target: FillTarget) => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { changes, needs, criteria, lots, sheetAt, resting } = matchUp
  const readOnly = onAsk === undefined
  /* With a place still to fill, the people leaving are named: any of them may be the one to play on. */
  const placesOpen = needs.some((need) => need.kind === 'enters')

  function owedBy(side: Side): number {
    return needs.reduce(
      (sum, need) => sum + (need.kind === 'leaves' && need.side === side ? need.count : 0),
      0,
    )
  }

  if (part === 'leaves') {
    const leaving = changes.filter((change) => change.out.length > 0)
    const owed = (['home', 'away'] as const).flatMap((side) => {
      const count = owedBy(side)
      const sheet = sheetAt(side)
      return count > 0 && sheet ? [{ side, count, team: teamName(sheet) }] : []
    })
    if (leaving.length === 0 && (owed.length === 0 || readOnly)) return null
    const count = leaving.reduce((sum, change) => sum + change.out.length, 0)
    /* Listed by the criterion: of a team that plays on, and not sent out by hand. */
    const byCriterion =
      criteria.leaves !== 'byHand' &&
      leaving.some(
        (change) => change.side !== undefined && change.out.some((id) => !resting.has(id)),
      )
    const drawn = lots.leaves
    const detail =
      readOnly || bare ? (
        bare && byCriterion && drawn !== undefined ? (
          <span className="font-normal text-text-muted">
            <FormattedMessage id="nextStep.lots" values={{ count: drawn }} />
          </span>
        ) : undefined
      ) : owed.length > 0 ? (
        intl.formatList(
          owed.map((row) =>
            intl.formatMessage(
              { id: 'nextMatch.leaves.owed' },
              { count: row.count, team: row.team },
            ),
          ),
          { type: 'unit', style: 'narrow' },
        )
      ) : byCriterion && criteria.leaves !== 'byHand' ? (
        <span className="font-normal text-text-muted">
          {dot}
          <FormattedMessage id={`nextMatch.leaves.by.${criteria.leaves}`} />
          {drawn === undefined ? null : (
            <>
              {dot}
              <FormattedMessage id="nextStep.lots" values={{ count: drawn }} />
            </>
          )}
        </span>
      ) : undefined
    return (
      <Row
        way="leaves"
        testId="next-leaves"
        heading={
          bare ? undefined : count === 0 ? (
            <FormattedMessage id="nextMatch.leaves" />
          ) : (
            <FormattedMessage id="nextMatch.leaves.count" values={{ count }} />
          )
        }
        {...(detail === undefined ? {} : { detail })}
        action={
          !readOnly && byCriterion && drawn !== undefined ? (
            <IconButton
              label={intl.formatMessage({ id: 'nextMatch.leaves.again' })}
              data-testid="next-draw-again"
              className="ml-auto"
              onClick={() => {
                matchUp.drawAgain()
              }}
            >
              <Dices aria-hidden="true" />
            </IconButton>
          ) : undefined
        }
      >
        {leaving.map((change) =>
          change.side === undefined && change.wholeTeam && !placesOpen ? (
            <TeamChip
              key={change.team.id}
              way="leaves"
              team={change.team}
              count={change.out.length}
            />
          ) : (
            change.out.map((playerId) => (
              <PersonChip
                key={playerId}
                way="leaves"
                squad={squad}
                playerId={playerId}
                testId={`next-out-${playerId}`}
                label={intl.formatMessage({ id: 'nextMatch.act.back' })}
                onTap={
                  onAsk
                    ? () => {
                        if (!matchUp.putBack(playerId)) onAsk({ kind: 'outside', playerId })
                      }
                    : undefined
                }
              />
            ))
          ),
        )}
      </Row>
    )
  }

  const coming = changes.filter((change) => change.in.length + change.queued.length > 0)
  const places = (['home', 'away'] as const).flatMap((side) => {
    const need = needs.find((row) => row.kind === 'enters' && row.side === side)
    const sheet = sheetAt(side)
    return need?.kind === 'enters' && sheet ? [{ side, count: need.count, sheet }] : []
  })
  if (coming.length === 0 && (places.length === 0 || readOnly)) return null
  const count = coming.reduce((sum, change) => sum + change.in.length + change.queued.length, 0)
  return (
    <Row
      way="enters"
      testId="next-enters"
      heading={
        bare ? undefined : count === 0 ? (
          <FormattedMessage id="nextMatch.enters" />
        ) : (
          <FormattedMessage id="nextMatch.enters.count" values={{ count }} />
        )
      }
      {...(lots.enters === undefined
        ? {}
        : {
            detail: (
              <span className="font-normal text-text-muted">
                <FormattedMessage id="nextStep.lots" values={{ count: lots.enters }} />
              </span>
            ),
          })}
      action={
        !readOnly && lots.enters !== undefined ? (
          <IconButton
            label={intl.formatMessage({ id: 'nextMatch.leaves.again' })}
            data-testid="next-draw-again-enters"
            className="ml-auto"
            onClick={() => {
              matchUp.drawAgain()
            }}
          >
            <Dices aria-hidden="true" />
          </IconButton>
        ) : undefined
      }
    >
      {coming.map((change) =>
        change.wholeTeam ? (
          <TeamChip key={change.team.id} way="enters" team={change.team} count={change.in.length} />
        ) : (
          [
            ...change.in.map((playerId) => ({ playerId, waits: false })),
            ...change.queued.map((playerId) => ({ playerId, waits: true })),
          ].map(({ playerId, waits }) => (
            <span key={playerId} className="inline-flex max-w-full items-center gap-0.5">
              <PersonChip
                way="enters"
                squad={squad}
                playerId={playerId}
                waits={waits}
                testId={`next-in-${playerId}`}
                label={intl.formatMessage({ id: 'nextMatch.act.outside' })}
                onTap={
                  onAsk
                    ? () => {
                        matchUp.sendBack(playerId)
                      }
                    : undefined
                }
              />
              {/* Swap for a named other, keep in the team for good: what one tap cannot say. */}
              {onAsk && !waits && change.side !== undefined ? (
                <IconButton
                  label={intl.formatMessage(
                    { id: 'nextMatch.row.more' },
                    { name: nameOf(squad, playerId) },
                  )}
                  data-testid={`next-in-more-${playerId}`}
                  onClick={() => {
                    if (change.side !== undefined) {
                      onAsk({ kind: 'player', side: change.side, playerId })
                    }
                  }}
                >
                  <Ellipsis aria-hidden="true" />
                </IconButton>
              ) : null}
            </span>
          ))
        ),
      )}
      {onAsk
        ? places.map(({ side, count: open, sheet }) => (
            <button
              key={side}
              type="button"
              data-testid={`next-enters-owed-${side}`}
              onClick={() => {
                onAsk({ kind: 'place', side })
              }}
              className={cn(
                chip,
                ways.enters.edge,
                'border-dashed pl-3 text-text-muted hover:bg-surface-muted',
              )}
            >
              <Plus aria-hidden="true" className="size-4" />
              <FormattedMessage id="nextMatch.enters.owed" values={{ count: open }} />
              <span className="sr-only">
                <FormattedMessage
                  id="nextMatch.enters.owed.for"
                  values={{ team: teamName(sheet) }}
                />
              </span>
            </button>
          ))
        : null}
    </Row>
  )
}
