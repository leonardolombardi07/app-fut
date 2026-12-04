import {
  comboSizes,
  displayName,
  lifts,
  pointsRate,
  recordRate,
  regular,
  type ComboSize,
  type ComboStats,
  type GroupStats,
  type Player,
  type PlayerId,
  type PlayerStats,
  type RivalryStats,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { normalize } from '@/lib/search'
import { countsOf, type ResultCounts } from '../result-disc'
import { metrics, rank, type MetricId } from './metrics'
import { useMetricFormat } from './metric-format'
import { type PointsNote } from './points'
import { type Sample } from './sample'

/*
 * Every highlight is the top of a full ranking: the card shows who is first,
 * the ranking sheet shows everyone, and both come from the same rows, so they
 * can never disagree.
 */

/** One line of a ranking: a player, a group playing together, or two facing each other. */
export type RankRow = {
  key: string
  playerIds: readonly PlayerId[]
  names: readonly string[]
  /** What the order is by, as a number, for a card's threshold. */
  amount: number
  value: string
  detail: string
  /** Wins, draws and losses, said after `detail` as discs. */
  record?: ResultCounts
  /** Names without accents or case, for the sheet's filter. */
  haystack: string
  /** Shared by equals. */
  place: number
}

export type Board = {
  id: string
  title: MessageKey
  /**
   * `one`: rows are single players, so equals at the top share one card.
   * `group`: rows are groups, so the card shows one and counts the others.
   */
  shape: 'one' | 'group'
  rows: readonly RankRow[]
  /** The card shows only when the leader reaches this. */
  least: number
  /** Why the board is empty, when what would fill it is a setting. */
  missing?: string
  /** The rule the ranking follows, for the sheet's description. */
  rule: string
  /** When its numbers are points: the card says how they are counted. */
  points?: PointsNote
}

type Unplaced = Omit<RankRow, 'place' | 'haystack'>

/** Rows in order with shared places. Equals are listed by name, which does not split them. */
function placed<T>(
  items: readonly T[],
  compare: (a: T, b: T) => number,
  toRow: (item: T) => Unplaced,
): RankRow[] {
  /* The name equals are listed by, joined once per row and not once per comparison. */
  const rows = items.map((item) => {
    const row = toRow(item)
    return { item, row, byName: row.names.join() }
  })
  rows.sort((a, b) => compare(a.item, b.item) || collator.compare(a.byName, b.byName))
  let place = 0
  return rows.map(({ item, row }, index) => {
    const previous = rows[index - 1]
    if (previous === undefined || compare(previous.item, item) !== 0) place = index + 1
    return { ...row, place, haystack: row.names.map(searchable).join(' ') }
  })
}

/*
 * A name without accents or case, worked out once: the pairs, trios and
 * quartets put the same few names in thousands of rows, and stripping accents
 * was a visible part of opening the statistics.
 */
const searchableNames = new Map<string, string>()
function searchable(name: string): string {
  let known = searchableNames.get(name)
  if (known === undefined) {
    known = normalize(name)
    searchableNames.set(name, known)
  }
  return known
}

const collator = new Intl.Collator('pt-BR')

const comboTitle: Record<ComboSize, MessageKey> = {
  2: 'stats.highlight.pair',
  3: 'stats.highlight.trio',
  4: 'stats.highlight.quartet',
}

/** Better aproveitamento first; over more games; then more wins. */
function byRecord(a: ComboStats, b: ComboStats): number {
  return recordRate(b) - recordRate(a) || b.games - a.games || b.won - a.won
}

/**
 * Better points rate first, then more games. At module scope because React
 * Compiler cannot yet lower `??` inside `||` in a hook.
 */
function byPointsRate(a: PlayerStats, b: PlayerStats): number {
  const rateOrder = (pointsRate(b) ?? 0) - (pointsRate(a) ?? 0)
  return rateOrder || b.games - a.games
}

/** Who leads a head-to-head, from the leader's side. */
function dominance(rivalry: RivalryStats): {
  winner: PlayerId
  loser: PlayerId
  wins: number
  losses: number
} {
  const [first, second] = rivalry.players
  return rivalry.won >= rivalry.lost
    ? { winner: first, loser: second, wins: rivalry.won, losses: rivalry.lost }
    : { winner: second, loser: first, wins: rivalry.lost, losses: rivalry.won }
}

/**
 * The rankings behind the highlights, for one period and minimum of games.
 * Without statistics there is nothing to rank and it is `undefined`, so a
 * second copy costs nothing while it is not needed.
 */
export function useBoards<Stats extends GroupStats | undefined>(
  stats: Stats,
  players: ReadonlyMap<PlayerId, Player>,
  minGames: number,
  capNote: string | undefined,
  sample?: Sample,
): Stats extends GroupStats ? readonly Board[] : undefined
export function useBoards(
  stats: GroupStats | undefined,
  players: ReadonlyMap<PlayerId, Player>,
  minGames: number,
  /** Who the maximum of games left out, said under every rule. */
  capNote: string | undefined,
  /** How the rules say the minimum; peladas by default. */
  sample?: Sample,
): readonly Board[] | undefined {
  /* Plain values, so the lists are not worked out again for an equal sample. */
  const sampleUnit = sample?.unit ?? 'days'
  const sampleCount = sample?.count ?? minGames
  const intl = useIntl()
  const format = useFormat()
  return useMemo(() => {
    if (stats === undefined) return undefined
    function nameOf(id: PlayerId): string {
      const player = players.get(id)
      return player ? displayName(player) : ''
    }
    function games(count: number): string {
      return intl.formatMessage({ id: 'stats.highlight.games' }, { count })
    }
    function rule(id: MessageKey): string {
      const text = intl.formatMessage({ id }, { unit: sampleUnit, count: sampleCount })
      return capNote === undefined ? text : `${text}${dot}${capNote}`
    }
    const rows = [...stats.players.values()]
    const qualified = rows.filter((row) => regular(row, minGames) && row.games > 0)
    const boards: Board[] = []

    /** A ranking of single players by one number. */
    function playerBoard(
      id: string,
      title: MessageKey,
      items: readonly PlayerStats[],
      compare: (a: PlayerStats, b: PlayerStats) => number,
      amount: (row: PlayerStats) => number,
      value: (row: PlayerStats) => string,
      detail: (row: PlayerStats) => string,
      options: {
        least?: number
        rule: string
        missing?: string
        record?: boolean
        points?: PointsNote
      },
    ): void {
      boards.push({
        id,
        title,
        shape: 'one',
        least: options.least ?? 1,
        rule: options.rule,
        ...(options.points === undefined ? {} : { points: options.points }),
        ...(options.missing === undefined || items.length > 0 ? {} : { missing: options.missing }),
        rows: placed(items, compare, (row) => ({
          key: row.playerId,
          playerIds: [row.playerId],
          names: [nameOf(row.playerId)],
          amount: amount(row),
          value: value(row),
          detail: detail(row),
          ...(options.record === true ? { record: countsOf(row) } : {}),
        })),
      })
    }

    playerBoard(
      'goals',
      'stats.highlight.goals',
      rows.filter((row) => row.goals > 0),
      (a, b) => b.goals - a.goals,
      (row) => row.goals,
      (row) => intl.formatNumber(row.goals),
      (row) => intl.formatMessage({ id: 'stats.highlight.goals.detail' }, { days: row.days }),
      { rule: rule('stats.rule.goals') },
    )
    playerBoard(
      'pointsRate',
      'stats.highlight.pointsRate',
      qualified,
      byPointsRate,
      (row) => pointsRate(row) ?? 0,
      (row) => format.percent(pointsRate(row) ?? 0),
      (row) => games(row.games),
      {
        record: true,
        least: Number.MIN_VALUE,
        rule: rule('stats.rule.pointsRate'),
        missing: rule('stats.highlight.missing.games'),
        points: { kind: 'rate' },
      },
    )

    /* Only who lifts the others: the other end of this list is nobody's award. */
    const charms = lifts(stats).filter(
      (row) =>
        row.lift > 0 &&
        row.sample >= minGames &&
        regular(stats.players.get(row.playerId) ?? { days: 0 }, minGames),
    )
    boards.push({
      id: 'charm',
      title: 'stats.highlight.charm',
      shape: 'one',
      least: Number.MIN_VALUE,
      rule: rule('stats.rule.charm'),
      points: { kind: 'lift', rule: rule('stats.rule.charm') },
      ...(charms.length > 0 ? {} : { missing: rule('stats.highlight.missing.charm') }),
      rows: placed(
        charms,
        (a, b) => b.lift - a.lift,
        (row) => ({
          key: row.playerId,
          playerIds: [row.playerId],
          names: [nameOf(row.playerId)],
          amount: row.lift,
          value: intl.formatMessage(
            { id: 'stats.highlight.charm.value' },
            { points: Math.round(row.lift) },
          ),
          detail: intl.formatMessage(
            { id: 'stats.highlight.charm.detail' },
            { with: format.percent(row.withRate), without: format.percent(row.withoutRate) },
          ),
        }),
      ),
    })

    for (const size of comboSizes) {
      const kept = stats.combos[size].filter((combo) => combo.games >= minGames)
      boards.push({
        id: `combo-${String(size)}`,
        title: comboTitle[size],
        shape: 'group',
        least: Number.MIN_VALUE,
        rule: rule('stats.rule.combo'),
        points: { kind: 'rate' },
        ...(kept.some((combo) => combo.won > 0)
          ? {}
          : { missing: rule('stats.highlight.missing.together') }),
        rows: placed(kept, byRecord, (combo) => ({
          key: combo.players.join('|'),
          playerIds: combo.players,
          names: combo.players.map(nameOf),
          amount: combo.won > 0 ? recordRate(combo) : 0,
          value: format.percent(recordRate(combo)),
          detail: intl.formatMessage({ id: 'stats.highlight.together' }, { count: combo.games }),
          record: countsOf(combo),
        })),
      })
    }

    boards.push({
      id: 'link',
      title: 'stats.highlight.link',
      shape: 'group',
      least: 2,
      rule: rule('stats.rule.link'),
      rows: placed(
        stats.assistLinks,
        (a, b) => b.goals - a.goals,
        (link) => ({
          key: `${link.assistId}|${link.scorerId}`,
          playerIds: [link.assistId, link.scorerId],
          names: [nameOf(link.assistId), nameOf(link.scorerId)],
          amount: link.goals,
          value: intl.formatMessage({ id: 'stats.highlight.goalsCount' }, { count: link.goals }),
          detail: intl.formatMessage(
            { id: 'stats.highlight.link.detail' },
            { assist: nameOf(link.assistId), scorer: nameOf(link.scorerId) },
          ),
        }),
      ),
    })

    playerBoard(
      'currentRun',
      'stats.highlight.currentRun',
      rows.filter((row) => row.currentRun > 0),
      (a, b) => b.currentRun - a.currentRun,
      (row) => row.currentRun,
      (row) => intl.formatNumber(row.currentRun),
      () => intl.formatMessage({ id: 'stats.highlight.currentRun.detail' }),
      { least: 2, rule: rule('stats.rule.currentRun') },
    )

    const leads = stats.rivalries
      .filter((rivalry) => rivalry.games >= minGames)
      .map((rivalry) => ({ rivalry, lead: dominance(rivalry) }))
      .filter(({ lead }) => lead.wins > lead.losses)
    boards.push({
      id: 'executioner',
      title: 'stats.highlight.executioner',
      shape: 'one',
      least: 1,
      rule: rule('stats.rule.executioner'),
      rows: placed(
        leads,
        (a, b) =>
          b.lead.wins - b.lead.losses - (a.lead.wins - a.lead.losses) ||
          b.lead.wins / b.rivalry.games - a.lead.wins / a.rivalry.games,
        ({ rivalry, lead }) => ({
          key: rivalry.players.join('|'),
          /* Both, so filtering by the one who lost finds it too. */
          playerIds: [lead.winner, lead.loser],
          names: [nameOf(lead.winner)],
          amount: lead.wins - lead.losses,
          value: intl.formatMessage(
            { id: 'stats.highlight.score' },
            { won: lead.wins, lost: lead.losses },
          ),
          detail: intl.formatMessage(
            { id: 'stats.highlight.executioner.detail' },
            { loser: nameOf(lead.loser), wins: lead.wins, games: rivalry.games },
          ),
        }),
      ),
    })

    /* The classic: met most often, then the most even. */
    boards.push({
      id: 'classic',
      title: 'stats.highlight.classic',
      shape: 'group',
      least: 2,
      rule: rule('stats.rule.classic'),
      rows: placed(
        stats.rivalries.filter((rivalry) => rivalry.games >= 2),
        (a, b) => b.games - a.games || Math.abs(a.won - a.lost) - Math.abs(b.won - b.lost),
        (rivalry) => {
          const [first, second] = rivalry.players
          return {
            key: rivalry.players.join('|'),
            playerIds: rivalry.players,
            names: [nameOf(first), nameOf(second)],
            amount: rivalry.games,
            value: intl.formatMessage(
              { id: 'stats.highlight.gamesShort' },
              { count: rivalry.games },
            ),
            detail: intl.formatMessage(
              { id: 'stats.highlight.classic.detail' },
              {
                a: nameOf(first),
                b: nameOf(second),
                won: rivalry.won,
                lost: rivalry.lost,
                drawn: rivalry.drawn,
              },
            ),
          }
        },
      ),
    })

    playerBoard(
      'assists',
      'stats.highlight.assists',
      rows.filter((row) => row.assists > 0),
      (a, b) => b.assists - a.assists,
      (row) => row.assists,
      (row) => intl.formatNumber(row.assists),
      (row) => games(row.games),
      { rule: rule('stats.rule.assists') },
    )
    playerBoard(
      'wall',
      'stats.highlight.wall',
      qualified,
      (a, b) => a.goalsAgainst / a.games - b.goalsAgainst / b.games || b.games - a.games,
      () => 1,
      (row) => format.average(row.goalsAgainst / row.games),
      (row) => intl.formatMessage({ id: 'stats.highlight.wall.detail' }, { games: row.games }),
      { rule: rule('stats.rule.wall') },
    )
    playerBoard(
      'hatTricks',
      'stats.highlight.hatTricks',
      rows.filter((row) => row.hatTricks > 0),
      (a, b) => b.hatTricks - a.hatTricks,
      (row) => row.hatTricks,
      (row) => intl.formatNumber(row.hatTricks),
      () => intl.formatMessage({ id: 'stats.highlight.hatTricks.detail' }),
      { rule: rule('stats.rule.hatTricks') },
    )
    playerBoard(
      'crowns',
      'stats.highlight.crowns',
      rows.filter((row) => row.crowns > 0),
      (a, b) => b.crowns - a.crowns,
      (row) => row.crowns,
      (row) => intl.formatNumber(row.crowns),
      () => intl.formatMessage({ id: 'stats.highlight.crowns.detail' }),
      { rule: rule('stats.rule.crowns') },
    )
    /* Presence: the card is only for whoever came every day. */
    const days = stats.totals.days
    playerBoard(
      'always',
      'stats.highlight.always',
      rows.filter((row) => row.days > 0),
      (a, b) => b.days - a.days,
      (row) => row.days,
      (row) =>
        intl.formatMessage({ id: 'stats.highlight.allDays' }, { days: row.days, total: days }),
      (row) =>
        intl.formatMessage(
          { id: 'stats.highlight.always.detail' },
          { days: row.days, total: days },
        ),
      { least: Math.max(2, days), rule: rule('stats.rule.always') },
    )
    return boards
  }, [stats, players, minGames, capNote, sampleUnit, sampleCount, intl, format])
}

/** The full ranking of one statistic, in the same shape as a highlight's. */
export function useMetricBoard(
  metricId: MetricId | undefined,
  stats: GroupStats,
  players: ReadonlyMap<PlayerId, Player>,
  minGames: number,
  capNote: string | undefined,
  sample?: Sample,
): Board | undefined {
  const intl = useIntl()
  const formatValue = useMetricFormat()
  const sampleUnit = sample?.unit ?? 'days'
  const sampleCount = sample?.count ?? minGames
  return useMemo(() => {
    if (metricId === undefined) return undefined
    const metric = metrics[metricId]
    function nameOf(row: PlayerStats): string {
      const player = players.get(row.playerId)
      return player ? displayName(player) : ''
    }
    const rule =
      metric.rate === true
        ? intl.formatMessage(
            { id: 'stats.ranking.rateRule' },
            { hint: intl.formatMessage({ id: metric.hint }), unit: sampleUnit, count: sampleCount },
          )
        : intl.formatMessage({ id: metric.hint })
    return {
      id: `metric-${metricId}`,
      title: metric.label,
      shape: 'one',
      least: Number.NEGATIVE_INFINITY,
      rule: capNote === undefined ? rule : `${rule}${dot}${capNote}`,
      rows: rank(stats.players.values(), metric, minGames, nameOf).map((entry) => {
        const name = nameOf(entry.row)
        return {
          key: entry.row.playerId,
          playerIds: [entry.row.playerId],
          names: [name],
          amount: entry.value,
          value: formatValue(metric, entry.value),
          detail: intl.formatMessage(
            { id: 'stats.ranking.sample' },
            { games: entry.row.games, days: entry.row.days, unit: sampleUnit },
          ),
          haystack: normalize(name),
          place: entry.place,
        }
      }),
    }
  }, [metricId, stats, players, minGames, capNote, sampleUnit, sampleCount, intl, formatValue])
}
