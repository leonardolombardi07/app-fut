import { playerHistory, type GroupStatsInput, type PlayerStats } from '@repo/domain'
import { useMemo, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { MatchHistory, RecentMatches } from '../../../../-shared/stats/match-history'
import { YouView } from './you-view'

/**
 * The Você tab's two readings of the same period: the summary (the page's
 * `children`) and the viewer's games, day by day. The games are the ones the
 * summary counted, since both read the screen's own input. On a wide window
 * the summary keeps the last games beside it; a narrow one has the switch at
 * the top, one tap from the whole list.
 */
export function You({
  view,
  onViewChange,
  input,
  row,
  children,
}: {
  view: YouView
  onViewChange: (view: YouView) => void
  /** What the screen's statistics were computed from, filters applied. */
  input: GroupStatsInput
  /** The viewer's row of those statistics; absent when they did not play in the period. */
  row: PlayerStats | undefined
  /** The summary. */
  children: ReactNode
}) {
  const intl = useIntl()
  const days = useMemo(() => playerHistory(input, row), [input, row])
  return (
    <>
      {/* Nothing to switch between for someone who did not play in the period. */}
      {row === undefined ? null : (
        <div className="sm:w-72" data-testid="you-view">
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
      {view === 'jogos' && row !== undefined ? (
        <MatchHistory days={days} />
      ) : (
        <div className="flex flex-col gap-6 @4xl:flex-row @4xl:items-start">
          {/* Its own container: the summary counts columns by the room it is left with. */}
          <div className="@container min-w-0 flex-1">{children}</div>
          {row === undefined ? null : (
            /* Beside the summary where there is room; under it, it would sit past four long sections. */
            <div className="hidden @4xl:block @4xl:w-80 @4xl:shrink-0 @6xl:w-96">
              <RecentMatches
                days={days}
                onSeeAll={() => {
                  onViewChange('jogos')
                }}
              />
            </div>
          )}
        </div>
      )}
    </>
  )
}
