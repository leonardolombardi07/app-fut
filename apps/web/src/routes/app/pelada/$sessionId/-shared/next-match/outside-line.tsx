import { type DayLineRow, type PlayerId } from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PositionAbbreviation } from '../../../../-shared/position-abbreviation'
import { nameOf, type Squad } from '../../../../-shared/use-squad'

/** "De fora": everyone who is not in the next match, in the order they come in. */
export function OutsideLine({
  line,
  squad,
  resting,
  folded = false,
  onPick,
}: {
  line: readonly DayLineRow[]
  squad: Squad
  /** Who was told to sit this one out. */
  resting: ReadonlySet<PlayerId>
  /** One row that opens the list, for a phone at the pitch. */
  folded?: boolean
  /** Absent: read-only. */
  onPick?: ((playerId: PlayerId) => void) | undefined
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const outside = line.filter((row) => row.standing.where === 'outside')
  if (outside.length === 0) return null
  const shown = !folded || open

  return (
    <section className="@container flex flex-col gap-1" data-testid="outside-line">
      {folded ? (
        <button
          type="button"
          aria-expanded={open}
          data-testid="outside-line-toggle"
          onClick={() => {
            setOpen(!open)
          }}
          className="flex min-h-12 w-full items-center gap-2 rounded-2xl border border-border px-3 text-left text-sm"
        >
          <span className="shrink-0 font-semibold">
            <FormattedMessage id="nextMatch.outside.count" values={{ count: outside.length }} />
          </span>
          {open ? (
            <span className="flex-1" />
          ) : (
            <span className="min-w-0 flex-1 truncate text-text-muted">
              {intl.formatList(
                [
                  ...outside.slice(0, 2).map((row) =>
                    intl.formatMessage(
                      { id: 'nextMatch.outside.entry' },
                      {
                        turn: row.standing.where === 'outside' ? row.standing.turn : 0,
                        name: nameOf(squad, row.playerId),
                        games: row.games,
                      },
                    ),
                  ),
                  ...(outside.length > 2
                    ? [
                        intl.formatMessage(
                          { id: 'nextMatch.outside.more' },
                          { count: outside.length - 2 },
                        ),
                      ]
                    : []),
                ],
                { type: 'unit', style: 'narrow' },
              )}
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className={cn('size-4 shrink-0 text-text-muted', open && 'rotate-180')}
          />
        </button>
      ) : (
        <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="nextMatch.outside.count" values={{ count: outside.length }} />
        </h3>
      )}
      {shown ? (
        <ol className="flex flex-col">
          {outside.map((row) => {
            const player = squad.byId.get(row.playerId)
            const rests = resting.has(row.playerId)
            const body = (
              <>
                <span className="w-6 shrink-0 text-right text-sm text-text-muted tabular-nums">
                  {row.standing.where === 'outside' ? row.standing.turn : null}
                </span>
                {player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : null}
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {nameOf(squad, row.playerId)}
                </span>
                {player?.position === undefined ? null : (
                  <PositionAbbreviation
                    position={player.position}
                    size="sm"
                    within={onPick ? 'control' : undefined}
                  />
                )}
                <span className="shrink-0 text-sm text-text-muted tabular-nums">
                  <FormattedMessage id="nextMatch.line.games" values={{ count: row.games }} />
                </span>
                <span className="hidden w-24 shrink-0 text-right text-sm text-text-muted @xs:inline">
                  {rests ? (
                    <FormattedMessage id="nextMatch.line.resting" />
                  ) : row.games === 0 ? (
                    <FormattedMessage id="nextMatch.line.new" />
                  ) : (
                    <FormattedMessage
                      id="nextMatch.line.outsideFor"
                      values={{ count: row.outsideFor }}
                    />
                  )}
                </span>
              </>
            )
            return (
              <li key={row.playerId}>
                {onPick ? (
                  <button
                    type="button"
                    data-testid={`outside-${row.playerId}`}
                    onClick={() => {
                      onPick(row.playerId)
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl px-1 text-left hover:bg-surface-muted"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex min-h-11 items-center gap-2 px-1">{body}</div>
                )}
              </li>
            )
          })}
        </ol>
      ) : null}
    </section>
  )
}
