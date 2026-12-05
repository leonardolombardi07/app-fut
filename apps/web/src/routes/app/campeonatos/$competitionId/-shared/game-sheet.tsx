import {
  fullName,
  PostponeReason,
  abandonmentOf,
  clashesOf,
  matchEdits,
  planOf,
  scoreOf,
  slotsOf,
  stageOfMatch,
  suspendedIn,
  walkoverOf,
  type Court,
  type Match,
  type MatchPlan,
  type TeamId,
} from '@repo/domain'
import { CalendarX2, CloudLightning, Flag, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Menu, MenuGroup, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import {
  discardMatch,
  finishMatch,
  planGames,
  recordDecider,
  recordGoal,
  recordResult,
  recordWalkover,
  restoreGame,
  startMatch,
  teamPicture,
  undoLastEvent,
} from '@/lib/data'
import { ClashText } from '@/lib/competition/clash-text'
import { type Championship } from '@/lib/competition/use-championship'
import { usePlayers } from '@/lib/data'
import { AbandonPanel } from './abandon-panel'
import { GameHiring } from './game-hiring'
import { ScoreSides } from '../../../-shared/match/score-sides'
import { fromLocal, localDay, localTime } from '@/lib/local-time'
import { dot, scoreText, versus } from '@/lib/punctuation'
import { teamNameById, type TeamNamer, useTeamName } from '@/lib/team-label'

/**
 * Everything about one game, for an organizer: when and where, between whom,
 * postponing, W.O., the result, and taking it out or back. Each change applies
 * at once and can be undone; a field that cannot change says why.
 */
export function GameSheet({
  championship,
  matchId,
  courts,
  onClose,
}: {
  championship: Championship
  matchId: Match['id'] | undefined
  courts: readonly Court[]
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
      title={intl.formatMessage({ id: 'game.sheet' })}
      {...(match ? { description: describe(teamName, championship, match) } : {})}
      footer={match ? gameFooter(championship, match) : undefined}
    >
      {match ? <GameBody championship={championship} match={match} courts={courts} /> : null}
    </Sheet>
  )
}

function describe(teamName: TeamNamer, championship: Championship, match: Match): string {
  const home = teamNameById(teamName, championship.teams, match.homeTeamId)
  const away = teamNameById(teamName, championship.teams, match.awayTeamId)
  return `${home} ${versus} ${away}`
}

function GameBody({
  championship,
  match,
  courts,
}: {
  championship: Championship
  match: Match
  courts: readonly Court[]
}) {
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
  const [day, setDay] = useState(() =>
    match.scheduledAt ? localDay(new Date(match.scheduledAt)) : '',
  )
  const [time, setTime] = useState(() =>
    match.scheduledAt ? localTime(new Date(match.scheduledAt)) : '',
  )
  const [quick, setQuick] = useState({ home: 0, away: 0 })
  const [saving, setSaving] = useState(false)

  const clashes =
    clashesOf(slotsOf(championship.matches, competition.matchMinutes), competition).get(match.id) ??
    []

  /* The tie this game decides, when it is a knockout's last leg and level. */
  const tie = view.stages
    .flatMap((state) => [...state.bracket.flat(), ...state.lower.flat(), ...state.grandFinal])
    .find((row) => row.legs.at(-1)?.id === match.id)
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
  const needsDecider = tie?.aggregate !== undefined && tie.winner === undefined

  function change(
    after: Partial<MatchPlan>,
    label:
      | 'change.game.moved'
      | 'change.game.postponed'
      | 'change.game.repaired'
      | 'change.game.referee',
  ) {
    void planGames({
      competitionId: competition.id,
      plans: [{ matchId: match.id, after: { ...plan, ...after } }],
      label: { id: label, values: { game: describe(teamName, championship, match) } },
      announce: label === 'change.game.postponed',
    })
  }

  function schedule(nextDay: string, nextTime: string): void {
    const at = fromLocal(nextDay, nextTime)
    if (at) change({ scheduledAt: at, postponed: null }, 'change.game.moved')
  }

  async function quickResult(): Promise<void> {
    setSaving(true)
    await recordResult({ matchId: match.id, home: quick.home, away: quick.away })
    setSaving(false)
  }

  const teamOptions = competition.teams.map((team) => ({ value: team.id, label: teamName(team) }))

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
        <span className="min-w-0 flex-1 truncate text-right font-semibold">{homeName}</span>
        <span className="font-display text-6xl leading-none tabular-nums">
          {result
            ? scoreText(result)
            : match.status === 'live'
              ? scoreText(scoreOf(match, log))
              : versus}
        </span>
        <span className="min-w-0 flex-1 truncate text-left font-semibold">{awayName}</span>
      </p>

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

      {/* When and where */}
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="game.when" />
        </h3>
        {edits.has('schedule') ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <TextField
              type="date"
              label={intl.formatMessage({ id: 'game.day' })}
              value={day}
              data-testid="game-day"
              onChange={(event) => {
                setDay(event.target.value)
                schedule(event.target.value, time || '20:00')
              }}
            />
            <TextField
              type="time"
              label={intl.formatMessage({ id: 'game.time' })}
              value={time}
              step={300}
              data-testid="game-time"
              onChange={(event) => {
                setTime(event.target.value)
              }}
              onBlur={() => {
                if (day && time) schedule(day, time)
              }}
            />
            <Combobox
              label={intl.formatMessage({ id: 'game.court' })}
              value={plan.courtId ?? ''}
              data-testid="game-court"
              options={[
                { value: '', label: intl.formatMessage({ id: 'game.court.none' }) },
                ...courts.map((court) => ({ value: court.id, label: court.name })),
              ]}
              onValueChange={(next) => {
                const court = courts.find((row) => row.id === next)
                change({ courtId: court?.id ?? null }, 'change.game.moved')
              }}
            />
            {competition.referees.length > 0 ? (
              <Combobox
                label={intl.formatMessage({ id: 'game.referee' })}
                value={plan.refereeId ?? ''}
                data-testid="game-referee"
                options={[
                  { value: '', label: intl.formatMessage({ id: 'game.referee.none' }) },
                  ...competition.referees.map((referee) => ({
                    value: referee.id,
                    label: referee.name,
                  })),
                ]}
                onValueChange={(next) => {
                  const referee = competition.referees.find((row) => row.id === next)
                  change({ refereeId: referee?.id ?? null }, 'change.game.referee')
                }}
              />
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-text-muted">
            <FormattedMessage id={played ? 'game.locked.played' : 'game.locked.over'} />
          </p>
        )}
        {plan.postponed !== null ? (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-warning">
            <CalendarX2 aria-hidden="true" className="size-4" />
            <FormattedMessage id="game.postponed" values={{ reason: plan.postponed }} />
          </p>
        ) : null}
        {clashes.length > 0 ? (
          <ul
            className="flex flex-col gap-1 rounded-xl border border-danger p-3 text-sm"
            data-testid="game-clashes"
          >
            {clashes.map((clash, index) => (
              <li key={index}>
                <ClashText clash={clash} competition={competition} />
              </li>
            ))}
          </ul>
        ) : null}
        {edits.has('schedule') ? (
          <Menu
            align="start"
            trigger={
              <Button variant="secondary" size="sm" data-testid="game-postpone">
                <CalendarX2 aria-hidden="true" className="size-4" />
                <FormattedMessage id="game.postpone" />
              </Button>
            }
          >
            <MenuGroup heading={<FormattedMessage id="game.postpone.why" />}>
              {PostponeReason.options.map((reason) => (
                <MenuItem
                  key={reason}
                  testId={`postpone-${reason}`}
                  onSelect={() => {
                    setDay('')
                    setTime('')
                    change({ scheduledAt: null, postponed: reason }, 'change.game.postponed')
                  }}
                >
                  <FormattedMessage id={`postpone.${reason}`} />
                </MenuItem>
              ))}
            </MenuGroup>
          </Menu>
        ) : null}
      </section>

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
                if (id && id !== match.awayTeamId)
                  change({ homeTeamId: id }, 'change.game.repaired')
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
                if (id && id !== match.homeTeamId)
                  change({ awayTeamId: id }, 'change.game.repaired')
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
                change({ round }, 'change.game.repaired')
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
          {match.status === 'live' ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {[home, away].map((team) =>
                  team ? (
                    <Button
                      key={team.id}
                      variant="secondary"
                      size="court"
                      data-testid={`sheet-goal-${team.id}`}
                      onClick={() => {
                        void recordGoal({ matchId: match.id, teamId: team.id })
                      }}
                    >
                      <FormattedMessage
                        id="competition.match.goal"
                        values={{ team: teamName(team) }}
                      />
                    </Button>
                  ) : null,
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  onClick={() => {
                    undoLastEvent({ matchId: match.id })
                  }}
                >
                  <FormattedMessage id="competition.match.undo" />
                </Button>
                <Button
                  className="ml-auto"
                  data-testid="sheet-finish"
                  onClick={() => {
                    void finishMatch({ matchId: match.id })
                  }}
                >
                  <FormattedMessage id="competition.match.finish" />
                </Button>
              </div>
            </>
          ) : null}
          {match.status === 'scheduled' && !played ? (
            <div className="flex flex-col gap-3">
              {/* The same two counters as a pelada's match entered afterwards. */}
              <ScoreSides
                label={intl.formatMessage({ id: 'game.result' })}
                home={{
                  name: homeName,
                  colours: home?.colours,
                  picture: home === undefined ? undefined : teamPicture(home),
                  value: quick.home,
                  min: 0,
                  max: 30,
                  decreaseLabel: intl.formatMessage({ id: 'game.goal.less' }, { team: homeName }),
                  increaseLabel: intl.formatMessage({ id: 'game.goal.more' }, { team: homeName }),
                  testId: 'quick-home',
                }}
                away={{
                  name: awayName,
                  colours: away?.colours,
                  picture: away === undefined ? undefined : teamPicture(away),
                  value: quick.away,
                  min: 0,
                  max: 30,
                  decreaseLabel: intl.formatMessage({ id: 'game.goal.less' }, { team: awayName }),
                  increaseLabel: intl.formatMessage({ id: 'game.goal.more' }, { team: awayName }),
                  testId: 'quick-away',
                }}
                onChange={(side, value) => {
                  setQuick({ ...quick, [side]: value })
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  pending={saving}
                  data-testid="quick-result"
                  onClick={() => {
                    void quickResult()
                  }}
                >
                  <FormattedMessage id="game.quickResult" />
                </Button>
                <Button
                  variant="secondary"
                  data-testid="sheet-start"
                  onClick={() => {
                    void startMatch({ matchId: match.id })
                  }}
                >
                  <FormattedMessage id="competition.match.start" />
                </Button>
              </div>
            </div>
          ) : null}
          {needsDecider && tie.home && tie.away ? (
            <div
              className="flex flex-col gap-2 rounded-2xl border border-border p-3"
              data-testid="game-decider"
            >
              <p className="font-semibold">
                <FormattedMessage id="competition.decider.title" />
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[tie.home, tie.away].map((teamId: TeamId) => (
                  <Button
                    key={teamId}
                    variant="secondary"
                    data-testid={`decider-${teamId}`}
                    onClick={() => {
                      void recordDecider({ matchId: match.id, teamId })
                    }}
                  >
                    {teamNameById(teamName, teams, teamId)}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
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
 * the sheet where it is found. A discarded game stays listed as such and the
 * change history undoes it, so it does not ask first. Nothing to do, no footer.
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
