import {
  awardVote,
  awardVoteDays,
  awardVoting,
  bestOf,
  bestOfWinner,
  competitionAwards,
  displayName,
  type ChampionshipNumbers,
  type CompetitionAward,
  type Phase,
  type PlayerId,
  type TeamId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Lock, Trophy } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { StageCard } from '@/components/ui/card'
import {
  closeCompetitionVote,
  submitCompetitionBallot,
  useCompetitionPolls,
  useNow,
  usePlayers,
  useViewer,
} from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { dot } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { BestOfCard } from '../../../-shared/best-of/best-of-card'
import { ConfirmDelete } from '../../../-shared/confirm-delete'
import { PlayerLink } from '../../../-shared/player-peek'
import { Section } from '../../../-shared/screen'
import { TeamLink } from '../-shared/team-link'
import { TeamMark } from '../-shared/team-mark'

const awardWords: Record<CompetitionAward, { title: MessageKey; ballot: MessageKey }> = {
  bestPlayer: {
    title: 'championship.award.bestPlayer.title',
    ballot: 'championship.award.bestPlayer.ballot',
  },
  bestKeeper: {
    title: 'championship.award.bestKeeper.title',
    ballot: 'championship.award.bestKeeper.ballot',
  },
}

/** One line of the resenha's card: what it is, and who or how much. */
function Fact({
  label,
  testId,
  children,
}: {
  label: ReactNode
  testId: string
  children: ReactNode
}) {
  return (
    /* A long label and a long list share a line where they fit, else the list goes under. */
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2" data-testid={testId}>
      <dt className="text-sm text-on-stage-muted">{label}</dt>
      <dd className="ml-auto min-w-0 text-right font-semibold">{children}</dd>
    </div>
  )
}

/** Those level on the most of something, and how many: nobody when the most is nothing. */
function leaders<Row>(
  rows: readonly Row[],
  value: (row: Row) => number,
): { rows: Row[]; value: number } | undefined {
  const most = Math.max(0, ...rows.map(value))
  return most === 0 ? undefined : { rows: rows.filter((row) => value(row) === most), value: most }
}

/**
 * The championship's resenha (C16.22), in the celebration register: how it
 * went by its numbers (the champion and the podium, the top scorer, the best
 * attack and defence) and the vote for its awards, the pelada's ranked ballot
 * about the whole championship. Voting opens when the championship ends;
 * until then each award says so. It closes by itself after `awardVoteDays`,
 * or when an organizer closes it (asked first: nothing reopens it); closed,
 * the card names who won each award and nobody votes.
 */
export function Resenha({
  championship,
  phases,
  numbers,
  manages,
}: {
  championship: Championship
  phases: readonly Phase[]
  numbers: ChampionshipNumbers
  manages: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const viewer = useViewer()
  const players = usePlayers()
  const { competition, matches, events, view, teams, scorers } = championship
  const polls = useCompetitionPolls(competition.id)
  const now = useNow()
  const [closing, setClosing] = useState(false)
  const voting = useMemo(
    () =>
      awardVoting({
        competition,
        matches,
        eventsByMatch: events,
        positionOf: (playerId) => players.get(playerId)?.position,
      }),
    [competition, matches, events, players],
  )
  /* The clock is read apart, so a tick does not walk every game again. */
  const vote = awardVote(competition, now)
  /* Who each award crowned: a level top, or no ballot, crowns nobody. */
  const crowned = useMemo(
    () =>
      competitionAwards.map((award) => ({
        award,
        winner: bestOfWinner(
          bestOf(polls.find((row) => row.award === award)?.ballots ?? []).standings,
        ),
      })),
    [polls],
  )

  const champion = view.champion
  const placing = phases.at(-1)?.placing ?? []
  const topScorers = leaders(scorers, (row) => row.goals)
  const topAssists = leaders(scorers, (row) => row.assists)
  const played = numbers.teams.filter((row) => row.played > 0)
  const bestAttack = leaders(played, (row) => row.goalsFor)
  const fewest = Math.min(...played.map((row) => row.goalsAgainst))
  const bestDefence = played.filter((row) => row.goalsAgainst === fewest)

  function team(teamId: TeamId): ReactNode {
    return (
      <TeamLink
        key={teamId}
        competition={competition}
        teamId={teamId}
        className="inline-flex min-w-0 items-center gap-2 focus-visible:outline-volt"
      >
        <TeamMark team={teams.get(teamId)} />
        {teamNameById(teamName, teams, teamId)}
      </TeamLink>
    )
  }
  function names(playerIds: readonly PlayerId[]): ReactNode {
    return intl.formatList(
      playerIds.map((playerId) => {
        const player = players.get(playerId)
        return (
          <PlayerLink
            key={playerId}
            playerId={playerId}
            className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-volt"
          >
            {player === undefined ? playerId : displayName(player)}
          </PlayerLink>
        )
      }),
      { type: 'conjunction' },
    )
  }
  function teamsOf(teamIds: readonly TeamId[]): ReactNode {
    return <span className="flex flex-wrap justify-end gap-x-3">{teamIds.map(team)}</span>
  }

  const headline =
    champion !== undefined
      ? intl.formatMessage(
          { id: 'competition.champion' },
          { team: teamNameById(teamName, teams, champion) },
        )
      : numbers.games > 0
        ? intl.formatMessage({ id: 'championship.recap.running' })
        : intl.formatMessage({ id: 'championship.recap.ahead' })

  return (
    <Section
      title={intl.formatMessage({ id: 'championship.recap.title' })}
      help={intl.formatMessage({ id: 'championship.recap.help' }, { days: awardVoteDays })}
    >
      <div
        className="grid grid-cols-1 items-start gap-6 @3xl/hub:grid-cols-2 @6xl/hub:grid-cols-3"
        data-testid="championship-recap"
      >
        <StageCard data-testid="championship-recap-card">
          <p className="font-teletext text-lg tracking-widest text-volt uppercase">
            <FormattedMessage id="championship.recap.kicker" values={{ name: competition.name }} />
          </p>
          <h3 className="mt-1 flex items-center gap-3 font-stencil text-5xl leading-none uppercase">
            {champion === undefined ? null : (
              <Trophy aria-hidden="true" className="size-9 shrink-0 text-volt" />
            )}
            {headline}
          </h3>
          {numbers.games === 0 ? (
            <p className="mt-4 text-sm text-on-stage-muted">
              <FormattedMessage id="championship.recap.nothing" />
            </p>
          ) : (
            <dl className="mt-4 divide-y divide-stage-line border-t border-stage-line">
              {champion !== undefined && placing[1] !== undefined ? (
                <Fact
                  label={<FormattedMessage id="championship.recap.runnerUp" />}
                  testId="recap-runner-up"
                >
                  {team(placing[1])}
                </Fact>
              ) : null}
              {champion !== undefined && placing[2] !== undefined ? (
                <Fact
                  label={<FormattedMessage id="championship.recap.third" />}
                  testId="recap-third"
                >
                  {team(placing[2])}
                </Fact>
              ) : null}
              {topScorers ? (
                <Fact
                  label={<FormattedMessage id="championship.recap.topScorer" />}
                  testId="recap-top-scorer"
                >
                  {names(topScorers.rows.map((row) => row.playerId))}
                  {dot}
                  <FormattedMessage
                    id="championship.recap.goals"
                    values={{ count: topScorers.value }}
                  />
                </Fact>
              ) : null}
              {topAssists ? (
                <Fact
                  label={<FormattedMessage id="championship.recap.topAssists" />}
                  testId="recap-top-assists"
                >
                  {names(topAssists.rows.map((row) => row.playerId))}
                  {dot}
                  <FormattedMessage
                    id="championship.recap.assists"
                    values={{ count: topAssists.value }}
                  />
                </Fact>
              ) : null}
              {bestAttack ? (
                <Fact
                  label={<FormattedMessage id="championship.recap.bestAttack" />}
                  testId="recap-best-attack"
                >
                  {teamsOf(bestAttack.rows.map((row) => row.teamId))}
                  <FormattedMessage
                    id="championship.recap.goals"
                    values={{ count: bestAttack.value }}
                  />
                </Fact>
              ) : null}
              {bestDefence.length > 0 ? (
                <Fact
                  label={<FormattedMessage id="championship.recap.bestDefence" />}
                  testId="recap-best-defence"
                >
                  {teamsOf(bestDefence.map((row) => row.teamId))}
                  <FormattedMessage id="championship.recap.conceded" values={{ count: fewest }} />
                </Fact>
              ) : null}
              {vote.kind === 'closed'
                ? crowned.map(({ award, winner }) => (
                    <Fact
                      key={award}
                      label={<FormattedMessage id={awardWords[award].title} />}
                      testId={`recap-${award}`}
                    >
                      {winner === null ? (
                        <span className="font-normal text-on-stage-muted">
                          <FormattedMessage id="championship.award.level" />
                        </span>
                      ) : (
                        <span className="text-volt">{names([winner])}</span>
                      )}
                    </Fact>
                  ))
                : null}
              <Fact label={<FormattedMessage id="championship.recap.games" />} testId="recap-games">
                {intl.formatNumber(numbers.games)}
              </Fact>
              {numbers.goalsPerGame === null ? null : (
                <Fact
                  label={<FormattedMessage id="championship.recap.goalsPerGame" />}
                  testId="recap-goals-per-game"
                >
                  {intl.formatNumber(numbers.goalsPerGame, { maximumFractionDigits: 1 })}
                </Fact>
              )}
            </dl>
          )}
          {vote.kind === 'open' ? (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-stage-line pt-3">
              <p
                className="min-w-0 flex-1 text-sm text-on-stage-muted"
                data-testid="award-vote-until"
              >
                {vote.closesAt === undefined ? (
                  <FormattedMessage id="championship.award.open" />
                ) : (
                  <FormattedMessage
                    id="championship.award.openUntil"
                    values={{
                      date: intl.formatDate(vote.closesAt, {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: competition.timeZone,
                      }),
                    }}
                  />
                )}
              </p>
              {manages ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stage-line px-4 text-sm font-semibold text-on-stage hover:border-volt focus-visible:outline-2 focus-visible:outline-volt"
                  data-testid="award-vote-close"
                  onClick={() => {
                    setClosing(true)
                  }}
                >
                  <Lock aria-hidden="true" className="size-4" />
                  <FormattedMessage id="championship.award.close" />
                </button>
              ) : null}
            </div>
          ) : null}
        </StageCard>
        {competitionAwards.map((award) => {
          const poll = polls.find((row) => row.award === award)
          return (
            <BestOfCard
              key={award}
              testId={`award-${award}`}
              words={{
                title: <FormattedMessage id={awardWords[award].title} />,
                ballot: intl.formatMessage({ id: awardWords[award].ballot }),
                cannot: <FormattedMessage id="championship.award.cannot" />,
                ...(vote.kind === 'waiting'
                  ? { waiting: <FormattedMessage id="championship.award.waiting" /> }
                  : {}),
                open: <FormattedMessage id="championship.award.ranking" />,
              }}
              poll={poll}
              closed={vote.kind === 'closed'}
              candidates={voting.candidates[award]}
              players={players}
              viewerId={viewer.playerId}
              /* Organizers rank whether or not they played; a player, a championship they played in. */
              mayVote={manages || voting.played.has(viewer.playerId)}
              onSubmit={(ranking) =>
                submitCompetitionBallot({ competitionId: competition.id, award, ranking })
              }
            />
          )
        })}
      </div>
      <ConfirmDelete
        open={closing}
        onOpenChange={setClosing}
        title={intl.formatMessage({ id: 'championship.award.close.title' })}
        description={intl.formatMessage({ id: 'championship.award.close.description' })}
        confirm={intl.formatMessage({ id: 'championship.award.close' })}
        testId="award-vote-close-dialog"
        onConfirm={() => closeCompetitionVote({ competitionId: competition.id })}
      />
    </Section>
  )
}
