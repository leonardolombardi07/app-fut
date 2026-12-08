import { Popover as BasePopover } from '@base-ui/react/popover'
import {
  bondOf,
  displayName,
  type Bonds,
  type GroupId,
  type Player,
  type PlayerId,
  type TieChoice,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Ban, Eraser, Heart, X, type LucideIcon } from 'lucide-react'
import { memo, useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { setTie } from '@/lib/data'
import { evidenceOf, TieLabel, TieToggle } from '../../affinity/tie-editor'
import { SpacerRow, useVirtualRows } from '../../data-table/virtual-rows'
import { PlayerAvatar } from '../../player-avatar'
import { type Person } from './people'

/** A 36px cell and its padding; 44px on phones, measured as drawn. */
const rowHeight = 40

type Spot = { r: number; c: number }

type Editing = { a: Person; b: Person; cell: HTMLElement }

/* Apart on the left and together on the right, as in every affinity control. */
const brushes = [
  { value: 'apart', icon: Ban, label: 'affinity.paint.apart', frame: 'border-danger' },
  { value: 'none', icon: Eraser, label: 'affinity.paint.none', frame: 'border-text' },
  { value: 'together', icon: Heart, label: 'affinity.paint.together', frame: 'border-positive' },
] as const satisfies readonly {
  value: TieChoice
  icon: LucideIcon
  label: MessageKey
  /** The matrix's border while it is armed. */
  frame: string
}[]

/**
 * One tab stop: arrows move between cells, Enter opens one. Both halves are
 * drawn, so a person's ties read along their row. With a value armed (paint
 * mode), a cell takes it on a tap or Enter instead of opening the choice.
 */
export function Matrix({
  groupId,
  rows,
  columns,
  bonds,
  editable,
  onOpenPlayer,
}: {
  groupId: GroupId
  rows: readonly Person[]
  columns: readonly Person[]
  bonds: Bonds
  editable: boolean
  onOpenPlayer: (id: PlayerId) => void
}) {
  const intl = useIntl()
  const scroller = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<Spot>({ r: 0, c: 0 })
  const [editing, setEditing] = useState<Editing>()
  const [brush, setBrush] = useState<TieChoice>()
  const {
    rows: drawn,
    before,
    after,
    measure,
  } = useVirtualRows({
    count: rows.length,
    scroller,
    estimate: rowHeight,
  })
  /* Memoized by hand: every row compares these to skip a redraw. */
  const levels = useMemo<Record<TieChoice, string>>(
    () => ({
      together: intl.formatMessage({ id: 'ties.choice.together' }),
      none: intl.formatMessage({ id: 'ties.choice.none' }),
      apart: intl.formatMessage({ id: 'ties.choice.apart' }),
    }),
    [intl],
  )
  /* As strings, so a change to one tie redraws only the two rows it is in. */
  const codes = useMemo(
    () =>
      rows.map((person) =>
        columns
          .map((other) => {
            if (other.player.id === person.player.id) return 'x'
            const bond = bondOf(bonds, person.player.id, other.player.id)
            if (bond.tie === 'together') return 't'
            if (bond.tie === 'apart') return 'a'
            return bond.invited || bond.vouched ? 'k' : 'n'
          })
          .join(''),
      ),
    [rows, columns, bonds],
  )
  const caption = intl.formatMessage({ id: 'affinity.matrix' })
  /* Where focus goes back to when the levels close. */
  const lastCell = useRef<HTMLElement | null>(null)

  /* Takes the cell's value, so a tie painted does not redraw every row through this. */
  const open = useCallback(
    (r: number, c: number, cell: HTMLElement, value: TieChoice) => {
      const a = rows[r]
      const b = columns[c]
      if (a === undefined || b === undefined) return
      lastCell.current = cell
      setActive({ r, c })
      if (brush === undefined) {
        setEditing({ a, b, cell })
        return
      }
      if (value === brush) return
      void setTie({ groupId, a: a.player.id, b: b.player.id, kind: brush })
    },
    [rows, columns, brush, groupId],
  )

  function isSelf({ r, c }: Spot): boolean {
    return rows[r]?.player.id === columns[c]?.player.id
  }

  /** Inside the matrix, stepping over the diagonal the way it went. */
  function landing(next: Spot, from: Spot): Spot {
    function clamp(value: number, size: number): number {
      return Math.min(Math.max(value, 0), size - 1)
    }
    const spot = { r: clamp(next.r, rows.length), c: clamp(next.c, columns.length) }
    if (!isSelf(spot)) return spot
    const step = next.c === from.c ? 0 : next.c < from.c ? -1 : 1
    const beside = { r: spot.r, c: clamp(spot.c + (step === 0 ? 1 : step), columns.length) }
    if (!isSelf(beside)) return beside
    return { r: spot.r, c: clamp(spot.c - 1, columns.length) }
  }

  /* Kept off the diagonal and inside rows a filter left. */
  const stop = rows.length === 0 ? active : landing(active, active)

  function moveTo(next: Spot): void {
    const { r, c } = landing(next, stop)
    setActive({ r, c })
    const cell = scroller.current?.querySelector<HTMLElement>(
      `[data-r="${String(r)}"][data-c="${String(c)}"]`,
    )
    cell?.focus()
    cell?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableSectionElement>): void {
    const moves: Record<string, Spot> = {
      ArrowUp: { r: stop.r - 1, c: stop.c },
      ArrowDown: { r: stop.r + 1, c: stop.c },
      ArrowLeft: { r: stop.r, c: stop.c - 1 },
      ArrowRight: { r: stop.r, c: stop.c + 1 },
      Home: { r: stop.r, c: 0 },
      End: { r: stop.r, c: columns.length - 1 },
    }
    const next = moves[event.key]
    if (next === undefined || !(event.target instanceof HTMLButtonElement)) return
    if (event.target.dataset.c === undefined) return
    event.preventDefault()
    moveTo(next)
  }

  if (rows.length === 0) {
    return <EmptyState title={intl.formatMessage({ id: 'affinity.empty.filter' })} />
  }
  if (columns.length < 2) {
    return <EmptyState title={intl.formatMessage({ id: 'affinity.empty.matrix' })} />
  }
  const bond = editing ? bondOf(bonds, editing.a.player.id, editing.b.player.id) : undefined
  const pairName = editing
    ? intl.formatMessage(
        { id: 'affinity.pair' },
        { a: displayName(editing.a.player), b: displayName(editing.b.player) },
      )
    : ''
  const armed = brushes.find((option) => option.value === brush)
  return (
    <div
      className="flex min-w-0 flex-col gap-2"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && brush !== undefined && editing === undefined) {
          event.preventDefault()
          setBrush(undefined)
        }
      }}
    >
      {editable ? (
        <Paint
          brush={brush}
          onBrush={setBrush}
          armedLabel={armed === undefined ? undefined : intl.formatMessage({ id: armed.label })}
        />
      ) : null}
      <Legend painting={brush !== undefined} />
      <div
        ref={scroller}
        className={cn(
          'group/matrix scroll-thin relative max-h-pane min-h-0 overflow-auto rounded-xl border border-border',
          armed !== undefined && cn('border-2', armed.frame),
        )}
        role="region"
        aria-label={caption}
        tabIndex={0}
        data-paint={brush}
        data-testid="affinity-matrix"
      >
        <table className="border-separate border-spacing-0 text-sm">
          <caption className="sr-only">
            {caption}
            <FormattedMessage
              id={brush === undefined ? 'affinity.matrix.hint' : 'affinity.matrix.hint.paint'}
            />
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky top-0 left-0 z-3 w-32 min-w-32 border-r border-b border-border bg-surface px-3 text-left text-xs font-semibold text-text-muted @2xl/views:w-48 @2xl/views:min-w-48"
              >
                <FormattedMessage id="affinity.matrix.player" />
              </th>
              {columns.map(({ player }, c) => (
                <ColumnHead key={player.id} player={player} lit={stop.c === c} />
              ))}
            </tr>
          </thead>
          <tbody onKeyDown={onKeyDown}>
            <SpacerRow height={before} columns={columns.length + 1} />
            {drawn.map((item) => {
              const person = rows[item.index]
              if (person === undefined) return null
              return (
                <Row
                  key={person.player.id}
                  r={item.index}
                  person={person}
                  columns={columns}
                  codes={codes[item.index] ?? ''}
                  levels={levels}
                  tabbable={stop.r === item.index ? stop.c : undefined}
                  lit={stop.r === item.index}
                  measure={measure}
                  onOpenPlayer={onOpenPlayer}
                  onFocusCell={setActive}
                  onOpen={open}
                />
              )
            })}
            <SpacerRow height={after} columns={columns.length + 1} />
          </tbody>
        </table>
      </div>
      <BasePopover.Root
        open={editing !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditing(undefined)
        }}
      >
        <BasePopover.Portal>
          <BasePopover.Positioner
            sideOffset={6}
            align="center"
            anchor={editing?.cell ?? null}
            className="z-50"
          >
            <BasePopover.Popup
              finalFocus={lastCell}
              data-testid="affinity-cell-editor"
              className="w-72 max-w-dvw rounded-xl border border-border bg-surface p-3 text-text shadow-lg outline-none"
            >
              <BasePopover.Title className="text-sm font-semibold">{pairName}</BasePopover.Title>
              {editing && bond ? (
                <div className="mt-1 flex flex-col gap-3">
                  <p className="text-xs text-text-muted">{evidenceOf(intl, bond)}</p>
                  {editable ? (
                    <TieToggle
                      name={pairName}
                      value={bond.tie ?? 'none'}
                      testId="affinity-cell-toggle"
                      onChange={(kind) => {
                        void setTie({
                          groupId,
                          a: editing.a.player.id,
                          b: editing.b.player.id,
                          kind,
                        })
                        setEditing(undefined)
                      }}
                    />
                  ) : (
                    <TieLabel value={bond.tie ?? 'none'} />
                  )}
                </div>
              ) : null}
            </BasePopover.Popup>
          </BasePopover.Positioner>
        </BasePopover.Portal>
      </BasePopover.Root>
    </div>
  )
}

type CellEvents = {
  onFocusCell: (spot: Spot) => void
  onOpen: (r: number, c: number, cell: HTMLElement, value: TieChoice) => void
}

/** Takes plain values, so moving over the matrix redraws only the rows it lights up. */
const Row = memo(function Row({
  r,
  person,
  columns,
  codes,
  levels,
  tabbable,
  lit,
  measure,
  onOpenPlayer,
  ...events
}: CellEvents & {
  r: number
  person: Person
  columns: readonly Person[]
  /** A letter per column: `x` themself, `t` together, `a` apart, `k` brought in, `n` nothing. */
  codes: string
  levels: Record<TieChoice, string>
  tabbable: number | undefined
  lit: boolean
  measure: (element: Element | null) => void
  onOpenPlayer: (id: PlayerId) => void
}) {
  const name = displayName(person.player)
  return (
    <tr
      ref={measure}
      data-index={r}
      data-testid={`affinity-row-${person.player.id}`}
      className="group/row"
    >
      <th
        scope="row"
        className={cn(
          'sticky left-0 z-1 w-32 min-w-32 border-r border-border bg-surface p-0 text-left font-normal group-hover/row:bg-surface-muted @2xl/views:w-48 @2xl/views:min-w-48',
          lit && 'group-focus-within/matrix:bg-surface-muted',
        )}
      >
        <button
          type="button"
          data-testid={`affinity-open-${person.player.id}`}
          className="flex h-10 w-32 min-w-0 max-md:h-12 items-center gap-2 px-3 text-left hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action @2xl/views:w-48"
          onClick={() => {
            onOpenPlayer(person.player.id)
          }}
        >
          <PlayerAvatar player={person.player} size="sm" zoomable={false} />
          <span className="truncate font-semibold">{name}</span>
        </button>
      </th>
      {columns.map((other, c) => {
        if (codes[c] === 'x') {
          return (
            <td key={other.player.id} className="p-0.5">
              <span
                aria-hidden="true"
                className="block size-9 rounded-md bg-surface-muted max-md:size-11"
              />
            </td>
          )
        }
        const code = codes[c] ?? 'n'
        const value: TieChoice = code === 't' ? 'together' : code === 'a' ? 'apart' : 'none'
        return (
          <td key={other.player.id} className="p-0.5">
            <Cell
              r={r}
              c={c}
              value={value}
              knows={code === 'k'}
              tabbable={tabbable === c}
              a={name}
              b={displayName(other.player)}
              level={levels[value]}
              {...events}
            />
          </td>
        )
      })}
    </tr>
  )
})

/** An icon: the words are its name and the popover's. */
function Cell({
  r,
  c,
  value,
  knows,
  tabbable,
  a,
  b,
  level,
  onFocusCell,
  onOpen,
}: CellEvents & {
  r: number
  c: number
  value: TieChoice
  /** Nothing said, but one brought the other in: a dot, a pair worth deciding. */
  knows: boolean
  tabbable: boolean
  a: string
  b: string
  level: string
}) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'affinity.cell' }, { a, b, level })
  return (
    <button
      type="button"
      data-r={r}
      data-c={c}
      data-testid={`affinity-cell-${String(r)}-${String(c)}`}
      tabIndex={tabbable ? 0 : -1}
      aria-label={label}
      /* For a pointer: which two a cell is, without a tooltip per cell. */
      title={label}
      className={cn(
        'flex size-9 scroll-mt-12 max-md:size-11 scroll-ml-32 items-center justify-center rounded-md border border-transparent @2xl/views:scroll-ml-48',
        'group-data-paint/matrix:cursor-cell',
        'hover:border-border focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action',
        value === 'together' && 'border-positive text-positive',
        value === 'apart' && 'border-danger text-danger',
      )}
      onFocus={() => {
        onFocusCell({ r, c })
      }}
      onClick={(event) => {
        onOpen(r, c, event.currentTarget, value)
      }}
    >
      {value === 'together' ? (
        <Heart aria-hidden="true" className="size-4 fill-current" />
      ) : value === 'apart' ? (
        <Ban aria-hidden="true" className="size-4" />
      ) : knows ? (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-text-muted" />
      ) : null}
    </button>
  )
}

const ColumnHead = memo(function ColumnHead({ player, lit }: { player: Player; lit: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        'sticky top-0 z-2 border-b border-border bg-surface px-0.5 py-1',
        lit && 'group-focus-within/matrix:bg-surface-muted',
      )}
    >
      <Tooltip label={displayName(player)}>
        <span className="flex justify-center">
          <PlayerAvatar player={player} size="sm" zoomable={false} />
          <span className="sr-only">{displayName(player)}</span>
        </span>
      </Tooltip>
    </th>
  )
})

function Legend({ painting }: { painting: boolean }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
      <li className="inline-flex items-center gap-1.5">
        <Ban aria-hidden="true" className="size-3.5 text-danger" />
        <FormattedMessage id="ties.choice.apart" />
      </li>
      <li className="inline-flex items-center gap-1.5">
        <Heart aria-hidden="true" className="size-3.5 fill-current text-positive" />
        <FormattedMessage id="ties.choice.together" />
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-text-muted" />
        <FormattedMessage id="affinity.legend.knows" />
      </li>
      <li className="max-lg:hidden">
        <FormattedMessage id={painting ? 'affinity.matrix.hint.paint' : 'affinity.matrix.hint'} />
      </li>
    </ul>
  )
}

/**
 * Arms one value for every cell tapped next. Pressing the armed one again,
 * "Parar" or Escape leaves; the matrix's border takes the armed colour.
 */
function Paint({
  brush,
  onBrush,
  armedLabel,
}: {
  brush: TieChoice | undefined
  onBrush: (brush: TieChoice | undefined) => void
  armedLabel: string | undefined
}) {
  const intl = useIntl()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div
        role="group"
        aria-label={intl.formatMessage({ id: 'affinity.paint' })}
        className="flex min-w-0 items-center gap-2"
        data-testid="affinity-paint"
      >
        <span className="sr-only shrink-0 text-sm font-semibold @md/views:not-sr-only">
          <FormattedMessage id="affinity.paint" />
        </span>
        {brushes.map(({ value, icon: Icon, label }) => (
          <Chip
            key={value}
            active={brush === value}
            data-testid={`affinity-paint-${value}`}
            className="shrink-0 px-3"
            onClick={() => {
              onBrush(brush === value ? undefined : value)
            }}
          >
            <Icon
              aria-hidden="true"
              className={cn('size-4', value === 'together' && 'fill-current')}
            />
            <FormattedMessage id={label} />
          </Chip>
        ))}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        {/* Always there, so a screen reader hears it change. */}
        <p role="status" className="min-w-0 text-sm text-text-muted">
          {armedLabel === undefined ? null : (
            <FormattedMessage id="affinity.paint.armed" values={{ level: armedLabel }} />
          )}
        </p>
        {armedLabel === undefined ? null : (
          <Button
            size="sm"
            variant="secondary"
            data-testid="affinity-paint-stop"
            className="shrink-0 max-md:min-h-11"
            onClick={() => {
              onBrush(undefined)
            }}
          >
            <X aria-hidden="true" className="size-4" />
            <FormattedMessage id="affinity.paint.stop" />
          </Button>
        )}
      </div>
    </div>
  )
}
