import {
  displayName,
  type GroupStats,
  type MatchMoment,
  type Occasion,
  type Player,
  type PlayerId,
} from '@repo/domain'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import {
  HighlightCard,
  playerSubject,
  textSubject,
  type CardFact,
  type CardOrigin,
} from './highlight-card'
import { useMetricScope } from './metric-scope'
import { startOf } from './occasion'
import { labelText, sideName } from '@/lib/team-label'

/* Equal ones: the first stands until beaten, as records do. */

/** Read from the winner when there is one. */
function told(
  intl: IntlShape,
  moment: MatchMoment,
): {
  home: string
  away: string
  winner: string
  loser: string
  /** The winner's goals first. */
  won: number
  lost: number
} {
  const sides = moment.match.context.sides
  const names = sides
    ? { home: sideName(intl, sides.home), away: sideName(intl, sides.away) }
    : { home: '', away: '' }
  const homeWon = moment.home >= moment.away
  return {
    ...names,
    winner: homeWon ? names.home : names.away,
    loser: homeWon ? names.away : names.home,
    won: Math.max(moment.home, moment.away),
    lost: Math.min(moment.home, moment.away),
  }
}

export function Historic({
  stats,
  players,
  origin,
}: {
  stats: GroupStats
  players: ReadonlyMap<PlayerId, Player>
  origin: CardOrigin
}) {
  const intl = useIntl()
  const format = useFormat()
  const { records } = stats
  /*
   * Inside one pelada or championship a link to where the game was leads back
   * here, and on one pelada its date is the day's own.
   */
  const scope = useMetricScope()
  const oneDay = scope === 'session'
  function at(occasion: Occasion): { occasion?: Occasion } {
    return scope === 'group' ? { occasion } : {}
  }
  function when(occasion: Occasion): string {
    if (oneDay) return ''
    const startsAt = startOf(stats.days, occasion)
    return startsAt === undefined ? '' : format.date(startsAt)
  }
  function score(won: number, lost: number): string {
    return intl.formatMessage({ id: 'stats.highlight.score' }, { won, lost })
  }
  function line(...parts: string[]): string {
    return parts.filter((part) => part !== '').join(dot)
  }

  const facts: CardFact[] = []
  const comeback = records.biggestComeback
  if (comeback) {
    const game = told(intl, comeback)
    facts.push({
      id: 'comeback',
      title: intl.formatMessage({ id: 'stats.historic.comeback' }),
      subjects: [textSubject(game.winner)],
      value: score(game.won, game.lost),
      detail: line(
        intl.formatMessage(
          { id: 'stats.historic.comeback.detail' },
          { deficit: comeback.deficit, loser: game.loser },
        ),
        when(comeback.occasion),
      ),
      tied: 0,
      ...at(comeback.occasion),
    })
  }
  const thrashing = records.biggestWin
  if (thrashing) {
    const game = told(intl, thrashing)
    facts.push({
      id: 'thrashing',
      title: intl.formatMessage({ id: 'stats.record.biggestWin' }),
      subjects: [textSubject(game.winner)],
      value: score(game.won, game.lost),
      detail: line(
        intl.formatMessage({ id: 'stats.historic.against' }, { loser: game.loser }),
        when(thrashing.occasion),
      ),
      tied: 0,
      ...at(thrashing.occasion),
    })
  }
  const goals = records.mostGoalsMatch
  if (goals) {
    const game = told(intl, goals)
    facts.push({
      id: 'most-goals',
      title: intl.formatMessage({ id: 'stats.record.mostGoalsMatch' }),
      subjects: [textSubject(game.home), textSubject(game.away)],
      value: score(goals.home, goals.away),
      detail: line(
        intl.formatMessage({ id: 'stats.record.goals' }, { count: goals.home + goals.away }),
        when(goals.occasion),
      ),
      tied: 0,
      ...at(goals.occasion),
    })
  }
  const stay = records.longestStay
  if (stay) {
    facts.push({
      id: 'stay',
      title: intl.formatMessage({ id: 'stats.historic.stay' }),
      subjects: [textSubject(labelText(intl, stay.team))],
      value: intl.formatMessage({ id: 'stats.record.wins' }, { count: stay.wins }),
      detail: line(
        intl.formatMessage({ id: 'stats.historic.stay.detail' }),
        when({ kind: 'session', sessionId: stay.sessionId }),
      ),
      tied: 0,
      ...at({ kind: 'session', sessionId: stay.sessionId }),
    })
  }
  const show = records.bestMatch
  const star = show === undefined ? undefined : players.get(show.playerId)
  if (show && star) {
    const game = told(intl, show)
    facts.push({
      id: 'show',
      title: intl.formatMessage({ id: 'stats.historic.show' }),
      subjects: [playerSubject(players, show.playerId, displayName(star))],
      value: intl.formatMessage({ id: 'stats.highlight.goalsCount' }, { count: show.goals }),
      detail: line(
        intl.formatMessage(
          { id: 'stats.historic.show.detail' },
          { home: game.home, away: game.away, score: score(show.home, show.away) },
        ),
        when(show.occasion),
      ),
      tied: 0,
      ...at(show.occasion),
    })
  }

  if (facts.length === 0) return null
  return (
    <section className="flex flex-col gap-4" data-testid="stats-historic">
      <div className="flex items-center gap-1">
        <h3 className="text-lg font-semibold">
          <FormattedMessage id="stats.historic.title" />
        </h3>
        <FieldHelp
          label={intl.formatMessage({ id: 'stats.historic.title' })}
          help={intl.formatMessage({ id: 'stats.historic.hint' })}
        />
      </div>
      <ul className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @xl:gap-6 @4xl:grid-cols-3 @7xl:grid-cols-4">
        {facts.map((fact, index) => (
          <HighlightCard key={fact.id} fact={fact} index={index} origin={origin} />
        ))}
      </ul>
    </section>
  )
}
