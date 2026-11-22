import {
  roundsFromFinal,
  scoreOf,
  type BracketSlot,
  type CompetitionTeam,
  type Match,
  type MatchEvent,
  type TeamId,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { KitBadge } from '@/components/ui/kit-badge'
import { cn } from '@/lib/cn'
import { scoreText } from '@/lib/punctuation'

const namedRounds: Record<number, MessageKey> = {
  0: 'bracket.round.final',
  1: 'bracket.round.semi',
  2: 'bracket.round.quarter',
  3: 'bracket.round.sixteen',
}

function TeamLine({
  team,
  won,
  goals,
}: {
  team: CompetitionTeam | undefined
  won: boolean
  goals: number | undefined
}) {
  return (
    <div className={cn('flex min-h-10 items-center gap-2', won && 'font-semibold')}>
      {team ? (
        <>
          <KitBadge kit={team.kit} name={team.name} size="sm" />
          <span className="min-w-0 flex-1 truncate">{team.name}</span>
        </>
      ) : (
        <span className="min-w-0 flex-1 text-text-muted">
          <FormattedMessage id="bracket.tbd" />
        </span>
      )}
      {goals === undefined ? null : <span className="font-display text-2xl">{goals}</span>}
      {won ? (
        <span className="sr-only">
          <FormattedMessage id="bracket.advances" />
        </span>
      ) : null}
    </div>
  )
}

/**
 * The knockout bracket as a list of rounds, each a list of ties. A list, not a
 * drawing with lines: it reads the same on a phone and to a screen reader.
 */
export function BracketView({
  bracket,
  teams,
  eventsByMatch,
  onOpenMatch,
}: {
  bracket: BracketSlot[][]
  teams: ReadonlyMap<TeamId, CompetitionTeam>
  eventsByMatch: ReadonlyMap<Match['id'], readonly MatchEvent[]>
  /** When set, a tie with a match opens its sheet. */
  onOpenMatch?: (matchId: Match['id']) => void
}) {
  const intl = useIntl()
  return (
    <div className="flex flex-col gap-5" data-testid="bracket">
      {bracket.map((slots, index) => {
        const fromFinal = roundsFromFinal(bracket, index + 1)
        const named = namedRounds[fromFinal]
        return (
          <section key={index} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold tracking-wide text-text-muted uppercase">
              {named ? (
                <FormattedMessage id={named} />
              ) : (
                <FormattedMessage id="competition.round" values={{ round: index + 1 }} />
              )}
            </h2>
            <ol className="flex flex-col gap-2">
              {slots.map((slot) => {
                const home = slot.home ? teams.get(slot.home) : undefined
                const away = slot.away ? teams.get(slot.away) : undefined
                const score =
                  slot.match && slot.match.status !== 'scheduled'
                    ? scoreOf(slot.match, eventsByMatch.get(slot.match.id) ?? [])
                    : undefined
                const body = (
                  <>
                    <TeamLine
                      team={home}
                      won={slot.winner !== undefined && slot.winner === slot.home}
                      goals={score?.home}
                    />
                    {slot.bye ? (
                      <p className="text-sm text-text-muted">
                        <FormattedMessage id="bracket.bye" />
                      </p>
                    ) : (
                      <TeamLine
                        team={away}
                        won={slot.winner !== undefined && slot.winner === slot.away}
                        goals={score?.away}
                      />
                    )}
                  </>
                )
                const match = slot.match
                return (
                  <li key={slot.slot}>
                    {match && onOpenMatch ? (
                      <button
                        type="button"
                        data-testid={`tie-${slot.round}-${slot.slot}`}
                        onClick={() => {
                          onOpenMatch(match.id)
                        }}
                        className="block w-full rounded-2xl border border-border px-3 py-1 text-left"
                      >
                        <span className="sr-only">
                          {intl.formatMessage({ id: 'competition.match.sheet' })}
                          {score ? scoreText(score) : null}
                        </span>
                        {body}
                      </button>
                    ) : (
                      <div className="rounded-2xl border border-border px-3 py-1">{body}</div>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
