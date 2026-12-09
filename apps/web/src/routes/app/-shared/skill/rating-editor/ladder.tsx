import {
  ratingBandOf,
  displayName,
  neutralScore,
  skillScore,
  type Player,
  type RatingBand,
  type SkillScore,
} from '@repo/domain'
import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { comma } from '@/lib/punctuation'
import { DragGhost } from '../../drag/drag-ghost'
import { useDrag, type Point } from '../../drag/use-drag'
import { PlayerAvatar } from '../../player-avatar'
import { type ScaleEntry, type ScalePerson } from './scale'

type Drop = { score: number }

function rungAt(_entry: ScaleEntry, point: Point): Drop | undefined {
  const rung = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-rung]')
  if (!rung) return undefined
  const score = Number(rung.dataset.rung)
  return Number.isInteger(score) ? { score } : undefined
}

const stepOfKey: Partial<Record<string, number>> = {
  ArrowUp: 1,
  ArrowDown: -1,
  PageUp: 5,
  PageDown: -5,
}

function chipLook(selected: boolean): string {
  return cn(
    'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border py-0.5 pr-3 pl-1 text-sm font-semibold select-none md:min-h-9',
    selected
      ? 'border-action bg-action text-on-action'
      : 'border-border bg-surface text-text hover:bg-surface-muted',
  )
}

/** Told its place and its state: a chip reads nothing itself. */
function PlayerChip({
  entry,
  selected,
  lifted,
  onPress,
  onSelect,
  onStep,
}: {
  entry: ScaleEntry
  selected: boolean
  /** Being dragged: it stays where it is until dropped, dimmed. */
  lifted: boolean
  onPress: (event: ReactPointerEvent<HTMLElement>, entry: ScaleEntry) => void
  onSelect: (playerId: Player['id'] | undefined) => void
  onStep: (entry: ScaleEntry, step: number) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const { player, pending, conflict } = entry.person
  const name = displayName(player)
  const label = [
    entry.value === null
      ? intl.formatMessage({ id: 'ratingScale.chip.unrated' }, { name })
      : intl.formatMessage(
          { id: 'ratingScale.chip.rated' },
          { name, score: format.score(entry.value) },
        ),
    ...(pending ? [intl.formatMessage({ id: 'ratingScale.chip.changed' })] : []),
    ...(conflict ? [intl.formatMessage({ id: 'ratingScale.chip.conflict' })] : []),
  ].join(comma)

  function onKeyDown(event: KeyboardEvent): void {
    const step = stepOfKey[event.key]
    if (step === undefined) return
    event.preventDefault()
    onStep(entry, step)
  }

  return (
    <button
      type="button"
      data-chip={player.id}
      data-testid={`scale-chip-${player.id}`}
      aria-pressed={selected}
      aria-label={label}
      className={cn(
        chipLook(selected),
        lifted && 'opacity-40',
        conflict && !selected && 'border-warning',
      )}
      onPointerDown={(event) => {
        onPress(event, entry)
      }}
      onClick={() => {
        onSelect(selected ? undefined : player.id)
      }}
      onKeyDown={onKeyDown}
    >
      <PlayerAvatar player={player} size="sm" zoomable={false} />
      <span className="truncate">{name}</span>
      {pending ? (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-warning" />
      ) : null}
    </button>
  )
}

/**
 * A rung per score, highest first, the guide's bands named. Drag is the
 * shortcut; a tap on a chip and then on a rung, the player's bar and the
 * arrow keys all make the same move (`onPlace`).
 */
export function Ladder({
  rungs,
  byScore,
  unrated,
  median,
  selected,
  onSelect,
  onPlace,
}: {
  rungs: readonly number[]
  byScore: ReadonlyMap<number, readonly ScaleEntry[]>
  /** Whoever the number counts for and nobody rated yet: in a tray, never on a made-up rung. */
  unrated: readonly ScaleEntry[]
  median: number | null
  selected: ScaleEntry | undefined
  onSelect: (playerId: Player['id'] | undefined) => void
  onPlace: (person: ScalePerson, score: SkillScore) => void
}) {
  const intl = useIntl()
  const root = useRef<HTMLDivElement>(null)
  /* A chip that changes rung is drawn anew: the keyboard's focus is handed back to it. */
  const refocus = useRef<Player['id']>(undefined)

  const drag = useDrag<ScaleEntry, Drop>({
    locate: rungAt,
    onDrop(entry, drop) {
      onPlace(entry.person, skillScore(drop.score))
      onSelect(entry.person.player.id)
    },
  })
  const liftedId = drag.active?.item.person.player.id
  const dropScore = drag.active?.drop?.score

  useEffect(() => {
    const id = refocus.current
    if (id === undefined) return
    refocus.current = undefined
    root.current?.querySelector<HTMLElement>(`[data-chip="${id}"]`)?.focus()
  })

  /* Moved from the bar, the player in hand stays in sight. */
  const selectedId = selected?.person.player.id
  const selectedValue = selected?.value
  useEffect(() => {
    if (selectedId === undefined) return
    root.current
      ?.querySelector<HTMLElement>(`[data-chip="${selectedId}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, selectedValue])

  function step(entry: ScaleEntry, by: number): void {
    refocus.current = entry.person.player.id
    /* Nobody rated them yet: the first press puts them in the middle of the group. */
    const to = entry.value === null ? (median ?? neutralScore) : entry.value + by
    onPlace(entry.person, skillScore(to))
    onSelect(entry.person.player.id)
  }

  function chip(entry: ScaleEntry) {
    const id = entry.person.player.id
    return (
      <li key={id} className="pointer-events-auto max-w-full">
        <PlayerChip
          entry={entry}
          selected={id === selectedId}
          lifted={id === liftedId}
          onPress={drag.press}
          onSelect={onSelect}
          onStep={step}
        />
      </li>
    )
  }

  const bands: { band: RatingBand; scores: number[] }[] = []
  for (const score of rungs) {
    const band = ratingBandOf(score)
    const last = bands.at(-1)
    if (last?.band === band) last.scores.push(score)
    else bands.push({ band, scores: [score] })
  }

  return (
    <div
      ref={root}
      data-scroll-y
      className="scroll-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2"
      data-testid="scale-ladder"
    >
      {unrated.length === 0 ? null : (
        <section
          aria-label={intl.formatMessage({ id: 'ratingScale.unrated' }, { count: unrated.length })}
          className="flex flex-col gap-1.5 rounded-xl border border-dashed border-border p-2"
          data-testid="scale-unrated"
        >
          <div className="flex items-center gap-1">
            <p className="text-sm font-semibold">
              <FormattedMessage id="ratingScale.unrated" values={{ count: unrated.length }} />
            </p>
            <FieldHelp
              label={intl.formatMessage({ id: 'ratingScale.unrated' }, { count: unrated.length })}
              help={intl.formatMessage({ id: 'ratingScale.unrated.hint' })}
            />
          </div>
          <ul className="flex flex-wrap gap-1.5">{unrated.map(chip)}</ul>
        </section>
      )}
      {bands.map(({ band, scores }) => (
        <section
          key={band}
          aria-label={intl.formatMessage({ id: `ratingScale.band.${band}` })}
          className={cn('rounded-xl', band === 'typical' && 'bg-surface-muted')}
        >
          <p className="px-2 pt-1.5 text-xs font-semibold text-text-muted">
            <FormattedMessage id={`ratingScale.band.${band}`} />
          </p>
          <ol>
            {scores.map((score) => {
              const here = byScore.get(score) ?? []
              return (
                <li
                  key={score}
                  data-rung={score}
                  role="group"
                  aria-label={intl.formatMessage(
                    { id: 'ratingScale.rung' },
                    { score, count: here.length },
                  )}
                  className={cn(
                    'relative flex min-h-11 items-center gap-2 border-t border-border px-2 md:min-h-9',
                    dropScore === score && 'rounded-lg ring-2 ring-action ring-inset',
                  )}
                >
                  {selected !== undefined && selected.value !== score ? (
                    /* The whole rung is the target. The keyboard moves with the arrows instead. */
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={intl.formatMessage(
                        { id: 'ratingScale.rung.place' },
                        { name: displayName(selected.person.player), score },
                      )}
                      data-testid={`scale-rung-${String(score)}`}
                      className="absolute inset-0 rounded-lg hover:ring-2 hover:ring-border hover:ring-inset"
                      onClick={() => {
                        onPlace(selected.person, skillScore(score))
                      }}
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none relative w-7 shrink-0 text-right text-sm font-semibold text-text-muted tabular-nums"
                  >
                    {score}
                  </span>
                  <ul className="pointer-events-none relative flex min-w-0 flex-1 flex-wrap gap-1.5 py-1">
                    {here.map(chip)}
                  </ul>
                  {score === median ? (
                    <span className="pointer-events-none relative shrink-0 text-xs text-text-muted">
                      <FormattedMessage id="ratingScale.median" />
                    </span>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
      {drag.active ? (
        <DragGhost ghostRef={drag.ghostRef} tilted>
          <div className={cn(chipLook(true), 'shadow-xl')}>
            <PlayerAvatar player={drag.active.item.person.player} size="sm" zoomable={false} />
            <span className="truncate">{displayName(drag.active.item.person.player)}</span>
          </div>
        </DragGhost>
      ) : null}
    </div>
  )
}
