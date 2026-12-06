import {
  fullName,
  abandonmentOf,
  matchEdits,
  planOf,
  scoreOf,
  stageOfMatch,
  suspendedIn,
  walkoverOf,
  type Match,
  type MatchPlan,
} from '@repo/domain'
import { CloudLightning, Flag, RotateCcw, Trash2 } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { discardMatch, planGames, recordWalkover, restoreGame } from '@/lib/data'
import { tieSettledBy } from '@/lib/competition/tie-of'
import { gameResultOf, ResultNote } from '@/lib/match-result'
import { type Championship } from '@/lib/competition/use-championship'
import { usePlayers } from '@/lib/data'
import { AbandonPanel } from './abandon-panel'
import { Decider } from './decider'
import { TeamMark } from './team-mark'
import { GameHiring } from './game-hiring'
import { dot, scoreText, versus } from '@/lib/punctuation'
import { teamNameById, type TeamNamer, useTeamName } from '@/lib/team-label'

/**
 * Editing one game, for an organizer: between whom, W.O., a stop, what decides
 * a level tie, and taking it out or back. Each change applies at once. Its day
 * and place are scheduled in their own sheet (`ScheduleSheet`) and the game is
 * started on its page (C14.14): neither is here.
 */
export function GameSheet({
  championship,
  matchId,
  onClose,
}: {
  championship: Championship
  matchId: Match['id'] | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const match = championship.matches.find((row) => row.id === matchId)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={match !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      size="wide"
      title={intl.formatMessage({ id: 'game.edit' })}
      {...(match ? { description: describe(teamName, championship, match) } : {})}
      footer={match ? gameFooter(championship, match) : undefined}
    >
      {match ? <GameBody championship={championship} match={match} /> : null}
    </Sheet>
  )
}

function describe(teamName: TeamNamer, championship: Championship, match: Match): string {
  const home = teamNameById(teamName, championship.teams, match.homeTeamId)
  const away = teamNameById(teamName, championship.teams, match.awayTeamId)
  return `${home} ${versus} ${away}`
}

function GameBody({ championship, match }: { championship: Championship; match: Match }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { competition, teams, events, view } = championship
  const log = events.get(match.id) ?? []
  const played = championship.played(match)
  const edits = matchEdits(competition, match, played)
  const plan = planOf(match)
  const stage = stageOfMatch(competition, match)
  const home = teams.get(match.homeTeamId)
  const away = teams.get(match.awayTeamId)
  const homeName = home === undefined ? '' : teamName(home)
  const awayName = away === undefined ? '' : teamName(away)
  const outcome = view.outcomes.get(match.id)
  const result = outcome === 'annulled' ? undefined : outcome
  const abandoned = abandonmentOf(log)
  const stoppedAt = log
    .flatMap((event) => (event.type === 'abandoned' && event.minute ? [event.minute] : []))
    .at(-1)
  const players = usePlayers()
  const suspended =
    match.status === 'scheduled'
      ? suspendedIn(championship.suspensions, championship.matches, events, match).map(
          (row) => fullName(players.get(row.playerId)) ?? '',
        )
      : []
  /* A game that started can stop before its end; a decided one can be decided again. */
  const mayAbandon =
    competition.status !== 'finished' &&
    match.status !== 'discarded' &&
    walkoverOf(log) === undefined &&
    (match.status === 'live' || match.status === 'finished' || abandoned !== undefined)

  function change(after: Partial<MatchPlan>) {
    void planGames({
      competitionId: competition.id,
      plans: [{ matchId: match.id, after: { ...plan, ...after } }],
    })
  }

  const teamOptions = competition.teams.map((team) => ({
    value: team.id,
    label: teamName(team),
    media: <TeamMark team={team} />,
  }))

  return (
    <div className="flex flex-col gap-5" data-testid="game-sheet">
      <div className="flex items-center gap-2 text-sm text-text-muted">
        {stage ? <span>{stage.name}</span> : null}
        {match.context.kind === 'competition' ? (
          <span>
            {dot}
            <FormattedMessage id="competition.round" values={{ round: match.context.round }} />
          </span>
        ) : null}
        <span className="ml-auto flex gap-1">
          {match.status === 'live' ? (
            <Badge tone="positive">
              <FormattedMessage id="competition.match.live" />
            </Badge>
          ) : null}
          {result?.absent ? (
            <Badge tone="warning">
              <FormattedMessage id="game.walkover" />
            </Badge>
          ) : null}
          {match.status === 'discarded' ? (
            <Badge>
              <FormattedMessage id="game.discarded" />
            </Badge>
          ) : null}
          {abandoned ? (
            <Badge tone="warning">
              <FormattedMessage id="game.abandoned.short" />
            </Badge>
          ) : null}
        </span>
      </div>

      <p className="flex items-center justify-center gap-4 text-center" data-testid="game-score">
        <span className="flex min-w-0 flex-1 items-center justify-end gap-2 font-semibold">
          <span className="truncate">{homeName}</span>
          <TeamMark team={home} />
        </span>
        <span className="font-display text-6xl leading-none tabular-nums">
          {result
            ? scoreText(result)
            : match.status === 'live'
              ? scoreText(scoreOf(match, log))
              : versus}
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
          <TeamMark team={away} />
          <span className="truncate">{awayName}</span>
        </span>
      </p>
      {result && result.absent === undefined ? (
        <ResultNote
          result={gameResultOf(match, log, tieSettledBy(view, match.id))}
          names={{ home: homeName, away: awayName }}
          tie={tieSettledBy(view, match.id)}
          className="-mt-2 text-center"
        />
      ) : null}

      {outcome === 'annulled' ? (
        <p role="status" className="rounded-xl bg-surface-muted p-3 text-sm">
          <FormattedMessage id="game.annulled.why" />
        </p>
      ) : null}
      {abandoned ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl bg-surface-muted p-3 text-sm"
          data-testid="game-abandoned"
        >
          <CloudLightning aria-hidden="true" className="size-4 shrink-0" />
          <FormattedMessage
            id="game.abandoned"
            values={{
              decision: abandoned,
              minute: stoppedAt === undefined ? 'unknown' : String(stoppedAt),
            }}
          />
        </p>
      ) : null}
      {suspended.length > 0 ? (
        <p
          role="status"
          className="rounded-xl border border-warning p-3 text-sm"
          data-testid="game-suspended"
        >
          <FormattedMessage
            id="game.suspended"
            values={{ players: intl.formatList(suspended, { type: 'conjunction' }) }}
          />
        </p>
      ) : null}

      <GameHiring competition={competition} match={match} />

      {/* Who plays */}
      {edits.has('pairing') ? (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="game.pairing" />
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Combobox
              label={intl.formatMessage({ id: 'game.home' })}
              required
              value={match.homeTeamId}
              data-testid="game-home"
              options={teamOptions}
              onValueChange={(next) => {
                const id = competition.teams.find((team) => team.id === next)?.id
                if (id && id !== match.awayTeamId) change({ homeTeamId: id })
              }}
            />
            <Combobox
              label={intl.formatMessage({ id: 'game.away' })}
              required
              value={match.awayTeamId}
              data-testid="game-away"
              options={teamOptions}
              onValueChange={(next) => {
                const id = competition.teams.find((team) => team.id === next)?.id
                if (id && id !== match.homeTeamId) change({ awayTeamId: id })
              }}
            />
            <Stepper
              label={intl.formatMessage({ id: 'game.round' })}
              required
              decreaseLabel={intl.formatMessage({ id: 'game.round.less' })}
              increaseLabel={intl.formatMessage({ id: 'game.round.more' })}
              min={1}
              max={99}
              value={plan.round}
              onValueChange={(round) => {
                change({ round })
              }}
            />
          </div>
        </section>
      ) : null}

      {/* The result */}
      {match.status === 'discarded' || outcome === 'annulled' ? null : (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="game.result" />
          </h3>
          <Decider championship={championship} match={match} />
          {mayAbandon ? (
            <AbandonPanel match={match} home={homeName} away={awayName} decided={abandoned} />
          ) : null}
          {edits.has('walkover') ? (
            <Menu
              align="start"
              trigger={
                <Button variant="ghost" size="sm" data-testid="game-walkover">
                  <Flag aria-hidden="true" className="size-4" />
                  <FormattedMessage id="game.walkover.record" />
                </Button>
              }
            >
              <MenuGroup heading={<FormattedMessage id="game.walkover.who" />}>
                {(['home', 'away', 'both'] as const).map((absent) => (
                  <MenuItem
                    key={absent}
                    testId={`walkover-${absent}`}
                    onSelect={() => {
                      void recordWalkover({ matchId: match.id, absent })
                    }}
                  >
                    <FormattedMessage
                      id={`game.walkover.${absent}`}
                      values={{ team: absent === 'away' ? awayName : homeName }}
                    />
                  </MenuItem>
                ))}
              </MenuGroup>
            </Menu>
          ) : null}
        </section>
      )}
    </div>
  )
}

/**
 * Taking a game out of the championship, or back in, in words at the foot of
 * the sheet where it is found. A discarded game stays listed as such, with
 * the way back in its place, so it does not ask first. Nothing to do, no footer.
 */
function gameFooter(championship: Championship, match: Match): ReactNode {
  const edits = matchEdits(championship.competition, match, championship.played(match))
  if (!edits.has('discard') && !edits.has('restore')) return undefined
  return (
    <div className="flex sm:justify-end">
      {edits.has('discard') ? (
        <Button
          variant="danger"
          className="w-full sm:w-auto"
          data-testid="game-discard"
          onClick={() => {
            void discardMatch({ matchId: match.id })
          }}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          <FormattedMessage id="game.discard" />
        </Button>
      ) : (
        <Button
          variant="secondary"
          className="w-full sm:w-auto"
          data-testid="game-restore"
          onClick={() => {
            void restoreGame({ matchId: match.id })
          }}
        >
          <RotateCcw aria-hidden="true" className="size-4" />
          <FormattedMessage id="game.restore" />
        </Button>
      )}
    </div>
  )
}
