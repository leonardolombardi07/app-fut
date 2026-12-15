import {
  groupTimeZone,
  retrospectiveYears,
  type Group,
  type GroupId,
  type PlayerId,
} from '@repo/domain'
import { Suspense, useMemo, useState } from 'react'
import { coreSubject, useGroup, useNow, usePlayers, useViewer } from '@/lib/data'
import { ToastAnchor } from '@/lib/toast-region'
import { wallClockIn } from '@/lib/local-time'
import { NotFound } from '../../../../-shared/not-found'
import { allSources } from '../../../../-shared/stats/scope'
import { useStats } from '../../../../-shared/stats/use-stats'
import { Bar } from './bar'
import './retrospective.css'
import { NoOne, StorySkeleton } from './states'
import { Story } from './story'

const everything = { kind: 'all' } as const

type Change = { jogador?: PlayerId; ano?: number }

export function Retrospective({
  groupId,
  playerId,
  askedYear,
  onChange,
}: {
  groupId: GroupId
  playerId: PlayerId
  askedYear: number | undefined
  onChange: (next: Change) => void
}) {
  const group = useGroup(groupId)
  if (group === undefined) return <NotFound />
  return (
    <div
      data-testid="retrospective"
      className="fixed inset-x-0 top-0 flex h-dvh flex-col bg-stage pt-safe text-on-stage"
    >
      <ToastAnchor />
      <Suspense fallback={<StorySkeleton />}>
        <Picked group={group} playerId={playerId} askedYear={askedYear} onChange={onChange} />
      </Suspense>
    </div>
  )
}

/** The year on the group's own calendar, as its statistics count it. */
function useThisYear(group: Group): number {
  return Number(wallClockIn(useNow(), groupTimeZone(group)).day.slice(0, 4))
}

function Picked({
  group,
  playerId,
  askedYear,
  onChange,
}: {
  group: Group
  playerId: PlayerId
  askedYear: number | undefined
  onChange: (next: Change) => void
}) {
  const viewer = useViewer()
  const players = usePlayers([coreSubject(group.id)])
  const thisYear = useThisYear(group)
  const first = askedYear ?? thisYear
  const firstPeriod = useMemo(() => ({ kind: 'year', year: first }) as const, [first])
  const asked = useStats(group.id, firstPeriod, allSources, 'players')
  /* An old link, or January before the first game: the newest year there is something to tell. */
  const groupYear = asked.years.includes(first) ? first : (asked.years[0] ?? first)
  const groupPeriod = useMemo(() => ({ kind: 'year', year: groupYear }) as const, [groupYear])
  const inYear = useStats(group.id, groupPeriod, allSources, 'players')
  const absent = !inYear.stats.players.has(playerId)
  /*
   * Someone not in it may have other years to tell: their whole history says
   * which. For anyone else this asks the question above, already answered.
   */
  const { history } = useStats(
    group.id,
    absent ? everything : groupPeriod,
    allSources,
    'players',
    absent ? playerId : undefined,
  )
  const otherYears = useMemo(
    () =>
      retrospectiveYears(history ?? [], groupTimeZone(group)).filter((each) =>
        asked.years.includes(each),
      ),
    [history, group, asked.years],
  )
  /* A link that names no year opens the newest one they are in; a named year is kept, and says it is empty. */
  const year = askedYear === undefined ? (otherYears[0] ?? groupYear) : groupYear
  const period = useMemo(() => ({ kind: 'year', year }) as const, [year])
  const { stats } = useStats(group.id, period, allSources, 'players')
  const withNumbers = useMemo(() => new Set(stats.players.keys()), [stats.players])
  /* The story says where it is in the bar above it, which outlives it. */
  const [place, setPlace] = useState<HTMLElement | null>(null)
  const player = players.get(playerId)

  return (
    <>
      <Bar
        groupId={group.id}
        players={players}
        withNumbers={withNumbers}
        viewerId={viewer.playerId}
        playerId={playerId}
        onPlayerChange={(jogador) => {
          onChange({ jogador, ano: year })
        }}
        years={asked.years.length === 0 ? [year] : asked.years}
        year={year}
        onYearChange={(ano) => {
          onChange({ ano })
        }}
      >
        <div ref={setPlace} className="contents" />
      </Bar>
      {player === undefined ? (
        <NoOne />
      ) : (
        <Suspense key={`${player.id}:${String(year)}`} fallback={<StorySkeleton />}>
          <Story
            group={group}
            player={player}
            players={players}
            year={year}
            soFar={year === thisYear}
            place={place}
            otherYears={otherYears}
            onYearChange={(ano) => {
              onChange({ ano })
            }}
          />
        </Suspense>
      )}
    </>
  )
}
