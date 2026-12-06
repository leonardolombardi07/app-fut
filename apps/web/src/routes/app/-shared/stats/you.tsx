import { playerHistory, type GroupStatsInput, type PlayerStats } from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { MatchHistory, RecentMatches } from './match-history'
import { YouView } from './you-view'

/**
 * The Você tab's two readings of the same period: the summary (the page's
 * `children`, given the last games to set beside its numbers) and the
 * player's games, day by day (the viewer's, else whoever is picked). The games are the ones the summary counted,
 * since both read the screen's own input. A narrow window has the switch at
 * the top, one tap from the whole list.
 */
export function You({
  view,
  onViewChange,
  input,
  row,
  picker,
  children,
}: {
  view: YouView
  onViewChange: (view: YouView) => void
  /** What the screen's statistics were computed from, filters applied. */
  input: GroupStatsInput
  /** The shown player's row of those statistics; absent when they did not play in the period. */
  row: PlayerStats | undefined
  /** Whose numbers these are, to pick someone else's: first, above the switch. */
  picker: ReactNode
  /** The summary, with the last games to set beside its numbers on a wide window. */
  children: (recent: ReactNode) => ReactNode
}) {
  const intl = useIntl()
  const days = useMemo(() => playerHistory(input, row), [input, row])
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
        <MatchHistory days={days} />
      ) : (
        children(
          row === undefined ? null : (
            /* Beside the numbers where there is room; a phone has the switch above. */
            <div className="hidden @4xl:block @4xl:w-80 @4xl:shrink-0 @6xl:w-96">
              <RecentMatches
                days={days}
                fill
                onSeeAll={() => {
                  onViewChange('jogos')
                }}
              />
            </div>
          ),
        )
      )}
    </>
  )
}
