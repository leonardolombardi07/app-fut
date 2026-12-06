import {
  AttributeGroup,
  Line,
  capPlayers,
  chosenGames,
  gamesRange,
  groupValue,
  lineOf,
  type GamesFilter,
  type Player,
  type PlayerStats,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { chipClass } from '@/components/ui/chip'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { FieldHelp } from '@/components/ui/field'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { now, useGroup, useGroupInsights, useMemberships, useNow, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { pageHead } from '@/lib/head'
import { space } from '@/lib/punctuation'
import { PlayerRow } from '../../../-shared/player-row'
import { ResultRecord } from '../../../-shared/result-disc'
import { Screen } from '../../../-shared/screen'
import { shownScore } from '../../../-shared/skill/score-chip'
import { automaticGames, gamesOf, gamesParamOf } from '../../../-shared/stats/games-filter'
import { paramOf, periodOf, samePeriod, type Period } from '../../../-shared/stats/period'
import { periodOptions } from '../../../-shared/stats/period-options'
import {
  allSources,
  sourcesCount,
  sourcesOf,
  sourcesParams,
  type Sources,
} from '../../../-shared/stats/scope'
import { ScopeSearch } from '../../../-shared/stats/scope-search'
import { StatsFilters } from '../../../-shared/stats/stats-filters'
import { useStats } from '../../../-shared/stats/use-stats'

/**
 * Each tab is one ranking. The overall rating, the attribute groups and the
 * positions come from the ratings; the rest from the results.
 */
const View = z.enum([
  'rating',
  'attributes',
  'position',
  'goals',
  'assists',
  'wins',
  'games',
  'presence',
])
type View = z.infer<typeof View>

/* Who counts is the statistics' own filters, from the same schema, so a link carries them over. */
const Search = ScopeSearch.extend({
  aba: View.optional().catch(undefined),
  /** The attribute group the Atributos tab ranks by. */
  atributo: AttributeGroup.optional().catch(undefined),
  /** The line the Posicao tab ranks within. */
  linha: Line.optional().catch(undefined),
})

export const Route = createFileRoute('/app/grupo/$groupId/ranking/')({
  validateSearch: Search,
  head: () => pageHead({ title: 'meta.group.ranking.title' }),
  component: RankingScreen,
})

const viewLabel: Record<View, MessageKey> = {
  rating: 'ranking.sort.rating',
  attributes: 'ranking.tab.attributes',
  position: 'ranking.tab.position',
  goals: 'ranking.sort.goals',
  assists: 'ranking.tab.assists',
  wins: 'ranking.sort.wins',
  games: 'ranking.sort.games',
  presence: 'ranking.tab.presence',
}

/** What each tab's big number says, for a screen reader. */
const rowLabel: Record<View, MessageKey> = {
  rating: 'ranking.row.rating',
  attributes: 'ranking.row.rating',
  position: 'ranking.row.rating',
  goals: 'ranking.row.goals',
  assists: 'ranking.row.assists',
  wins: 'ranking.row.wins',
  games: 'ranking.row.games',
  presence: 'ranking.row.presence',
}

/** Results' tabs read a number from the player's row in the filtered numbers; the rest read a score. */
const fromRecord = {
  goals: (record) => record.goals,
  assists: (record) => record.assists,
  wins: (record) => record.won,
  games: (record) => record.games,
  presence: (record) => record.sessions,
} as const satisfies Partial<Record<View, (record: PlayerStats) => number>>

/**
 * Without a period in the address it is all time: the general ranking is
 * everyone's, where the statistics default to this year.
 */
const allTime: Period = { kind: 'all' }

function isScore(view: View): view is 'rating' | 'attributes' | 'position' {
  return view === 'rating' || view === 'attributes' || view === 'position'
}

/** Beside the main number where there is room: a fixed few, never the tab's own. */
const besideKeys = ['rating', 'goals', 'games'] as const

type Row = {
  player: Player
  record: PlayerStats | undefined
  rating: number | null
  value: number
  place: number
}

/** Best first; equal values share a place (1, 2, 2, 4), then the rating orders them. */
function placed(entries: readonly Omit<Row, 'place'>[]): Row[] {
  const sorted = [...entries].sort(
    (a, b) => b.value - a.value || (b.rating ?? -1) - (a.rating ?? -1),
  )
  const rows: Row[] = []
  for (const [index, entry] of sorted.entries()) {
    const previous = rows.at(-1)
    rows.push({ ...entry, place: previous?.value === entry.value ? previous.place : index + 1 })
  }
  return rows
}

function RankingScreen() {
  const intl = useIntl()
  const format = useFormat()
  const { groupId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const group = useGroup(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  /* Computed once here and passed down. */
  const insights = useGroupInsights(groupId)
  const at = useNow()
  const view = search.aba ?? 'rating'
  const attribute = search.atributo ?? 'pace'
  const line = search.linha ?? 'forward'
  const { periodo, peladas, campeonatos, dias, jogos } = search
  /* Stable while the address is, so the numbers are not recomputed on every render. */
  const period = useMemo(
    () => (periodo === undefined ? allTime : periodOf(periodo, new Date(now()))),
    [periodo],
  )
  const sources = useMemo(
    () => sourcesOf({ peladas, campeonatos, dias }),
    [peladas, campeonatos, dias],
  )
  const games = useMemo(() => gamesOf(jogos), [jogos])
  const { stats, years, options } = useStats(groupId, insights, period, sources, 'players')
  const needed = useMemo(() => gamesRange(games, stats), [games, stats])
  const listed = useMemo(() => capPlayers(stats, needed.max), [stats, needed.max])
  /* Any filter on: the scores rank only who played in it, enough times. */
  const scoped = !samePeriod(period, allTime) || sourcesCount(sources) > 0 || chosenGames(games)

  function go(next: z.input<typeof Search>): void {
    void navigate({
      search: (previous) => ({ ...previous, ...next }),
      replace: true,
      resetScroll: false,
    })
  }

  function filter(next: { period?: Period; sources?: Sources; games?: GamesFilter }): void {
    go({
      ...(next.period === undefined
        ? {}
        : { periodo: samePeriod(next.period, allTime) ? undefined : paramOf(next.period) }),
      ...(next.sources === undefined ? {} : sourcesParams(next.sources)),
      ...(next.games === undefined ? {} : { jogos: gamesParamOf(next.games) }),
    })
  }

  function clear(): void {
    filter({ period: allTime, sources: allSources, games: automaticGames })
  }

  /* Only the open tab's ranking is computed. */
  const rows = useMemo(() => {
    const entries = memberships.flatMap((membership) => {
      const player = players.get(membership.playerId)
      if (!player) return []
      const record = listed.players.get(membership.playerId)
      const rating = shownScore(insights.ratings.get(membership.playerId))
      const base = { player, record, rating }
      if (isScore(view)) {
        /* A score needs no games, until a filter asks who played. */
        if (scoped && (record === undefined || record.days < needed.min)) return []
      } else {
        /* A count of nothing is no achievement, as in the statistics' rankings. */
        const value = record === undefined ? 0 : fromRecord[view](record)
        return record === undefined || value <= 0 ? [] : [{ ...base, value }]
      }
      /* Unknown is not zero: whoever has no number for this tab is left out. */
      if (view === 'rating') return rating === null ? [] : [{ ...base, value: rating }]
      if (view === 'attributes') {
        const value = groupValue(membership.attributes, attribute)
        return value === null ? [] : [{ ...base, value }]
      }
      /* The position tab: the overall, within one line. */
      return rating === null || lineOf(player.position) !== line ? [] : [{ ...base, value: rating }]
    })
    return placed(entries)
  }, [memberships, players, insights.ratings, listed, scoped, needed.min, view, attribute, line])

  function shown(row: Row, key: View): string {
    if (isScore(key)) return format.score(key === view ? row.value : row.rating)
    return row.record === undefined ? format.score(null) : String(fromRecord[key](row.record))
  }

  const items = View.options.map((value) => ({
    value,
    label: intl.formatMessage({ id: viewLabel[value] }),
    testId: `ranking-tab-${value}`,
  }))

  const empty: Record<View, MessageKey> = {
    rating: 'ranking.empty.rating',
    attributes: 'attribute.info.ranking.empty',
    position: 'ranking.empty.position',
    goals: 'ranking.empty.title',
    assists: 'ranking.empty.title',
    wins: 'ranking.empty.title',
    games: 'ranking.empty.title',
    presence: 'ranking.empty.title',
  }

  const today = new Date(at)
  const periods = periodOptions(intl, today, years)
  const periodLabel =
    periods.find((option) => samePeriod(option.period, period))?.label ??
    (period.kind === 'range'
      ? intl.formatMessage(
          { id: 'stats.period.range' },
          { from: format.date(dayInstant(period.from)), to: format.date(dayInstant(period.to)) },
        )
      : '')
  const title = intl.formatMessage({ id: 'ranking.title' })

  return (
    <Screen
      group={group}
      title={title}
      /* How the notes are made, behind a "?": read once, then it is noise. */
      actions={
        <FieldHelp
          label={title}
          help={`${intl.formatMessage({ id: 'ranking.transparent' })}${space}${intl.formatMessage({ id: 'ranking.quality' })}`}
        />
      }
      /* Back to where it was opened from; a shared link lands back on the statistics it hangs off. */
      back={{
        to: '/app/grupo/$groupId/jogadores',
        params: { groupId },
        search: { aba: 'rankings' },
      }}
    >
      <Tabs
        label={intl.formatMessage({ id: 'ranking.sort' })}
        value={view}
        onValueChange={(next) => {
          go({ aba: next === 'rating' ? undefined : next })
        }}
        items={items}
      >
        {/* The same filters as the statistics' rankings, from the same address. */}
        <div className="pt-3">
          <StatsFilters
            period={{
              value: period,
              options: periods,
              label: periodLabel,
              fallback: allTime,
              onChange: (next) => {
                filter({ period: next })
              },
            }}
            sources={{
              value: sources,
              options,
              onChange: (next) => {
                filter({ sources: next })
              },
            }}
            games={{
              stats,
              filter: games,
              range: needed,
              onChange: (next) => {
                filter({ games: next })
              },
            }}
            onClear={clear}
          />
        </div>
        {items.map((item) => (
          <TabPanel key={item.value} value={item.value} className="flex flex-col gap-3 pt-3">
            {item.value === view ? (
              <>
                {view === 'attributes' ? (
                  <Choices
                    label={intl.formatMessage({ id: 'ranking.attribute' })}
                    testId="ranking-attribute"
                    value={attribute}
                    options={AttributeGroup.options.map((each) => ({
                      value: each,
                      label: intl.formatMessage({ id: `attribute.group.${each}` }),
                    }))}
                    onChange={(next) => {
                      go({ atributo: next })
                    }}
                  />
                ) : null}
                {view === 'position' ? (
                  <Choices
                    label={intl.formatMessage({ id: 'ranking.line' })}
                    testId="ranking-line"
                    value={line}
                    options={Line.options.map((each) => ({
                      value: each,
                      label: intl.formatMessage({ id: `line.${each}` }),
                    }))}
                    onChange={(next) => {
                      go({ linha: next })
                    }}
                  />
                ) : null}
                {rows.length === 0 ? (
                  <EmptyState
                    title={intl.formatMessage({ id: scoped ? 'stats.period.empty' : empty[view] })}
                    {...(scoped || isScore(view)
                      ? {}
                      : { description: intl.formatMessage({ id: 'ranking.empty.description' }) })}
                    {...(scoped
                      ? {
                          action: (
                            <Button variant="secondary" onClick={clear}>
                              {intl.formatMessage({ id: 'stats.period.seeAll' })}
                            </Button>
                          ),
                        }
                      : {})}
                  />
                ) : (
                  <ol className="divide-y divide-border" data-testid="ranking-list">
                    {rows.map((row) => (
                      <PlayerRow
                        key={row.player.id}
                        player={row.player}
                        leading={
                          <span className="w-6 shrink-0 text-center font-display text-xl text-text-muted tabular-nums">
                            {row.place}
                          </span>
                        }
                        detail={
                          row.record === undefined ? undefined : (
                            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                              <FormattedMessage
                                id="ranking.row.games"
                                values={{ count: row.record.games }}
                              />
                              <ResultRecord record={row.record} />
                            </span>
                          )
                        }
                        trailing={
                          <span className="flex items-center gap-6">
                            {/* A table's worth of numbers where there is room for them. */}
                            {besideKeys
                              .filter((key) => key !== view)
                              .map((key) => (
                                <span key={key} className="hidden w-20 text-center lg:block">
                                  <span className="block text-xs text-text-muted">
                                    <FormattedMessage id={viewLabel[key]} />
                                  </span>
                                  <span className="font-semibold tabular-nums">
                                    {shown(row, key)}
                                  </span>
                                </span>
                              ))}
                            <span
                              role="img"
                              className="w-14 text-right font-display text-3xl tabular-nums"
                              aria-label={intl.formatMessage(
                                { id: rowLabel[view] },
                                isScore(view)
                                  ? { value: format.score(row.value) }
                                  : { count: row.value },
                              )}
                            >
                              {isScore(view) ? format.score(row.value) : row.value}
                            </span>
                          </span>
                        }
                      />
                    ))}
                  </ol>
                )}
              </>
            ) : null}
          </TabPanel>
        ))}
      </Tabs>
    </Screen>
  )
}

/** Noon of a calendar day, so formatting it never slips into the day before. */
function dayInstant(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

/** Which attribute group or line a tab ranks by: chips that scroll sideways on a phone. */
function Choices<Value extends string>({
  label,
  testId,
  value,
  options,
  onChange,
}: {
  label: string
  testId: string
  value: Value
  options: readonly { value: Value; label: string }[]
  onChange: (value: Value) => void
}): ReactNode {
  return (
    <div
      role="group"
      aria-label={label}
      data-testid={testId}
      className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          data-testid={`${testId}-${option.value}`}
          className={chipClass(option.value === value)}
          onClick={() => {
            onChange(option.value)
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
