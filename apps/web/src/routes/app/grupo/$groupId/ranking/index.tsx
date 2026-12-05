import {
  AttributeGroup,
  Line,
  groupValue,
  lineOf,
  type Player,
  type PlayerRecord,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { createFileRoute } from '@tanstack/react-router'
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { z } from 'zod'
import { chipClass } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import { useGroup, useGroupInsights, useMemberships, usePlayers } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { pageHead } from '@/lib/head'
import { PlayerRow } from '../../../-shared/player-row'
import { ResultRecord } from '../../../-shared/result-disc'
import { Screen } from '../../../-shared/screen'
import { shownScore } from '../../../-shared/skill/score-chip'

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

const Search = z.object({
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

/** Results' tabs read a number from the record; the rest read a score. */
const fromRecord = {
  goals: (record) => record.goals,
  assists: (record) => record.assists,
  wins: (record) => record.won,
  games: (record) => record.games,
  presence: (record) => record.sessions,
} as const satisfies Partial<Record<View, (record: PlayerRecord) => number>>

function isScore(view: View): view is 'rating' | 'attributes' | 'position' {
  return view === 'rating' || view === 'attributes' || view === 'position'
}

/** Beside the main number where there is room: a fixed few, never the tab's own. */
const besideKeys = ['rating', 'goals', 'games'] as const

type Row = {
  player: Player
  record: PlayerRecord | undefined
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
  const insights = useGroupInsights(groupId)
  const view = search.aba ?? 'rating'
  const attribute = search.atributo ?? 'pace'
  const line = search.linha ?? 'forward'

  function go(next: z.input<typeof Search>): void {
    void navigate({
      search: (previous) => ({ ...previous, ...next }),
      replace: true,
      resetScroll: false,
    })
  }

  /* Only the open tab's ranking is computed. */
  const rows = useMemo(() => {
    const entries = memberships.flatMap((membership) => {
      const player = players.get(membership.playerId)
      if (!player) return []
      const record = insights.records.get(membership.playerId)
      const rating = shownScore(insights.ratings.get(membership.playerId))
      const base = { player, record, rating }
      /* Unknown is not zero: whoever has no number for this tab is left out. */
      if (view === 'rating') return rating === null ? [] : [{ ...base, value: rating }]
      if (view === 'attributes') {
        const value = groupValue(membership.attributes, attribute)
        return value === null ? [] : [{ ...base, value }]
      }
      if (view === 'position') {
        return rating === null || lineOf(player.position) !== line
          ? []
          : [{ ...base, value: rating }]
      }
      if (record === undefined || (record.games === 0 && record.goals === 0)) return []
      return [{ ...base, value: fromRecord[view](record) }]
    })
    return placed(entries)
  }, [memberships, players, insights, view, attribute, line])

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

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'ranking.title' })}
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
                    title={intl.formatMessage({ id: empty[view] })}
                    {...(view === 'attributes' || view === 'rating' || view === 'position'
                      ? {}
                      : { description: intl.formatMessage({ id: 'ranking.empty.description' }) })}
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
      <p className="text-sm text-text-muted">
        <FormattedMessage id="ranking.transparent" />
      </p>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="ranking.quality" />
      </p>
    </Screen>
  )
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
