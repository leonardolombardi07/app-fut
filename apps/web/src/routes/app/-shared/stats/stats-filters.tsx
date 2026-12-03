import {
  type Competition,
  type GamesFilter,
  type GamesRange,
  type GroupStats,
  type Session,
} from '@repo/domain'
import { CalendarRange, ChevronDown, CircleHelp, Search, SlidersHorizontal } from 'lucide-react'
import { useId, useMemo, useState, type ReactElement, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { Popover } from '@/components/ui/popover'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { colon, dot, space } from '@/lib/punctuation'
import { ActiveFilter, SmallChip } from '../data-table/chips'
import { GamesOptions, GamesSheet, useGamesLabel, useSummaryText } from './games-control'
import { automaticGames, sameGames } from './games-filter'
import { paramOf, samePeriod, type Period } from './period'
import { PeriodSheet } from './period-sheet'
import { allSources, allows, type Choice, type Sources, type Weekday } from './scope'
import { type SourceOptions } from './use-stats'

/*
 * The statistics' filters, laid out the way shops and analytics tools lay out
 * many facets. Wide: one button per facet in a row, each showing its value and
 * opening its options beside it, applied as they are touched. Phone: one
 * "Filtros" button with the count of what is on, opening every facet in a
 * sheet, and the facets that are on as chips that take themselves off. A
 * facet only shows where it has something to choose, and only where the view
 * reads it: the participation one only on tabs that rank.
 */

export type PeriodFacet = {
  value: Period
  /** The period chips: years, the last twelve months, everything. */
  options: readonly { period: Period; label: string }[]
  /** What the chosen period is called, a range's dates included. */
  label: string
  /** The address's default, which counts as no filter. */
  fallback: Period
  onChange: (period: Period) => void
}

export type SourcesFacet = {
  value: Sources
  options: SourceOptions
  onChange: (sources: Sources) => void
}

export type GamesFacet = {
  /** The period's statistics, before any cap. */
  stats: GroupStats
  filter: GamesFilter
  range: GamesRange
  onChange: (filter: GamesFilter) => void
}

type Item<Id extends string> = { id: Id; label: string; detail?: string }

export function StatsFilters({
  period,
  sources,
  games,
  onClear,
  summary = true,
}: {
  period?: PeriodFacet
  sources?: SourcesFacet
  games?: GamesFacet
  /** Everything back to its default, in one step: several changes at once would race. */
  onClear: () => void
  /** The help saying what the games range comes to, beside its facet. Off in a condensed header. */
  summary?: boolean
}) {
  const intl = useIntl()
  const format = useFormat()
  const [sheet, setSheet] = useState(false)
  const [custom, setCustom] = useState(false)
  const [customGames, setCustomGames] = useState(false)
  const labels = {
    period: intl.formatMessage({ id: 'stats.period' }),
    sessions: intl.formatMessage({ id: 'stats.filters.sessions' }),
    competitions: intl.formatMessage({ id: 'stats.filters.competitions' }),
    weekdays: intl.formatMessage({ id: 'stats.filters.weekdays' }),
    games: intl.formatMessage({ id: 'stats.games' }),
  }
  const gamesLabel = useGamesLabel(games?.filter ?? automaticGames, games?.range ?? emptyRange)
  /* Behind a help button, not a line always in sight: it is read once, then it is noise. */
  const gamesHelp =
    summary && games && games.range.days > 0 ? (
      <GamesHelp stats={games.stats} range={games.range} label={labels.games} />
    ) : null

  const sessionItems = useMemo(
    (): readonly Item<Session['id']>[] =>
      (sources?.options.sessions ?? []).map((session) => ({
        id: session.id,
        label: session.name ?? format.shortDay(session.startsAt),
        ...(session.name === undefined ? {} : { detail: format.shortDay(session.startsAt) }),
      })),
    [sources?.options.sessions, format],
  )
  const competitionItems = useMemo(
    (): readonly Item<Competition['id']>[] =>
      (sources?.options.competitions ?? []).map((competition) => ({
        id: competition.id,
        label: competition.name,
      })),
    [sources?.options.competitions],
  )

  function weekdayName(day: Weekday, style: 'short' | 'long'): string {
    /* 1 January 2023 was a Sunday, so the day of the month says the weekday. */
    return intl.formatDate(new Date(2023, 0, 1 + day), { weekday: style })
  }

  const value = sources?.value ?? allSources
  /*
   * Peladas and championships are always offered, even when the period has
   * none of one: the facet says so, rather than leaving people to wonder
   * whether championships count at all.
   */
  const showSessions = sources !== undefined
  const showCompetitions = sources !== undefined
  const showWeekdays =
    sources !== undefined && (sources.options.weekdays.length > 1 || value.weekdays.size > 0)

  const periodOn = period !== undefined && !samePeriod(period.value, period.fallback)
  const gamesOn = games !== undefined && !sameGames(games.filter, automaticGames)
  const count =
    Number(periodOn) +
    Number(value.sessions.kind !== 'all') +
    Number(value.competitions.kind !== 'all') +
    Number(value.weekdays.size > 0) +
    Number(gamesOn)

  function choiceText<Id extends string>(
    choice: Choice<Id>,
    items: readonly Item<Id>[],
    gender: 'f' | 'm',
  ): string {
    if (items.length === 0 && choice.kind === 'all') {
      return intl.formatMessage({
        id: gender === 'f' ? 'stats.filters.nothing.f' : 'stats.filters.nothing.m',
      })
    }
    switch (choice.kind) {
      case 'all':
        return intl.formatMessage({
          id: gender === 'f' ? 'stats.filters.all.f' : 'stats.filters.all.m',
        })
      case 'none':
        return intl.formatMessage({
          id: gender === 'f' ? 'stats.filters.none.f' : 'stats.filters.none.m',
        })
      case 'some':
        return intl.formatMessage(
          { id: 'stats.filters.some' },
          { count: items.filter((item) => choice.ids.has(item.id)).length, total: items.length },
        )
    }
  }
  const weekdaysText =
    value.weekdays.size === 0
      ? intl.formatMessage({ id: 'stats.filters.all.m' })
      : intl.formatList(
          [...value.weekdays].sort().map((day) => weekdayName(day, 'short')),
          { type: 'conjunction', style: 'narrow' },
        )


  function periodPanel(close: () => void): ReactNode {
    if (!period) return null
    /* A month preset is a range too, but it is picked by its own chip. */
    const customRange =
      period.value.kind === 'range' &&
      !period.options.some((option) => samePeriod(option.period, period.value))
    return (
      <div className="flex flex-wrap gap-2" data-testid="stats-filter-period-options">
        {period.options.map((option) => {
          const active = samePeriod(option.period, period.value)
          return (
            <button
              key={paramOf(option.period)}
              type="button"
              aria-pressed={active}
              data-testid={`stats-period-${paramOf(option.period)}`}
              className={chipClass(active)}
              onClick={() => {
                period.onChange(option.period)
                close()
              }}
            >
              {option.label}
            </button>
          )
        })}
        <button
          type="button"
          aria-pressed={customRange}
          aria-haspopup="dialog"
          data-testid="stats-period-custom"
          className={chipClass(customRange)}
          onClick={() => {
            close()
            setCustom(true)
          }}
        >
          <CalendarRange aria-hidden="true" className="size-4" />
          {customRange
            ? period.label
            : intl.formatMessage({ id: 'stats.period.custom' })}
        </button>
      </div>
    )
  }

  const sessionsPanel = sources ? (
    <ChoiceList
      kind="sessions"
      choice={value.sessions}
      items={sessionItems}
      empty={intl.formatMessage({ id: 'stats.filters.sessions.empty' })}
      search={intl.formatMessage({ id: 'stats.filters.search.sessions' })}
      allLabel={intl.formatMessage({ id: 'stats.filters.all.f' })}
      noneLabel={intl.formatMessage({ id: 'stats.filters.none.f' })}
      onChange={(next) => {
        sources.onChange({ ...value, sessions: next })
      }}
    />
  ) : null
  const competitionsPanel = sources ? (
    <ChoiceList
      kind="competitions"
      choice={value.competitions}
      items={competitionItems}
      empty={intl.formatMessage({ id: 'stats.filters.competitions.empty' })}
      search={intl.formatMessage({ id: 'stats.filters.search.competitions' })}
      allLabel={intl.formatMessage({ id: 'stats.filters.all.m' })}
      noneLabel={intl.formatMessage({ id: 'stats.filters.none.m' })}
      onChange={(next) => {
        sources.onChange({ ...value, competitions: next })
      }}
    />
  ) : null
  const weekdaysPanel = sources ? (
    <div className="flex flex-wrap gap-2" data-testid="stats-filter-weekdays-options">
      {sources.options.weekdays.map((day) => {
        const active = value.weekdays.has(day)
        return (
          <button
            key={day}
            type="button"
            aria-pressed={active}
            data-testid={`stats-weekday-${String(day)}`}
            className={chipClass(active)}
            onClick={() => {
              const next = new Set(value.weekdays)
              if (active) next.delete(day)
              else next.add(day)
              sources.onChange({ ...value, weekdays: next })
            }}
          >
            {weekdayName(day, 'long')}
          </button>
        )
      })}
    </div>
  ) : null
  function gamesPanel(close: () => void): ReactNode {
    if (!games) return null
    return (
      <GamesOptions
        stats={games.stats}
        filter={games.filter}
        range={games.range}
        onChange={games.onChange}
        onCustom={() => {
          close()
          setCustomGames(true)
        }}
      />
    )
  }

  /** The facets that are on, said in words, each taking itself off. */
  const active: { id: string; text: string; remove: () => void }[] = [
    ...(period && periodOn
      ? [
          {
            id: 'period',
            text: period.label,
            remove: () => {
              period.onChange(period.fallback)
            },
          },
        ]
      : []),
    ...(sources && value.sessions.kind !== 'all'
      ? [
          {
            id: 'sessions',
            text: `${labels.sessions}${colon}${choiceText(value.sessions, sessionItems, 'f')}`,
            remove: () => {
              sources.onChange({ ...value, sessions: { kind: 'all' } })
            },
          },
        ]
      : []),
    ...(sources && value.competitions.kind !== 'all'
      ? [
          {
            id: 'competitions',
            text: `${labels.competitions}${colon}${choiceText(value.competitions, competitionItems, 'm')}`,
            remove: () => {
              sources.onChange({ ...value, competitions: { kind: 'all' } })
            },
          },
        ]
      : []),
    ...(sources && value.weekdays.size > 0
      ? [
          {
            id: 'weekdays',
            text: weekdaysText,
            remove: () => {
              sources.onChange({ ...value, weekdays: new Set() })
            },
          },
        ]
      : []),
    ...(games && gamesOn
      ? [
          {
            id: 'games',
            text: gamesLabel,
            remove: () => {
              games.onChange(automaticGames)
            },
          },
        ]
      : []),
  ]

  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="stats-filters">
      {/* Wide: every facet in one row, its value on its button. */}
      <div className="hidden flex-wrap items-center gap-2 md:flex">
        {period ? (
          <Facet id="period" label={labels.period} value={period.label} on={periodOn} align="start">
            {periodPanel}
          </Facet>
        ) : null}
        {showSessions ? (
          <Facet
            id="sessions"
            label={labels.sessions}
            value={choiceText(value.sessions, sessionItems, 'f')}
            on={value.sessions.kind !== 'all'}
          >
            {() => sessionsPanel}
          </Facet>
        ) : null}
        {showCompetitions ? (
          <Facet
            id="competitions"
            label={labels.competitions}
            value={choiceText(value.competitions, competitionItems, 'm')}
            on={value.competitions.kind !== 'all'}
          >
            {() => competitionsPanel}
          </Facet>
        ) : null}
        {showWeekdays ? (
          <Facet
            id="weekdays"
            label={labels.weekdays}
            value={weekdaysText}
            on={value.weekdays.size > 0}
          >
            {() => weekdaysPanel}
          </Facet>
        ) : null}
        {games ? (
          <span className="inline-flex items-center gap-1">
            <Facet id="games" label={labels.games} value={gamesLabel} on={gamesOn} wide>
              {gamesPanel}
            </Facet>
            {gamesHelp}
          </span>
        ) : null}
        {count > 0 ? (
          <button
            type="button"
            data-testid="stats-filters-clear"
            className="inline-flex min-h-9 items-center px-2 text-sm font-semibold underline underline-offset-4"
            onClick={onClear}
          >
            <FormattedMessage id="stats.filters.clear" />
          </button>
        ) : null}
      </div>

      {/* Phone: one button for all of them, and what is on in a row that scrolls sideways. */}
      <div className="scroll-strip -mx-4 flex min-w-0 items-center gap-2 overflow-x-auto px-4 md:hidden">
        <button
          type="button"
          aria-haspopup="dialog"
          data-testid="stats-filters-open"
          className={cn(chipClass(count > 0), 'shrink-0')}
          onClick={() => {
            setSheet(true)
          }}
        >
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          <FormattedMessage id="stats.filters" />
          {count > 0 ? (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-on-action text-xs text-action tabular-nums">
              {count}
              <span className="sr-only">
                {space}
                <FormattedMessage id="stats.filters.active" values={{ count }} />
              </span>
            </span>
          ) : null}
        </button>
        {period && !periodOn ? (
          /* The period in force is always in sight, even the default one. */
          <button
            type="button"
            aria-haspopup="dialog"
            data-testid="stats-filters-period"
            className={cn(chipClass(false), 'shrink-0')}
            onClick={() => {
              setSheet(true)
            }}
          >
            <span className="sr-only">
              {labels.period}
              {colon}
            </span>
            {period.label}
          </button>
        ) : null}
        {active.map((filter) => (
          <ActiveFilter
            key={filter.id}
            testId={`stats-filters-active-${filter.id}`}
            onRemove={filter.remove}
          >
            {filter.text}
          </ActiveFilter>
        ))}
        {gamesHelp}
      </div>

      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={sheet}
        onOpenChange={setSheet}
        phone="full"
        title={intl.formatMessage({ id: 'stats.filters' })}
        testId="stats-filters-sheet"
        footer={
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="shrink-0"
              disabled={count === 0}
              onClick={onClear}
              data-testid="stats-filters-sheet-clear"
            >
              <FormattedMessage id="stats.filters.clear" />
            </Button>
            <Button
              className="min-w-0 flex-1"
              onClick={() => {
                setSheet(false)
              }}
              data-testid="stats-filters-done"
            >
              <FormattedMessage id="stats.filters.done" />
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-6">
          {period ? (
            <Section title={labels.period}>
              {periodPanel(() => {
                /* The sheet stays open: the next facet is one scroll away. */
              })}
            </Section>
          ) : null}
          {showSessions ? <Section title={labels.sessions}>{sessionsPanel}</Section> : null}
          {showCompetitions ? (
            <Section title={labels.competitions}>{competitionsPanel}</Section>
          ) : null}
          {showWeekdays ? <Section title={labels.weekdays}>{weekdaysPanel}</Section> : null}
          {games ? (
            <Section title={labels.games}>
              {gamesPanel(() => {
                /* The sheet stays open under the range's own sheet. */
              })}
            </Section>
          ) : null}
        </div>
      </Sheet>

      {games ? (
        <GamesSheet
          open={customGames}
          onOpenChange={setCustomGames}
          stats={games.stats}
          filter={games.filter}
          range={games.range}
          onChange={games.onChange}
        />
      ) : null}
      {period ? (
        <PeriodSheet
          open={custom}
          onOpenChange={setCustom}
          current={period.value}
          onApply={(next) => {
            setCustom(false)
            period.onChange(next)
          }}
        />
      ) : null}
    </div>
  )
}

/** What the games range comes to, a tap away: who it counts, out of how many. */
function GamesHelp({
  stats,
  range,
  label,
}: {
  stats: GroupStats
  range: GamesRange
  label: string
}) {
  const intl = useIntl()
  const text = useSummaryText(stats, range)
  return (
    <Popover
      openOnHover
      align="start"
      title={label}
      className="w-72 text-sm leading-relaxed"
      trigger={
        <button
          type="button"
          data-testid="stats-filters-games-help"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted hover:text-text focus-visible:text-text md:size-9"
        >
          <CircleHelp aria-hidden="true" className="size-4" />
          <span className="sr-only">{intl.formatMessage({ id: 'field.help' }, { label })}</span>
        </button>
      }
    >
      <p className="text-text-muted" data-testid="stats-filters-games-summary">
        {text}
      </p>
    </Popover>
  )
}

const emptyRange: GamesRange = { min: 1, max: undefined, days: 0, automatic: true }

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="font-semibold">
        {title}
      </h3>
      {children}
    </section>
  )
}

/** One facet's button, showing its value, and its options beside it. */
function Facet({
  id,
  label,
  value,
  on,
  align = 'start',
  wide = false,
  children,
}: {
  id: string
  label: string
  value: string
  /** Set away from its default. */
  on: boolean
  align?: 'start' | 'end'
  /** For options that need more room than a list. */
  wide?: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const trigger: ReactElement<Record<string, unknown>> = (
    <button type="button" data-testid={`stats-filter-${id}`} className={chipClass(on)}>
      <span className={cn('font-normal', on ? 'text-on-action' : 'text-text-muted')}>
        {label}
        <span className="sr-only">{colon}</span>
      </span>
      <span className="max-w-48 truncate">{value}</span>
      <ChevronDown aria-hidden="true" className="size-4" />
    </button>
  )
  return (
    <Popover
      trigger={trigger}
      title={label}
      align={align}
      open={open}
      onOpenChange={setOpen}
      className={wide ? 'w-md' : 'w-80'}
    >
      {children(() => {
        setOpen(false)
      })}
    </Popover>
  )
}

/**
 * All of a kind, none, or some, picked from a list with boxes. Every box is
 * ticked while all count, so taking one out is one tap; ticking the last one
 * back is "all" again, so a new pelada is counted when it is played.
 */
function ChoiceList<Id extends string>({
  kind,
  choice,
  items,
  empty,
  search,
  allLabel,
  noneLabel,
  onChange,
}: {
  kind: string
  choice: Choice<Id>
  items: readonly Item<Id>[]
  empty: string
  search: string
  allLabel: string
  noneLabel: string
  onChange: (choice: Choice<Id>) => void
}) {
  const [query, setQuery] = useState('')
  const searchId = useId()
  if (items.length === 0) return <p className="text-sm text-text-muted">{empty}</p>
  const needle = fold(query.trim())
  const shown =
    needle === ''
      ? items
      : items.filter((item) => fold(`${item.label} ${item.detail ?? ''}`).includes(needle))

  function toggle(id: Id): void {
    /* Picks outside the period are dropped: they would count for nothing here. */
    const picked = new Set(items.filter((item) => allows(choice, item.id)).map((item) => item.id))
    if (picked.has(id)) picked.delete(id)
    else picked.add(id)
    onChange(
      picked.size === items.length
        ? { kind: 'all' }
        : picked.size === 0
          ? { kind: 'none' }
          : { kind: 'some', ids: picked },
    )
  }

  return (
    <div className="flex flex-col gap-2" data-testid={`stats-filter-${kind}-options`}>
      <div className="flex gap-1.5">
        <SmallChip
          active={choice.kind === 'all'}
          testId={`stats-filter-${kind}-all`}
          onClick={() => {
            onChange({ kind: 'all' })
          }}
        >
          {allLabel}
        </SmallChip>
        <SmallChip
          active={choice.kind === 'none'}
          testId={`stats-filter-${kind}-none`}
          onClick={() => {
            onChange({ kind: 'none' })
          }}
        >
          {noneLabel}
        </SmallChip>
      </div>
      {items.length > 6 ? (
        <div className="relative">
          <label htmlFor={searchId} className="sr-only">
            {search}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
          />
          <input
            id={searchId}
            type="text"
            role="searchbox"
            autoComplete="off"
            value={query}
            placeholder={search}
            data-testid={`stats-filter-${kind}-search`}
            className="min-h-11 w-full rounded-full border border-border bg-surface pr-3 pl-9 text-base text-text placeholder:text-text-muted md:min-h-9 md:text-sm"
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
        </div>
      ) : null}
      <ul className="flex flex-col">
        {shown.map((item) => (
          <li key={item.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-surface-muted md:min-h-9">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-action"
                checked={allows(choice, item.id)}
                data-testid={`stats-filter-${kind}-${item.id}`}
                onChange={() => {
                  toggle(item.id)
                }}
              />
              <span className="min-w-0 flex-1 truncate text-sm">{item.label}</span>
              {item.detail === undefined ? null : (
                <span className="shrink-0 text-xs text-text-muted">{item.detail}</span>
              )}
            </label>
          </li>
        ))}
      </ul>
      {shown.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="stats.filters.noMatch" />
        </p>
      ) : null}
    </div>
  )
}

/** Accents and case ignored, as the tables' search does. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/**
 * What a selection leaves out, in a few words for a shared card's label
 * ("Sem campeonatos · qui."), or nothing when everything counts.
 */
export function useSourcesLabel(sources: Sources, options: SourceOptions): string | undefined {
  const intl = useIntl()
  const parts: string[] = []
  const { sessions, competitions } = sources
  if (sessions.kind !== 'all') {
    parts.push(
      intl.formatMessage(
        { id: 'stats.filters.label.sessions' },
        {
          kind: sessions.kind,
          count:
            sessions.kind === 'some'
              ? options.sessions.filter((session) => sessions.ids.has(session.id)).length
              : 0,
        },
      ),
    )
  }
  if (competitions.kind !== 'all') {
    const picked =
      competitions.kind === 'some'
        ? options.competitions.filter((competition) => competitions.ids.has(competition.id))
        : []
    parts.push(
      picked.length > 0 && picked.length <= 2
        ? intl.formatList(
            picked.map((competition) => competition.name),
            { type: 'conjunction' },
          )
        : intl.formatMessage(
            { id: 'stats.filters.label.competitions' },
            { kind: competitions.kind, count: picked.length },
          ),
    )
  }
  if (sources.weekdays.size > 0) {
    parts.push(
      intl.formatList(
        [...sources.weekdays]
          .sort()
          .map((day) => intl.formatDate(new Date(2023, 0, 1 + day), { weekday: 'short' })),
        { type: 'conjunction', style: 'narrow' },
      ),
    )
  }
  return parts.length === 0 ? undefined : parts.join(dot)
}
