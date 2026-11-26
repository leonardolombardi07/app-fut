import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { HighlightCard, type CardOrigin } from './highlight-card'
import { type OpenRanking } from './ranking-panel'
import { type Board } from './use-boards'

/*
 * The period's bragging rights, one card each, in the celebration register:
 * made to be screenshotted and sent to the group. Each card is the top of a
 * full ranking, one tap away. Equals at the top share the card; nobody is
 * picked out of a tie.
 */

/** Equal players named on one card before the rest are counted. */
const namedTies = 3

type Highlight = {
  board: Board
  names: readonly string[]
  value: string
  /** True of everyone the card names, or empty. */
  detail: string
  /** Others with exactly the same numbers. */
  tied: number
}

function cardOf(board: Board): Highlight | undefined {
  const winners = board.rows.filter((row) => row.place === 1)
  const first = winners[0]
  if (!first || first.amount < board.least) return undefined
  if (board.shape === 'group') {
    return {
      board,
      names: first.names,
      value: first.value,
      detail: first.detail,
      tied: winners.length - 1,
    }
  }
  const shown = winners.slice(0, namedTies)
  return {
    board,
    names: shown.flatMap((row) => row.names),
    value: first.value,
    detail: winners.every((row) => row.detail === first.detail) ? first.detail : '',
    tied: winners.length - shown.length,
  }
}

/** The period's highlights, what the data cannot say yet and why, and each one's full ranking. */
export function Highlights({
  boards,
  origin,
  onOpenRanking,
  children,
}: {
  /** Computed by the screen, which also opens their rankings. */
  boards: readonly Board[]
  /** Where a shared card says it is from, and leads back to. */
  origin: CardOrigin
  onOpenRanking: (ranking: OpenRanking) => void
  /** What stands above the cards: the period's best team. */
  children?: ReactNode
}) {
  const intl = useIntl()
  const cards = useMemo(
    () =>
      boards.flatMap((board) => {
        const card = cardOf(board)
        return card ? [card] : []
      }),
    [boards],
  )
  const missing = boards.filter(
    (board) => board.missing !== undefined && cardOf(board) === undefined,
  )
  return (
    <div className="flex flex-col gap-6">
      {children}
      <ul className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @xl:gap-6 @4xl:grid-cols-3 @7xl:grid-cols-4">
        {cards.map((card, index) => (
          <HighlightCard
            key={card.board.id}
            index={index}
            origin={origin}
            fact={{
              id: card.board.id,
              title: intl.formatMessage({ id: card.board.title }),
              names: card.names,
              value: card.value,
              detail: card.detail,
              tied: card.tied,
            }}
            {...(card.board.rows.length > 1
              ? {
                  onOpenRanking: () => {
                    onOpenRanking({ kind: 'highlight', id: card.board.id })
                  },
                }
              : {})}
          />
        ))}
      </ul>
      {missing.length === 0 ? null : (
        <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @6xl:grid-cols-4">
          {missing.map((board) => (
            <li
              key={board.id}
              className="flex flex-col gap-1 rounded-2xl border border-dashed border-border p-4"
              data-testid={`highlight-missing-${board.id}`}
            >
              <span className="font-semibold">
                <FormattedMessage id={board.title} />
              </span>
              <span className="text-sm text-text-muted">{board.missing}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
