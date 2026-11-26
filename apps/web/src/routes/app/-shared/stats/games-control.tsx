import {
  automaticMinPercent,
  gamesRange,
  inGamesRange,
  mostGames,
  type GamesFilter,
  type GamesRange,
  type GroupStats,
} from '@repo/domain'
import { SlidersHorizontal } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Stepper } from '@/components/ui/stepper'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { automaticGames, sameGames } from './games-filter'

type Preset = { id: string; filter: GamesFilter; label: string }

/**
 * Who the averages and the lists count, by how many games each one played:
 * the usual ranges in one tap, any other in the sheet. Always says what the
 * choice comes to in this period, so a percentage is never a guess.
 */
export function GamesControl({
  stats,
  filter,
  range,
  capped,
  onChange,
}: {
  /** The period's statistics, before any cap. */
  stats: GroupStats
  filter: GamesFilter
  range: GamesRange
  /**
   * Whether this tab honours the maximum. A tab about chosen players has no
   * list to leave anyone out of, so it offers only the minimum.
   */
  capped: boolean
  onChange: (filter: GamesFilter) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const labelId = useId()
  const [editing, setEditing] = useState(false)
  const shown: GamesFilter = capped ? filter : withoutMax(filter)
  const shownRange: GamesRange = capped ? range : { ...range, max: undefined }

  /** A tab that hides the maximum still keeps it for the tabs that use it. */
  function choose(next: GamesFilter): void {
    onChange(capped || filter.max === undefined ? next : { ...next, max: filter.max })
  }

  /* Without a lineup nobody has games, so there is no range to choose. */
  if (range.matches === 0) {
    return (
      <p className="text-sm text-text-muted" data-testid="stats-games">
        <FormattedMessage id="stats.games.noLineups" />
      </p>
    )
  }

  const presets: readonly Preset[] = [
    { id: 'auto', filter: automaticGames, label: intl.formatMessage({ id: 'stats.games.auto' }) },
    ...[25, 50, 75].map((percent) => ({
      id: `${String(percent)}p`,
      filter: { min: { unit: 'share', percent } } satisfies GamesFilter,
      label: intl.formatMessage({ id: 'stats.games.atLeast' }, { share: format.percent(percent) }),
    })),
    ...(capped
      ? [
          {
            id: 'upto50p',
            filter: { max: { unit: 'share', percent: 50 } } satisfies GamesFilter,
            label: intl.formatMessage({ id: 'stats.games.atMost' }, { share: format.percent(50) }),
          },
        ]
      : []),
  ]
  const custom = !presets.some((preset) => sameGames(preset.filter, shown))

  return (
    <div
      className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-4"
      data-testid="stats-games"
    >
      <span id={labelId} className="text-sm font-semibold">
        <FormattedMessage id="stats.games" />
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="scroll-thin -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
      >
        {presets.map((preset) => {
          const active = sameGames(preset.filter, shown)
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              data-testid={`stats-games-${preset.id}`}
              className={chipClass(active)}
              onClick={() => {
                choose(preset.filter)
              }}
            >
              {preset.label}
            </button>
          )
        })}
        <button
          type="button"
          aria-pressed={custom}
          aria-haspopup="dialog"
          data-testid="stats-games-custom"
          className={chipClass(custom)}
          onClick={() => {
            setEditing(true)
          }}
        >
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          <FormattedMessage id="stats.games.custom" />
        </button>
      </div>
      <p className="text-sm text-text-muted" aria-live="polite" data-testid="stats-games-summary">
        <Summary stats={stats} range={shownRange} />
      </p>
      <Sheet
        open={editing}
        onOpenChange={setEditing}
        title={intl.formatMessage({ id: 'stats.games' })}
        description={intl.formatMessage({ id: 'stats.games.sheet.hint' }, { total: range.matches })}
      >
        {/* Mounted when opened, so it starts from the filter on screen. */}
        {editing ? (
          <Editor
            stats={stats}
            current={shown}
            capped={capped}
            onApply={(next) => {
              setEditing(false)
              choose(next)
            }}
          />
        ) : null}
      </Sheet>
    </div>
  )
}

function withoutMax(filter: GamesFilter): GamesFilter {
  return filter.min === undefined ? {} : { min: filter.min }
}

/**
 * "Pelo menos 11 dos 21 jogos · 12 de 18 jogadores na faixa", led by what
 * the automatic minimum means when it is the one in use, so it is never a
 * black box.
 */
function Summary({ stats, range }: { stats: GroupStats; range: GamesRange }) {
  const intl = useIntl()
  const format = useFormat()
  const inside = useMemo(() => {
    let count = 0
    for (const row of stats.players.values()) if (inGamesRange(row.games, range)) count += 1
    return count
  }, [stats.players, range])
  const total = range.matches
  const text =
    range.max === undefined
      ? intl.formatMessage({ id: 'stats.games.range.atLeast' }, { min: range.min, total })
      : range.min <= 1
        ? intl.formatMessage({ id: 'stats.games.range.atMost' }, { max: range.max, total })
        : intl.formatMessage(
            { id: 'stats.games.range.between' },
            { min: range.min, max: range.max, total },
          )
  return (
    <>
      {range.automatic ? (
        <>
          {intl.formatMessage(
            { id: 'stats.games.auto.summary' },
            { share: format.percent(automaticMinPercent), most: mostGames(stats) },
          )}
          {dot}
        </>
      ) : null}
      {text}
      {dot}
      {intl.formatMessage(
        { id: 'stats.games.players' },
        { count: inside, total: stats.players.size },
      )}
    </>
  )
}

type MinKind = 'auto' | 'games' | 'share'
type MaxKind = 'none' | 'games' | 'share'
type Draft = {
  min: { kind: MinKind; games: number; percent: number }
  max: { kind: MaxKind; games: number; percent: number }
}

const percentStep = 5

function draftOf(filter: GamesFilter, range: GamesRange, most: number): Draft {
  /** A count as the nearest step of the period's matches. */
  function share(games: number): number {
    if (range.matches === 0) return 50
    const percent = Math.round((games / range.matches) * (100 / percentStep)) * percentStep
    return Math.min(100, Math.max(percentStep, percent))
  }
  const { min, max } = filter
  return {
    min: {
      kind: min === undefined ? 'auto' : min.unit,
      games: min?.unit === 'games' ? min.games : range.min,
      percent: min?.unit === 'share' ? min.percent : share(range.min),
    },
    max: {
      kind: max === undefined ? 'none' : max.unit,
      games: max?.unit === 'games' ? max.games : Math.max(1, most),
      percent: max?.unit === 'share' ? max.percent : 50,
    },
  }
}

function filterOf(draft: Draft): GamesFilter {
  const filter: GamesFilter = {}
  if (draft.min.kind === 'games') filter.min = { unit: 'games', games: draft.min.games }
  if (draft.min.kind === 'share') filter.min = { unit: 'share', percent: draft.min.percent }
  if (draft.max.kind === 'games') filter.max = { unit: 'games', games: draft.max.games }
  if (draft.max.kind === 'share') filter.max = { unit: 'share', percent: draft.max.percent }
  return filter
}

/**
 * Each end on its own: how it is counted, then how much, with what that comes
 * to in games. Applied with a button, since the two ends are read together.
 */
function Editor({
  stats,
  current,
  capped,
  onApply,
}: {
  stats: GroupStats
  current: GamesFilter
  capped: boolean
  onApply: (filter: GamesFilter) => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const most = Math.max(1, mostGames(stats))
  const [draft, setDraft] = useState<Draft>(() =>
    draftOf(current, gamesRange(current, stats), most),
  )
  const filter = filterOf(draft)
  const range = gamesRange(filter, stats)
  const backwards = range.max !== undefined && range.max < range.min

  function setMin(next: Partial<Draft['min']>): void {
    setDraft((previous) => ({ ...previous, min: { ...previous.min, ...next } }))
  }
  function setMax(next: Partial<Draft['max']>): void {
    setDraft((previous) => ({ ...previous, max: { ...previous.max, ...next } }))
  }

  return (
    <form
      className="flex flex-col gap-5 pb-4"
      data-testid="stats-games-sheet"
      onSubmit={(event) => {
        event.preventDefault()
        if (!backwards) onApply(filter)
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">
          <FormattedMessage id="stats.games.min" />
        </legend>
        <Segmented<MinKind>
          label={intl.formatMessage({ id: 'stats.games.min.unit' })}
          value={draft.min.kind}
          onValueChange={(kind) => {
            setMin({ kind })
          }}
          options={[
            { value: 'auto', label: intl.formatMessage({ id: 'stats.games.unit.auto' }) },
            { value: 'games', label: intl.formatMessage({ id: 'stats.games.unit.games' }) },
            { value: 'share', label: intl.formatMessage({ id: 'stats.games.unit.share' }) },
          ]}
        />
        {draft.min.kind === 'games' ? (
          <Stepper
            label={intl.formatMessage({ id: 'stats.games.min.games' })}
            decreaseLabel={intl.formatMessage({ id: 'stats.games.min.less' })}
            increaseLabel={intl.formatMessage({ id: 'stats.games.min.more' })}
            value={Math.min(draft.min.games, most)}
            min={1}
            max={most}
            onValueChange={(games) => {
              setMin({ games })
            }}
            testId="stats-games-min"
          />
        ) : null}
        {draft.min.kind === 'share' ? (
          <Stepper
            label={intl.formatMessage({ id: 'stats.games.min.share' })}
            decreaseLabel={intl.formatMessage({ id: 'stats.games.min.less' })}
            increaseLabel={intl.formatMessage({ id: 'stats.games.min.more' })}
            value={draft.min.percent}
            min={percentStep}
            max={100}
            step={percentStep}
            onValueChange={(percent) => {
              setMin({ percent })
            }}
            testId="stats-games-min"
          />
        ) : null}
        <p className="text-sm text-text-muted">
          {draft.min.kind === 'auto'
            ? intl.formatMessage(
                { id: 'stats.games.auto.hint' },
                { share: format.percent(automaticMinPercent), count: range.min },
              )
            : draft.min.kind === 'share'
              ? intl.formatMessage({ id: 'stats.games.equals' }, { count: range.min })
              : null}
        </p>
      </fieldset>

      {capped ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">
            <FormattedMessage id="stats.games.max" />
          </legend>
          <Segmented<MaxKind>
            label={intl.formatMessage({ id: 'stats.games.max.unit' })}
            value={draft.max.kind}
            onValueChange={(kind) => {
              setMax({ kind })
            }}
            options={[
              { value: 'none', label: intl.formatMessage({ id: 'stats.games.unit.none' }) },
              { value: 'games', label: intl.formatMessage({ id: 'stats.games.unit.games' }) },
              { value: 'share', label: intl.formatMessage({ id: 'stats.games.unit.share' }) },
            ]}
          />
          {draft.max.kind === 'games' ? (
            <Stepper
              label={intl.formatMessage({ id: 'stats.games.max.games' })}
              decreaseLabel={intl.formatMessage({ id: 'stats.games.max.less' })}
              increaseLabel={intl.formatMessage({ id: 'stats.games.max.more' })}
              value={draft.max.games}
              min={1}
              max={Math.max(most, draft.max.games)}
              onValueChange={(games) => {
                setMax({ games })
              }}
              testId="stats-games-max"
            />
          ) : null}
          {draft.max.kind === 'share' ? (
            <Stepper
              label={intl.formatMessage({ id: 'stats.games.max.share' })}
              decreaseLabel={intl.formatMessage({ id: 'stats.games.max.less' })}
              increaseLabel={intl.formatMessage({ id: 'stats.games.max.more' })}
              value={draft.max.percent}
              min={percentStep}
              max={100}
              step={percentStep}
              onValueChange={(percent) => {
                setMax({ percent })
              }}
              testId="stats-games-max"
            />
          ) : null}
          <p className="text-sm text-text-muted">
            {range.max === undefined
              ? intl.formatMessage({ id: 'stats.games.none.hint' })
              : draft.max.kind === 'share'
                ? intl.formatMessage({ id: 'stats.games.equals' }, { count: range.max })
                : null}
          </p>
        </fieldset>
      ) : null}

      <div
        className="rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm"
        aria-live="polite"
        data-testid="stats-games-preview"
      >
        {backwards ? (
          <p className="font-semibold text-danger">
            <FormattedMessage id="stats.games.backwards" />
          </p>
        ) : (
          <Preview stats={stats} range={range} />
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            onApply(automaticGames)
          }}
          data-testid="stats-games-reset"
        >
          <FormattedMessage id="stats.games.reset" />
        </Button>
        <Button type="submit" disabled={backwards} data-testid="stats-games-apply">
          <FormattedMessage id="stats.games.apply" />
        </Button>
      </div>
    </form>
  )
}

function Preview({ stats, range }: { stats: GroupStats; range: GamesRange }) {
  const nobody = useMemo(
    () => ![...stats.players.values()].some((row) => inGamesRange(row.games, range)),
    [stats.players, range],
  )
  return (
    <>
      <p>
        <Summary stats={stats} range={range} />
      </p>
      {nobody ? (
        <p className="mt-1 font-semibold">
          <FormattedMessage id="stats.games.empty" />
        </p>
      ) : null}
    </>
  )
}
