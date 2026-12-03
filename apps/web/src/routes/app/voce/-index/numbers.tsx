import { playerHistory, pointsRate, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useFormat } from '@/lib/format'
import { unknownValue } from '@/lib/punctuation'
import { useOpenSide } from '../../-shared/player-peek'
import { Section } from '../../-shared/screen'
import { GamesPanel } from '../../-shared/stats/games-panel'
import { type HistoryFilter } from '../../-shared/stats/match-history'
import { type Period } from '../../-shared/stats/period'
import { useCareer } from '../-shared/use-career'

/** Module scope, so the career is not recomputed on every render. */
const everything: Period = { kind: 'all' }

/** A number, and when it can, the button to the games it counts. */
function Figure({ label, value, onOpen }: { label: string; value: string; onOpen?: () => void }) {
  const body = (
    <>
      <span className="font-display text-4xl leading-none tabular-nums">{value}</span>
      <span className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
        {label}
      </span>
    </>
  )
  if (onOpen === undefined) return <div className="flex min-w-0 flex-col">{body}</div>
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="-m-2 flex min-h-11 min-w-0 flex-col rounded-xl p-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
    >
      {body}
    </button>
  )
}

/**
 * The person's numbers across every group, since their first game: the four
 * people ask about, and the two ways in: the statistics and the games one by
 * one. A group's own home has the same card for that group's year.
 */
export function Numbers({
  viewerId,
  quiet = false,
}: {
  viewerId: PlayerId
  /** Says nothing while there is nothing to show, for someone in no group. */
  quiet?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const { row, input } = useCareer(viewerId, everything, undefined)
  const rate = row === undefined ? null : pointsRate(row)
  const openSide = useOpenSide()

  /** Each number opens the games it counts beside the screen: the viewer's own, nobody else's. */
  function openGames(
    key: 'games' | 'goals' | 'assists' | 'rate',
    filter: HistoryFilter,
    testId: string,
  ): { onOpen: () => void } | Record<string, never> {
    if (openSide === undefined || row === undefined || row.games === 0) return {}
    const label = intl.formatMessage({ id: `home.mine.${key}` })
    return {
      onOpen: () => {
        openSide(`${testId}-${key}`, (close) => (
          <GamesPanel
            title={label}
            days={playerHistory(input, row)}
            filter={filter}
            onClose={close}
          />
        ))
      },
    }
  }
  if (quiet && row === undefined) return null
  return (
    <Section title={intl.formatMessage({ id: 'you.numbers.title' })}>
      <Card className="@container flex flex-col gap-4" data-testid="you-numbers">
        {row === undefined ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="you.numbers.none" />
          </p>
        ) : (
          <>
            <p className="text-sm text-text-muted">
              <FormattedMessage id="you.numbers.hint" />
            </p>
            {/* Four across only where every label fits whole; else two by two. */}
            <div className="grid grid-cols-2 gap-3 @md:grid-cols-4">
              <Figure
                label={intl.formatMessage({ id: 'home.mine.games' })}
                {...openGames('games', 'all', 'you-numbers')}
                value={intl.formatNumber(row.games)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.goals' })}
                {...openGames('goals', 'scored', 'you-numbers')}
                value={intl.formatNumber(row.goals)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.assists' })}
                {...openGames('assists', 'assisted', 'you-numbers')}
                value={intl.formatNumber(row.assists)}
              />
              <Figure
                label={intl.formatMessage({ id: 'home.mine.rate' })}
                {...openGames('rate', 'all', 'you-numbers')}
                value={rate === null ? unknownValue : format.percent(rate)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/app/voce/estatisticas"
                data-testid="you-numbers-stats"
                className={buttonClass({ variant: 'secondary' })}
              >
                <FormattedMessage id="you.numbers.open" />
              </Link>
              <Link
                to="/app/voce/estatisticas"
                search={{ aba: 'jogos' }}
                data-testid="you-numbers-games"
                className={buttonClass({ variant: 'secondary' })}
              >
                <FormattedMessage id="you.numbers.games" />
              </Link>
            </div>
          </>
        )}
      </Card>
    </Section>
  )
}
