import {
  deciderOf,
  extraTimeOf,
  scoreOf,
  sideNow,
  squadOf,
  type Match,
  type MatchEvent,
  type Side,
} from '@repo/domain'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { saveDecider } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { DeciderFields } from '../../../-shared/match/deciders/decider-fields'
import {
  deciderInputOf,
  draftProblem,
  emptyDecider,
  type DeciderDraft,
} from '../../../-shared/match/deciders/decider-draft'
import { useCompetitionSquad } from './competition-squad'
import { gameDeciders } from './game-deciders'

/** What a game already says about how it was settled, as the fields' draft. */
function draftOf(match: Match, events: readonly MatchEvent[]): DeciderDraft {
  const period = extraTimeOf(events)
  const decider = deciderOf(match, events)
  const extraTime =
    period === undefined ? 'none' : period.goldenGoal === true ? 'goldenGoal' : 'full'
  const base: DeciderDraft = { ...emptyDecider, extraTime }
  if (decider === undefined) return base
  if (decider.kind === 'call') {
    return { ...base, settle: { kind: 'winner', side: decider.winner, by: decider.by } }
  }
  const withStyle = { ...base, style: decider.style }
  if (decider.state === undefined) {
    return decider.score === null
      ? withStyle
      : { ...withStyle, settle: { kind: 'score', ...decider.score } }
  }
  return {
    ...withStyle,
    settle: {
      kind: 'kicks',
      bestOf: decider.bestOf,
      first: decider.first ?? decider.kicks[0]?.side ?? 'home',
      kicks: decider.kicks.map((kick) => ({
        side: kick.side,
        outcome: kick.outcome,
        ...(kick.takerId === undefined ? {} : { takerId: kick.takerId }),
        ...(kick.keeperId === undefined ? {} : { keeperId: kick.keeperId }),
      })),
    },
  }
}

/**
 * "Desempate", for an organizer, on a finished game that something may
 * settle (design/match-deciders.md section 3.4): extra time, the shoot-out's
 * score or kicks, or only who went through. Open while a level game (or a
 * tie's level aggregate) waits for it, behind "Editar desempate" once said.
 * Saved together, confirmed; a new shoot-out replaces the earlier one.
 */
export function Decider({ championship, match }: { championship: Championship; match: Match }) {
  const intl = useIntl()
  const squad = useCompetitionSquad(championship.competition)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<DeciderDraft>()
  const [saving, setSaving] = useState(false)
  const events = championship.events.get(match.id) ?? []
  const deciders = gameDeciders(championship, match)
  const { rule, tie } = deciders
  const home = sideNow(match, events, 'home')
  const away = sideNow(match, events, 'away')
  if (match.status !== 'finished' || !home || !away) return null
  const score = scoreOf(match, events)
  /* A tie's last leg reads the aggregate, once the tie has one. */
  const settles = tie !== undefined && tie.legs.at(-1)?.id === match.id && tie.rule.legs === 2
  const level = settles
    ? tie.aggregate !== undefined && tie.aggregate.home === tie.aggregate.away
    : score.home === score.away
  const standing = deciderOf(match, events)
  const said = standing !== undefined || extraTimeOf(events) !== undefined
  const expected = rule.then !== 'none' || rule.extraTime !== undefined
  if (!level || (!expected && !said)) return null
  const open = editing || standing === undefined
  const current = draft ?? draftOf(match, events)
  const problem = draftProblem(current, level)
  const title = intl.formatMessage({ id: 'deciderFields.title' })

  function people(sheet: NonNullable<typeof home>): ReturnType<typeof squadOf> {
    return squadOf(sheet.lineup)
  }

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-2xl border border-border p-3"
      data-testid="game-decider"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {open ? null : (
          <Button
            variant="secondary"
            size="sm"
            data-testid="decider-edit"
            onClick={() => {
              setEditing(true)
            }}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <FormattedMessage id="deciderFields.edit" />
          </Button>
        )}
      </div>
      {open ? (
        <>
          <DeciderFields
            draft={current}
            onChange={setDraft}
            score={score}
            level={level}
            autoOpen
            teams={{ home, away }}
            people={{ home: people(home), away: people(away) }}
            squad={squad}
            goalsCreated={false}
            society={deciders.defaults.society}
            bestOf={deciders.defaults.bestOf}
          />
          <Button
            fullWidth
            pending={saving}
            disabled={problem !== undefined || draft === undefined}
            data-testid="decider-save"
            onClick={() => {
              setSaving(true)
              const teams: Record<Side, Match['homeTeamId']> = {
                home: match.homeTeamId,
                away: match.awayTeamId,
              }
              void saveDecider({
                matchId: match.id,
                ...deciderInputOf(current, teams, {
                  level,
                  goalsCreated: false,
                  bestOf: deciders.defaults.bestOf,
                }),
              }).then((saved) => {
                setSaving(false)
                if (!saved) return
                setDraft(undefined)
                setEditing(false)
              })
            }}
          >
            <FormattedMessage
              id={
                problem === 'level'
                  ? 'deciderFields.problem.level'
                  : problem === 'open'
                    ? 'deciderFields.problem.open'
                    : 'deciderFields.save'
              }
            />
          </Button>
        </>
      ) : null}
    </section>
  )
}
