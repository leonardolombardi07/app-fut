import {
  type ChampionshipNumbers,
  type CompetitionId,
  type CompetitionTeam,
  type MatchId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/cn'
import { type Championship } from '@/lib/competition/use-championship'
import { scoreText, space, unknownValue, versus } from '@/lib/punctuation'
import { teamNameById, useTeamName } from '@/lib/team-label'
import { TeamMark } from '../-shared/team-mark'

type Target =
  | '/app/campeonatos/$competitionId/jogos'
  | '/app/campeonatos/$competitionId/artilharia'
  | '/app/campeonatos/$competitionId/disciplina'

type Tile = {
  key: string
  label: MessageKey
  value: string
  hint?: string
  /** The teams the hint names, whose badges lead it. */
  teams?: readonly (CompetitionTeam | undefined)[]
  to?: Target
  /** The one game the number is about: it opens that game's page. */
  game?: MatchId
}

const tileClass =
  'flex min-h-16 flex-col justify-start gap-0.5 rounded-xl px-2 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

/**
 * The championship so far in a few numbers, as the pelada shows its day:
 * games, goals, scorers, cards and the biggest win. Each number opens where
 * it is counted. Shown once a game has a score.
 */
export function NumbersCard({
  championship,
  numbers,
}: {
  championship: Championship
  numbers: ChampionshipNumbers
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const { competition, teams, matches } = championship
  /* The card keeps its place before any score: it says what will be here. */
  if (numbers.games === 0) {
    return (
      <Card className="flex flex-col gap-3" data-testid="championship-numbers">
        <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="championship.numbers.title" />
        </h2>
        <p className="text-sm text-text-muted">
          <FormattedMessage id="championship.numbers.none" />
        </p>
      </Card>
    )
  }
  const biggest = numbers.biggestWin
  const biggestMatch =
    biggest === undefined ? undefined : matches.find((match) => match.id === biggest.matchId)
  const tiles: Tile[] = [
    {
      key: 'games',
      label: 'championship.numbers.games',
      value: intl.formatNumber(numbers.games),
      to: '/app/campeonatos/$competitionId/jogos',
    },
    {
      key: 'goals',
      label: 'championship.numbers.goals',
      value: intl.formatNumber(numbers.goals),
      to: '/app/campeonatos/$competitionId/artilharia',
    },
    {
      key: 'goalsPerGame',
      label: 'championship.numbers.goalsPerGame',
      value:
        numbers.goalsPerGame === null
          ? unknownValue
          : intl.formatNumber(numbers.goalsPerGame, { maximumFractionDigits: 1 }),
    },
    {
      key: 'scorers',
      label: 'championship.numbers.scorers',
      value: intl.formatNumber(numbers.scorers),
      to: '/app/campeonatos/$competitionId/artilharia',
    },
    {
      key: 'involved',
      label: 'championship.numbers.involved',
      value: intl.formatNumber(numbers.involved),
    },
    {
      key: 'yellows',
      label: 'championship.numbers.yellows',
      value: intl.formatNumber(numbers.yellows),
      to: '/app/campeonatos/$competitionId/disciplina',
    },
    {
      key: 'reds',
      label: 'championship.numbers.reds',
      value: intl.formatNumber(numbers.reds),
      to: '/app/campeonatos/$competitionId/disciplina',
    },
    ...(biggest === undefined || biggestMatch === undefined
      ? []
      : [
          {
            key: 'biggestWin',
            label: 'championship.numbers.biggestWin',
            value: scoreText(biggest),
            hint: `${teamNameById(teamName, teams, biggestMatch.homeTeamId)}${space}${versus}${space}${teamNameById(teamName, teams, biggestMatch.awayTeamId)}`,
            teams: [teams.get(biggestMatch.homeTeamId), teams.get(biggestMatch.awayTeamId)],
            game: biggestMatch.id,
          } satisfies Tile,
        ]),
  ]

  return (
    <Card className="@container flex flex-col gap-3" data-testid="championship-numbers">
      <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="championship.numbers.title" />
      </h2>
      <ul className="grid grid-cols-2 gap-1 @sm:grid-cols-4 @3xl:grid-cols-8">
        {tiles.map((tile) => (
          <li key={tile.key}>
            <TileBody tile={tile} competitionId={competition.id} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

function TileBody({ tile, competitionId }: { tile: Tile; competitionId: CompetitionId }) {
  const content: ReactNode = (
    <>
      <span className="font-display text-3xl leading-none">{tile.value}</span>
      <span className="text-xs text-text-muted">
        <FormattedMessage id={tile.label} />
      </span>
      {tile.hint === undefined ? null : (
        <span className="flex min-w-0 items-center gap-1 text-xs text-text-muted">
          {tile.teams?.map((team, index) => (
            <TeamMark key={index} team={team} />
          ))}
          <span className="truncate">{tile.hint}</span>
        </span>
      )}
    </>
  )
  if (tile.game !== undefined) {
    return (
      <Link
        to="/app/campeonatos/$competitionId/jogos/$matchId"
        params={{ competitionId, matchId: tile.game }}
        data-testid={`numbers-${tile.key}`}
        className={cn(tileClass, 'hover:bg-surface-muted')}
      >
        {content}
      </Link>
    )
  }
  if (tile.to === undefined) {
    return (
      <div className={tileClass} data-testid={`numbers-${tile.key}`}>
        {content}
      </div>
    )
  }
  return (
    <Link
      to={tile.to}
      params={{ competitionId }}
      data-testid={`numbers-${tile.key}`}
      className={cn(tileClass, 'hover:bg-surface-muted')}
    >
      {content}
    </Link>
  )
}
