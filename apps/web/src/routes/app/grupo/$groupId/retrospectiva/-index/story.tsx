import {
  displayName,
  gamesRange,
  groupTimeZone,
  retrospectiveOf,
  type Group,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { useMemo } from 'react'
import { useGroupFactsKept } from '@/lib/data'
import { automaticGames } from '../../../../-shared/stats/games-filter'
import { useRankings } from '../../../../-shared/stats/rankings'
import { allSources } from '../../../../-shared/stats/scope'
import { useStats } from '../../../../-shared/stats/use-stats'
import { Chapters, type ChapterEntry } from './chapters-frame'
import { Closing, YearStyle } from './chapters/closing'
import { BestDay, BestGame, Honours } from './chapters/highlights'
import { Cover, Presence } from './chapters/opening'
import { Partners, Rivals } from './chapters/people'
import { Attack, InGoal, Positions, Results } from './chapters/play'
import { placesOf, standingsOf } from './places'
import { NothingYet, StorySkeleton } from './states'

/**
 * One player's year, read and told. Mounted anew for each player and year, so
 * one's numbers never show under another's name while the next are on the way.
 */
export function Story({
  group,
  player,
  players,
  year,
  soFar,
  place,
  otherYears,
  onYearChange,
}: {
  group: Group
  player: Player
  players: ReadonlyMap<PlayerId, Player>
  year: number
  soFar: boolean
  /** Where in the bar the place in the story goes. */
  place: HTMLElement | null
  /** The years they are in, when this is not one: an empty year's way on. */
  otherYears: readonly number[]
  onYearChange: (year: number) => void
}) {
  const period = useMemo(() => ({ kind: 'year', year }) as const, [year])
  const { stats, history } = useStats(group.id, period, allSources, 'full', player.id)
  const row = stats.players.get(player.id)
  /* Who won a championship: only for someone who played one. */
  const facts = useGroupFactsKept(group.id, (row?.competitions ?? 0) > 0)
  const waiting = (row?.competitions ?? 0) > 0 && facts.status === 'waiting'
  const championships = facts.status === 'ready' ? facts.championships : undefined
  const minGames = gamesRange(automaticGames, stats).min
  const rankings = useRankings(stats, players, minGames)
  const story = useMemo(
    () =>
      retrospectiveOf({
        stats,
        history: history ?? [],
        playerId: player.id,
        minGames,
        timeZone: groupTimeZone(group),
        year,
        championships: championships ?? [],
      }),
    [stats, history, player.id, minGames, group, year, championships],
  )
  const places = useMemo(() => placesOf(rankings, player.id), [rankings, player.id])
  /* Where each figure puts them, from the same lists: worked out once, read by every chapter. */
  const standings = useMemo(() => standingsOf(rankings, player.id), [rankings, player.id])

  /* Told whole or not at all: a chapter never appears under who is already reading. */
  if (waiting) return <StorySkeleton />
  if (story === undefined) {
    return (
      <NothingYet
        name={displayName(player)}
        year={year}
        otherYears={otherYears}
        onYearChange={onYearChange}
      />
    )
  }
  const name = displayName(player)
  const { presence, results, attack, goal, bestDay, bestGame } = story
  const { partners, rivals, positions, honours } = story
  const chapters: ChapterEntry[] = [
    {
      id: 'cover',
      body: <Cover player={player} groupName={group.name} year={year} soFar={soFar} />,
    },
  ]
  if (presence !== undefined) {
    chapters.push({
      id: 'presence',
      body: <Presence presence={presence} name={name} standings={standings} />,
    })
  }
  if (results !== undefined)
    chapters.push({ id: 'results', body: <Results results={results} standings={standings} /> })
  if (attack !== undefined)
    chapters.push({ id: 'attack', body: <Attack attack={attack} standings={standings} /> })
  if (bestDay !== undefined) {
    chapters.push({ id: 'bestDay', body: <BestDay best={bestDay} groupId={group.id} /> })
  }
  if (bestGame !== undefined) {
    chapters.push({ id: 'bestGame', body: <BestGame best={bestGame} /> })
  }
  if (positions !== undefined) {
    chapters.push({ id: 'positions', body: <Positions positions={positions} /> })
  }
  if (goal !== undefined)
    chapters.push({ id: 'goal', body: <InGoal goal={goal} standings={standings} /> })
  if (partners !== undefined) {
    chapters.push({ id: 'partners', body: <Partners partners={partners} players={players} /> })
  }
  if (rivals !== undefined) {
    chapters.push({ id: 'rivals', body: <Rivals rivals={rivals} players={players} /> })
  }
  if (honours !== undefined)
    chapters.push({ id: 'honours', body: <Honours honours={honours} standings={standings} /> })
  chapters.push(
    { id: 'style', body: <YearStyle places={places} /> },
    {
      id: 'closing',
      body: (
        <Closing
          story={story}
          places={places}
          standings={standings}
          player={player}
          players={players}
          groupId={group.id}
          groupName={group.name}
          year={year}
          soFar={soFar}
        />
      ),
    },
  )
  return <Chapters chapters={chapters} place={place} />
}
