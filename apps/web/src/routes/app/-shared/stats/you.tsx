import {
  playerHistory,
  type GroupId,
  type GroupStatsInput,
  type PlayerHistoryDay,
  type PlayerStats,
} from '@repo/domain'
import { Suspense, useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { MatchHistory, RecentMatches } from './match-history'
import { YouView } from './you-view'
import { Block } from '@/components/ui/skeleton'
import { type Period } from './period'
import { type Sources } from './scope'
import { useStats } from './use-stats'

/**
 * Where one player's games come from: a pelada's or a championship's own
 * input, counted here, or the group's statistics as the server answers them
 * for the same period and picks.
 */
export type YouDays =
  | { kind: 'input'; input: GroupStatsInput }
  | { kind: 'served'; groupId: GroupId; period: Period; sources: Sources }

function LocalDays({
  input,
  row,
  children,
}: {
  input: GroupStatsInput
  row: PlayerStats
  children: (days: readonly PlayerHistoryDay[]) => ReactNode
}) {
  const days = useMemo(() => playerHistory(input, row), [input, row])
  return children(days)
}

const noDays: readonly PlayerHistoryDay[] = []

function ServedDays({
  of,
  row,
  children,
}: {
  of: Extract<YouDays, { kind: 'served' }>
  row: PlayerStats
  children: (days: readonly PlayerHistoryDay[]) => ReactNode
}) {
  const { history } = useStats(of.groupId, of.period, of.sources, 'players', row.playerId)
  return children(history ?? noDays)
}

/** Their games, wherever they come from; another player's wait for their own, never show the last one's. */
function WithDays({
  of,
  row,
  skeleton,
  children,
}: {
  of: YouDays
  row: PlayerStats
  skeleton: string
  children: (days: readonly PlayerHistoryDay[]) => ReactNode
}) {
  if (of.kind === 'input') {
    return (
      <LocalDays input={of.input} row={row}>
        {children}
      </LocalDays>
    )
  }
  return (
    <Suspense fallback={<Block className={skeleton} />}>
      <ServedDays key={row.playerId} of={of} row={row}>
        {children}
      </ServedDays>
    </Suspense>
  )
}

/** Both views read what the screen counted, so the games are the ones the summary counted. */
export function You({
  view,
  onViewChange,
  days,
  row,
  picker,
  children,
}: {
  view: YouView
  onViewChange: (view: YouView) => void
  /** Where their games come from, filters applied. */
  days: YouDays
  /** Absent when they did not play in the period. */
  row: PlayerStats | undefined
  picker: ReactNode
  /** The summary, with the last games to set beside its numbers on a wide window. */
  children: (recent: ReactNode) => ReactNode
}) {
  const intl = useIntl()
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {picker}
        {/* Nothing to switch between for someone who did not play in the period. */}
        {row === undefined ? null : (
          <div className="w-full sm:w-72" data-testid="you-view">
            <Segmented
              label={intl.formatMessage({ id: 'matchHistory.view' })}
              value={view}
              onValueChange={onViewChange}
              options={YouView.options.map((value) => ({
                value,
                label: intl.formatMessage({
                  id: value === 'resumo' ? 'matchHistory.view.summary' : 'matchHistory.view.games',
                }),
              }))}
            />
          </div>
        )}
      </div>
      {view === 'jogos' && row !== undefined ? (
        <WithDays of={days} row={row} skeleton="h-96">
          {(list) => <MatchHistory days={list} />}
        </WithDays>
      ) : (
        children(
          row === undefined ? null : (
            /* Beside the numbers where there is room; a phone has the switch above. */
            <div className="hidden @4xl:block @4xl:w-80 @4xl:shrink-0 @6xl:w-96">
              <WithDays of={days} row={row} skeleton="h-80">
                {(list) => (
                  <RecentMatches
                    days={list}
                    fill
                    onSeeAll={() => {
                      onViewChange('jogos')
                    }}
                  />
                )}
              </WithDays>
            </div>
          ),
        )
      )}
    </>
  )
}
