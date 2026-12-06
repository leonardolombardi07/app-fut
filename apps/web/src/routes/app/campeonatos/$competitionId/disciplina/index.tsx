import {
  type PlayerId,
  displayName,
  effectiveEvents,
  playedWhileSuspended,
  suspendedIn,
  teamRoster,
  type Suspension,
  type TeamId,
} from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Gavel } from 'lucide-react'
import { useState, useId } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { TextArea } from '@/components/ui/field'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { issueRuling, usePlayers } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { dot, versus } from '@/lib/punctuation'
import { PlayerAvatar } from '../../../-shared/player-avatar'
import { PlayerLink } from '../../../-shared/player-peek'
import { Section } from '../../../-shared/screen'
import { ChampionshipScreen } from '../-shared/championship-screen'
import { TeamMark } from '../-shared/team-mark'
import { TeamLink, teamLinkClass } from '../-shared/team-link'
import { pageHead } from '@/lib/head'
import { teamNameById, useTeamName } from '@/lib/team-label'

export const Route = createFileRoute('/app/campeonatos/$competitionId/disciplina/')({
  head: () => pageHead({ title: 'meta.competition.discipline.title' }),
  component: DisciplineScreen,
})

function DisciplineScreen() {
  const { competitionId } = Route.useParams()
  return (
    <ChampionshipScreen competitionId={competitionId} area="discipline">
      {(championship, manages) => <Discipline championship={championship} manages={manages} />}
    </ChampionshipScreen>
  )
}

type Adjusting = { teamId: TeamId | undefined; playerId: PlayerId | undefined }

/**
 * Who sits out and why, derived from the cards and the rulings: the rule,
 * each suspension with the game it covers, and warnings when a suspended
 * player appears in a lineup. Base register only: this is about conduct.
 */
function Discipline({ championship, manages }: { championship: Championship; manages: boolean }) {
  const teamName = useTeamName()
  const intl = useIntl()
  const players = usePlayers()
  const { competition, suspensions, matches, events, teams } = championship
  const [adjusting, setAdjusting] = useState<Adjusting>()
  const open = suspensions.filter((row) => row.remaining > 0)
  const served = suspensions.filter((row) => row.remaining <= 0 && row.games > 0)
  const warnings = playedWhileSuspended(suspensions, matches, events)

  function name(playerId: PlayerId): string {
    const player = players.get(playerId)
    return player ? displayName(player) : ''
  }
  function gameName(matchId: string): string {
    const match = matches.find((row) => row.id === matchId)
    if (!match) return ''
    return `${teamNameById(teamName, teams, match.homeTeamId)} ${versus} ${teamNameById(teamName, teams, match.awayTeamId)}`
  }
  /** The next game a suspension keeps the player out of. */
  function nextGame(row: Suspension): string | undefined {
    const ahead = matches.find(
      (match) =>
        match.status === 'scheduled' && suspendedIn([row], matches, events, match).length > 0,
    )
    return ahead ? gameName(ahead.id) : undefined
  }
  /** A game named in a line, leading to its page. */
  function gameLink(matchId: string) {
    const match = matches.find((row) => row.id === matchId)
    if (!match) return null
    return (
      <Link
        to="/app/campeonatos/$competitionId/jogos/$matchId"
        params={{ competitionId: competition.id, matchId: match.id }}
        className={teamLinkClass}
      >
        {gameName(match.id)}
      </Link>
    )
  }
  /** A player's face and name, opening them beside the screen. */
  function playerLine(playerId: PlayerId, stretched: boolean) {
    const player = players.get(playerId)
    return (
      <span className="flex min-w-0 items-center gap-2">
        {player ? <PlayerAvatar player={player} size="sm" zoomable={!stretched} /> : null}
        <PlayerLink
          playerId={playerId}
          className={
            stretched
              ? 'truncate font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-action'
              : `truncate font-semibold ${teamLinkClass}`
          }
        >
          {name(playerId)}
        </PlayerLink>
      </span>
    )
  }

  const cards = new Map<
    string,
    { playerId: PlayerId; teamId: TeamId; yellows: number; reds: number }
  >()
  for (const match of matches) {
    if (match.status === 'discarded') continue
    for (const event of effectiveEvents(events.get(match.id) ?? [])) {
      if (event.type !== 'card') continue
      const key = `${event.teamId}/${event.playerId}`
      const row = cards.get(key) ?? {
        playerId: event.playerId,
        teamId: event.teamId,
        yellows: 0,
        reds: 0,
      }
      if (event.card === 'red') row.reds += 1
      else row.yellows += 1
      cards.set(key, row)
    }
  }

  function suspensionRow(row: Suspension, index: number) {
    const next = nextGame(row)
    return (
      <li key={index} className="flex flex-wrap items-center gap-3 px-3 py-3">
        <span className="flex min-w-0 flex-1 flex-col">
          {playerLine(row.playerId, false)}
          <span className="flex flex-wrap items-center gap-x-1 text-sm text-text-muted">
            <TeamLink
              competition={competition}
              teamId={row.teamId}
              className="inline-flex min-h-8 items-center gap-1"
            >
              <TeamMark team={teams.get(row.teamId)} />
              {teamNameById(teamName, teams, row.teamId)}
            </TeamLink>
            {dot}
            <FormattedMessage id="discipline.reason" values={{ reason: row.reason }} />
            {row.matchId ? (
              <>
                {dot}
                {gameLink(row.matchId)}
              </>
            ) : null}
          </span>
          {next && row.remaining > 0 ? (
            <span className="text-sm">
              <FormattedMessage id="discipline.out" values={{ game: next }} />
            </span>
          ) : null}
          {row.served.length > 0 ? (
            <span className="text-sm text-text-muted">
              <FormattedMessage
                id="discipline.served"
                values={{ games: intl.formatList(row.served.map(gameName)) }}
              />
            </span>
          ) : null}
        </span>
        <Badge tone={row.remaining > 0 ? 'warning' : 'neutral'}>
          <FormattedMessage id="discipline.remaining" values={{ count: row.remaining }} />
        </Badge>
        {manages ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setAdjusting({ teamId: row.teamId, playerId: row.playerId })
            }}
          >
            <FormattedMessage id="discipline.adjust" />
          </Button>
        ) : null}
      </li>
    )
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-8">
        <Section title={intl.formatMessage({ id: 'discipline.rule' })}>
          <div
            className="flex flex-col gap-1 rounded-2xl border border-border p-4 text-sm"
            data-testid="discipline-rule"
          >
            <p>
              <FormattedMessage
                id="discipline.rule.yellows"
                values={{
                  count: competition.discipline.yellows,
                  games: competition.discipline.yellowGames,
                }}
              />
            </p>
            <p>
              <FormattedMessage
                id="discipline.rule.red"
                values={{ games: competition.discipline.redGames }}
              />
            </p>
            {manages ? (
              <Link
                to="/app/campeonatos/$competitionId/regras"
                params={{ competitionId: competition.id }}
                className="mt-2 self-start font-semibold underline"
              >
                <FormattedMessage id="discipline.rule.change" />
              </Link>
            ) : null}
          </div>
        </Section>

        {warnings.length > 0 ? (
          <Section title={intl.formatMessage({ id: 'discipline.warnings' })}>
            <ul
              className="flex flex-col gap-2 rounded-2xl border border-warning p-4 text-sm"
              role="status"
            >
              {warnings.map((row) => (
                <li key={`${row.matchId}/${row.playerId}`}>
                  {/* The whole line opens the game where it happened. */}
                  <Link
                    to="/app/campeonatos/$competitionId/jogos/$matchId"
                    params={{ competitionId: competition.id, matchId: row.matchId }}
                    className={`flex min-h-11 items-center ${teamLinkClass}`}
                  >
                    <FormattedMessage
                      id="discipline.warning"
                      values={{ player: name(row.playerId), game: gameName(row.matchId) }}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        <Section
          title={intl.formatMessage({ id: 'discipline.suspended' })}
          {...(manages
            ? {
                action: (
                  <Button
                    variant="secondary"
                    size="sm"
                    data-testid="discipline-add"
                    onClick={() => {
                      setAdjusting({ teamId: undefined, playerId: undefined })
                    }}
                  >
                    <Gavel aria-hidden="true" className="size-4" />
                    <FormattedMessage id="discipline.add" />
                  </Button>
                ),
              }
            : {})}
        >
          {open.length + served.length === 0 ? (
            <EmptyState title={intl.formatMessage({ id: 'discipline.suspended.none' })} />
          ) : (
            <ol
              className="divide-y divide-border rounded-2xl border border-border"
              data-testid="suspensions"
            >
              {[...open, ...served].map(suspensionRow)}
            </ol>
          )}
        </Section>
      </div>

      <Section title={intl.formatMessage({ id: 'discipline.cards' })}>
        {cards.size === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="discipline.cards.none" />
          </p>
        ) : (
          <ol
            className="divide-y divide-border rounded-2xl border border-border"
            data-testid="cards"
          >
            {[...cards.values()]
              .sort((a, b) => b.reds * 3 + b.yellows - (a.reds * 3 + a.yellows))
              .map((row) => (
                <li
                  key={`${row.teamId}/${row.playerId}`}
                  className="relative flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-surface-muted"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {playerLine(row.playerId, true)}
                    <TeamLink
                      competition={competition}
                      teamId={row.teamId}
                      className="relative flex min-w-0 items-center gap-1 self-start text-sm text-text-muted"
                    >
                      <TeamMark team={teams.get(row.teamId)} />
                      <span className="truncate">{teamNameById(teamName, teams, row.teamId)}</span>
                    </TeamLink>
                  </span>
                  <FormattedMessage
                    id="scorers.cards"
                    values={{ yellows: row.yellows, reds: row.reds }}
                  />
                </li>
              ))}
          </ol>
        )}
      </Section>

      {manages ? (
        <AdjustSheet
          championship={championship}
          adjusting={adjusting}
          onClose={() => {
            setAdjusting(undefined)
          }}
        />
      ) : null}
    </div>
  )
}

/** A suspension changed by a ruling: games added or taken off, with the reason. */
function AdjustSheet({
  championship,
  adjusting,
  onClose,
}: {
  championship: Championship
  adjusting: Adjusting | undefined
  onClose: () => void
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={adjusting !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={intl.formatMessage({ id: 'discipline.adjust.title' })}
      help={intl.formatMessage({ id: 'discipline.adjust.description' })}
    >
      {adjusting ? (
        <AdjustForm championship={championship} start={adjusting} onDone={onClose} />
      ) : null}
    </Sheet>
  )
}

function AdjustForm({
  championship,
  start,
  onDone,
}: {
  championship: Championship
  start: Adjusting
  onDone: () => void
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const formId = useId()
  const players = usePlayers()
  const { competition } = championship
  const [teamId, setTeamId] = useState(start.teamId ?? competition.teams[0]?.id)
  const team = competition.teams.find((row) => row.id === teamId)
  const roster = team ? teamRoster(team) : []
  const [playerId, setPlayerId] = useState(start.playerId ?? roster[0])
  const [games, setGames] = useState(start.playerId ? -1 : 1)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const ready =
    teamId !== undefined && playerId !== undefined && games !== 0 && reason.trim() !== ''
  return (
    <form
      noValidate
      id={formId}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready) return
        setSaving(true)
        void issueRuling({
          competitionId: competition.id,
          reason: reason.trim(),
          body: { kind: 'suspension', teamId, playerId, games },
        }).then((ok) => {
          setSaving(false)
          if (ok) onDone()
        })
      }}
    >
      <Combobox
        label={intl.formatMessage({ id: 'rules.team' })}
        required
        value={teamId}
        data-testid="adjust-team"
        options={competition.teams.map((row) => ({
          value: row.id,
          label: teamName(row),
          media: <TeamMark team={row} />,
        }))}
        onValueChange={(id) => {
          const next = competition.teams.find((row) => row.id === id)
          setTeamId(next?.id)
          setPlayerId(next ? teamRoster(next)[0] : undefined)
        }}
      />
      <Combobox
        label={intl.formatMessage({ id: 'discipline.player' })}
        required
        value={playerId}
        data-testid="adjust-player"
        options={roster.map((id) => {
          const player = players.get(id)
          return player
            ? {
                value: id,
                label: displayName(player),
                media: <PlayerAvatar player={player} size="sm" zoomable={false} />,
              }
            : { value: id, label: id }
        })}
        onValueChange={setPlayerId}
      />
      <Stepper
        label={intl.formatMessage({ id: 'discipline.games' })}
        required
        decreaseLabel={intl.formatMessage({ id: 'discipline.games.less' })}
        increaseLabel={intl.formatMessage({ id: 'discipline.games.more' })}
        min={-10}
        max={10}
        value={games}
        testId="adjust-games"
        onValueChange={setGames}
      />
      <TextArea
        label={intl.formatMessage({ id: 'ruling.reason' })}
        required
        value={reason}
        maxLength={280}
        data-testid="adjust-reason"
        onChange={(event) => {
          setReason(event.target.value)
        }}
      />
      <SheetFooter>
        <Button
          type="submit"
          form={formId}
          pending={saving}
          disabled={!ready}
          data-testid="adjust-confirm"
        >
          <FormattedMessage id="ruling.confirm" />
        </Button>
      </SheetFooter>
    </form>
  )
}
