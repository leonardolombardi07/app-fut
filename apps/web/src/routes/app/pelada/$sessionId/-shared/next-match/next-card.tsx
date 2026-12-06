import { holdsStart, type PreviewSide } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { versus } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'
import { ChangeRows } from './change-rows'
import { StartLabel } from './start-label'

/** A side of the next match as one name. */
export function NextSide({ side }: { side: PreviewSide }) {
  const teamName = useTeamName()
  if (side.kind === 'winner') {
    return (
      <span className="truncate text-text-muted">
        <FormattedMessage id="nextMatch.winner" />
      </span>
    )
  }
  const name = teamName(side.sheet)
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <TeamBadge
        colours={side.sheet.colours}
        picture={teamPicture(side.sheet)}
        name={name}
        size="sm"
      />
      <span className="truncate font-semibold">{name}</span>
    </span>
  )
}

/**
 * The next match in a few lines, where the day is run (design/day-teams.md
 * 2.2): its two sides, who leaves and who comes in, and two buttons. With
 * nothing owed, the start is the big one and the step is beside it: the
 * default path stays one tap. With something owed (who leaves by hand, a draw
 * nobody decided), the step is the big one, named by what it asks, and the
 * start waits under it.
 */
export function NextCard({
  matchUp,
  squad,
  onOpen,
  start,
}: {
  matchUp: MatchUp
  squad: Squad
  /** Opens the full-screen step. */
  onOpen: () => void
  /** Between matches: the whistle. Absent while a match is being played. */
  start?: { pending: boolean; onStart: () => void } | undefined
}) {
  const { shown, selected, needs } = matchUp
  const sameTeams = selected?.key === 'rematch'
  const owes = start !== undefined && needs.some(holdsStart)
  const undecided = needs.some((need) => need.kind === 'stays')
  const owed = needs.reduce((sum, need) => sum + (need.kind === 'leaves' ? need.count : 0), 0)
  return (
    <div
      className="flex min-w-0 flex-col gap-3 rounded-2xl border-2 border-border p-3"
      data-testid="next-card"
    >
      <p className="flex min-w-0 items-center gap-2 text-lg">
        <NextSide side={shown.home} />
        <span className="shrink-0 text-text-muted">{versus}</span>
        <NextSide side={shown.away} />
        {sameTeams ? (
          <span className="shrink-0 text-sm text-text-muted">
            <FormattedMessage id="nextMatch.sameTeams" />
          </span>
        ) : null}
      </p>
      <ChangeRows part="leaves" matchUp={matchUp} squad={squad} onAsk={undefined} />
      <ChangeRows part="enters" matchUp={matchUp} squad={squad} onAsk={undefined} />
      {owes ? (
        <Button size="court" fullWidth data-testid="next-step-open" onClick={onOpen}>
          {undecided ? (
            <FormattedMessage id="nextStep.stays.draw" />
          ) : owed > 0 ? (
            <FormattedMessage id="nextStep.open.leaves" values={{ count: owed }} />
          ) : (
            <FormattedMessage id="nextStep.open" />
          )}
        </Button>
      ) : null}
      {start === undefined ? null : (
        <Button
          size={owes ? 'base' : 'court'}
          variant={owes ? 'secondary' : 'primary'}
          fullWidth
          pending={start.pending}
          disabled={!matchUp.startable}
          data-testid="play-start"
          onClick={start.onStart}
        >
          <StartLabel matchUp={matchUp} start="play.start" />
        </Button>
      )}
      {owes ? null : (
        <Button variant="secondary" fullWidth data-testid="next-step-open" onClick={onOpen}>
          <FormattedMessage id="nextStep.open" />
        </Button>
      )}
    </div>
  )
}
