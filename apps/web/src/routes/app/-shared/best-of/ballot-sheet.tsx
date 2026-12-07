import {
  displayName,
  initials,
  maxRanked,
  moveInRanking,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { ArrowDown, ArrowUp, Check, Search, Trophy, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { control } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { needlesOf, normalize } from '@/lib/search'
import { DragGhost } from '../drag/drag-ghost'
import { useDrag, type Point } from '../drag/use-drag'

const medals = {
  base: ['text-medal-gold', 'text-medal-silver', 'text-medal-bronze'],
  stage: ['text-stage-medal-gold', 'text-stage-medal-silver', 'text-stage-medal-bronze'],
} as const

/** How a ranking is sent: a pelada's ballot, or one award of a championship. */
export type SubmitRanking = (ranking: readonly PlayerId[]) => Promise<boolean>

/** Where a dragged player lands: a place in the ranking, or off it. */
type Drop = { to: number } | { to: 'off' }

/** The place, as a trophy for the podium and a number below it. */
export function Place({
  place,
  tone = 'base',
  className,
}: {
  place: number
  /** `stage` on the celebration register's always-dark surface. */
  tone?: keyof typeof medals
  className?: string
}) {
  const medal = medals[tone][place - 1]
  return (
    <span
      className={cn(
        'flex w-7 shrink-0 justify-center font-teletext text-xl tabular-nums',
        className,
      )}
    >
      {medal === undefined ? (
        place
      ) : (
        <>
          <Trophy aria-hidden="true" className={cn('size-5', className ?? medal)} />
          <span className="sr-only">{place}</span>
        </>
      )}
    </span>
  )
}

/**
 * Builds the viewer's ranking as a draft and sends it whole. Every move, by
 * drag, tap or keyboard, is `moveInRanking`. On a phone the ranking sits above
 * the list to pick from; from tablet width up they are side by side.
 */
export function BallotSheet({
  open,
  onOpenChange,
  title,
  onSubmit,
  candidates,
  players,
  mine,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What is being ranked: "Ranquear melhores da pelada", or a championship's award. */
  title: string
  /** Sends the ranking whole; resolves to whether it was stored. */
  onSubmit: SubmitRanking
  /** Who may be ranked, the viewer already left out. */
  candidates: readonly PlayerId[]
  players: ReadonlyMap<PlayerId, Player>
  /** The viewer's ballot as stored; empty when they have none. */
  mine: readonly PlayerId[]
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={title}
      description={intl.formatMessage({ id: 'ballot.description' }, { max: maxRanked })}
    >
      {/* Mounted only while open, so the draft starts from what is stored each time. */}
      {open ? (
        <Builder
          onSubmit={onSubmit}
          candidates={candidates}
          players={players}
          mine={mine}
          onDone={() => {
            onOpenChange(false)
          }}
        />
      ) : null}
    </Sheet>
  )
}

function Builder({
  onSubmit,
  candidates,
  players,
  mine,
  onDone,
}: {
  onSubmit: SubmitRanking
  candidates: readonly PlayerId[]
  players: ReadonlyMap<PlayerId, Player>
  mine: readonly PlayerId[]
  onDone: () => void
}) {
  const intl = useIntl()
  const [ranking, setRanking] = useState<PlayerId[]>(() => [...mine])
  const [query, setQuery] = useState('')
  const [sending, setSending] = useState(false)
  /* Said aloud after each move, for whoever cannot see the list change. */
  const [announcement, setAnnouncement] = useState('')

  function nameOf(playerId: PlayerId): string {
    const player = players.get(playerId)
    return player ? displayName(player) : ''
  }

  const listed = useMemo(() => {
    const needles = needlesOf(query)
    return candidates
      .flatMap((playerId) => {
        const player = players.get(playerId)
        return player ? [{ playerId, name: displayName(player) }] : []
      })
      .filter(({ name }) => needles.every((needle) => normalize(name).includes(needle)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [candidates, players, query])

  function move(playerId: PlayerId, to: number | null) {
    const next = moveInRanking(ranking, playerId, to)
    setRanking(next)
    const place = next.indexOf(playerId)
    setAnnouncement(
      place === -1
        ? intl.formatMessage({ id: 'ballot.announce.off' }, { name: nameOf(playerId) })
        : intl.formatMessage(
            { id: 'ballot.announce.place' },
            { name: nameOf(playerId), place: place + 1 },
          ),
    )
  }

  /*
   * An arrow disables at the end of the list, which would drop the focus of
   * whoever moved by keyboard: keep it on the row, or on the list once the
   * row has left it.
   */
  function keepFocus(playerId: PlayerId, wanted: 'up' | 'down' | 'remove') {
    window.requestAnimationFrame(() => {
      const row = document.querySelector(`[data-testid="ballot-ranked-${playerId}"]`)
      const target =
        row?.querySelector<HTMLButtonElement>(`[data-move="${wanted}"]:not(:disabled)`) ??
        row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)') ??
        document.querySelector<HTMLElement>('[data-testid="ballot-ranking"] [data-move]') ??
        document.querySelector<HTMLElement>('[data-testid="ballot-search"]')
      target?.focus()
    })
  }

  function locate(_playerId: PlayerId, point: Point): Drop | undefined {
    const under = document.elementFromPoint(point.x, point.y)
    const slot = under?.closest<HTMLElement>('[data-rank-slot]')?.dataset.rankSlot
    if (slot !== undefined) return { to: Number(slot) }
    if (under?.closest('[data-rank-off]')) return { to: 'off' }
    return undefined
  }

  const drag = useDrag<PlayerId, Drop>({
    locate,
    onDrop(playerId, drop) {
      move(playerId, drop.to === 'off' ? null : drop.to)
    },
  })
  const target = drag.active?.drop
  const dragged = drag.active?.item
  const full = ranking.length >= maxRanked

  async function save() {
    setSending(true)
    const sent = await onSubmit(ranking)
    setSending(false)
    if (sent) onDone()
  }

  const unchanged =
    ranking.length === mine.length && ranking.every((playerId, index) => mine[index] === playerId)

  return (
    <div className="flex flex-col gap-4">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
        <section aria-labelledby="ballot-mine" className="flex min-w-0 flex-col gap-2">
          <div className="flex min-h-6 items-center justify-between gap-2">
            <h3 id="ballot-mine" className="text-sm font-semibold text-text-muted uppercase">
              <FormattedMessage id="ballot.mine" />
            </h3>
            {ranking.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="px-2"
                data-testid="ballot-clear"
                onClick={() => {
                  setRanking([])
                  setAnnouncement(intl.formatMessage({ id: 'ballot.cleared' }))
                }}
              >
                <FormattedMessage id="ballot.clear" />
              </Button>
            ) : null}
          </div>
          <ol className="flex flex-col gap-2" data-testid="ballot-ranking">
            {ranking.map((playerId, index) => {
              const name = nameOf(playerId)
              const aimed = target?.to === index && dragged !== playerId
              return (
                <li
                  key={playerId}
                  data-rank-slot={index}
                  data-testid={`ballot-ranked-${playerId}`}
                  onPointerDown={(event) => {
                    drag.press(event, playerId)
                  }}
                  className={cn(
                    'flex min-h-14 touch-pan-y items-center gap-1 rounded-xl border bg-surface pl-1 select-none sm:gap-2 sm:px-2',
                    'cursor-grab active:cursor-grabbing',
                    aimed ? 'border-action ring-2 ring-action' : 'border-border',
                    dragged === playerId && 'opacity-40',
                  )}
                >
                  <Place place={index + 1} />
                  {/* On a phone the name needs the room more than the initials do. */}
                  <Avatar initials={initials(name)} size="sm" className="max-sm:hidden" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                  <span data-no-drag className="flex shrink-0 items-center">
                    <IconButton
                      label={intl.formatMessage({ id: 'ballot.up' }, { name })}
                      disabled={index === 0}
                      data-move="up"
                      onClick={() => {
                        move(playerId, index - 1)
                        keepFocus(playerId, 'up')
                      }}
                    >
                      <ArrowUp aria-hidden="true" className="size-5" />
                    </IconButton>
                    <IconButton
                      label={intl.formatMessage({ id: 'ballot.down' }, { name })}
                      disabled={index === ranking.length - 1}
                      data-move="down"
                      onClick={() => {
                        move(playerId, index + 1)
                        keepFocus(playerId, 'down')
                      }}
                    >
                      <ArrowDown aria-hidden="true" className="size-5" />
                    </IconButton>
                    <IconButton
                      label={intl.formatMessage({ id: 'ballot.remove' }, { name })}
                      data-move="remove"
                      onClick={() => {
                        move(playerId, null)
                        keepFocus(playerId, 'remove')
                      }}
                    >
                      <X aria-hidden="true" className="size-5" />
                    </IconButton>
                  </span>
                </li>
              )
            })}
            {full ? null : (
              <li
                data-rank-slot={ranking.length}
                className={cn(
                  'flex min-h-14 items-center gap-2 rounded-xl border border-dashed px-3 text-sm text-text-muted',
                  target?.to === ranking.length
                    ? 'border-action bg-surface-muted'
                    : 'border-border',
                )}
              >
                <Place place={ranking.length + 1} className="text-text-muted" />
                {ranking.length === 0 ? (
                  <FormattedMessage id="ballot.empty" />
                ) : (
                  <FormattedMessage id="ballot.next" />
                )}
              </li>
            )}
          </ol>
          {full ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="ballot.full" values={{ max: maxRanked }} />
            </p>
          ) : null}
        </section>

        <section
          aria-labelledby="ballot-candidates"
          data-rank-off
          className={cn(
            'flex min-w-0 flex-col gap-2 rounded-xl',
            target?.to === 'off' && 'ring-2 ring-action',
          )}
        >
          <h3 id="ballot-candidates" className="text-sm font-semibold text-text-muted uppercase">
            <FormattedMessage id="ballot.candidates" />
          </h3>
          <label className="relative block">
            <span className="sr-only">
              <FormattedMessage id="ballot.search" />
            </span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
              }}
              placeholder={intl.formatMessage({ id: 'ballot.search' })}
              data-testid="ballot-search"
              className={cn(control, 'min-h-12 pl-10')}
            />
          </label>
          <ul
            data-scroll-y
            className="flex flex-col divide-y divide-border overflow-y-auto rounded-xl border border-border md:max-h-96"
          >
            {listed.length === 0 ? (
              <li className="px-3 py-4 text-sm text-text-muted">
                <FormattedMessage id="ballot.noMatch" />
              </li>
            ) : null}
            {listed.map(({ playerId, name }) => {
              const place = ranking.indexOf(playerId)
              const ranked = place !== -1
              return (
                <li key={playerId}>
                  <button
                    type="button"
                    aria-pressed={ranked}
                    disabled={!ranked && full}
                    data-testid={`ballot-candidate-${playerId}`}
                    onPointerDown={(event) => {
                      drag.press(event, playerId)
                    }}
                    onClick={() => {
                      move(playerId, ranked ? null : ranking.length)
                    }}
                    className={cn(
                      'flex min-h-12 w-full touch-pan-y items-center gap-3 px-3 text-left select-none',
                      'hover:bg-surface-muted disabled:opacity-50',
                      dragged === playerId && 'opacity-40',
                    )}
                  >
                    <Avatar initials={initials(name)} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    {ranked ? (
                      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-action">
                        <Check aria-hidden="true" className="size-4" />
                        <FormattedMessage id="ballot.place" values={{ place: place + 1 }} />
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      <SheetFooter>
        <div className="flex gap-2 md:justify-end">
          <Button variant="secondary" className="max-md:px-4" onClick={onDone}>
            <FormattedMessage id="ballot.cancel" />
          </Button>
          <Button
            data-testid="ballot-save"
            className="max-md:flex-1 max-md:px-4"
            disabled={sending || unchanged}
            onClick={() => {
              void save()
            }}
          >
            {ranking.length === 0 && mine.length > 0 ? (
              <FormattedMessage id="ballot.withdraw" />
            ) : (
              <FormattedMessage id="ballot.save" />
            )}
          </Button>
        </div>
      </SheetFooter>

      {dragged === undefined ? null : (
        <DragGhost ghostRef={drag.ghostRef} tilted>
          <span className="flex min-h-12 items-center gap-2 rounded-xl border border-action bg-surface px-3 font-semibold text-text shadow-lg">
            <Avatar initials={initials(nameOf(dragged))} size="sm" />
            {nameOf(dragged)}
          </span>
        </DragGhost>
      )}
    </div>
  )
}
