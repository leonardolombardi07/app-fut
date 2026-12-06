import {
  type PlayerId,
  type Score,
  type ShootoutStyle,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { ChevronRight, Eraser } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { FieldHelp } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { teamPicture } from '@/lib/data'
import { scoreText } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type Squad } from '../../use-squad'
import { ScoreSides } from '../score-sides'
import { draftState, type DeciderDraft, type DraftSettle } from './decider-draft'
import { ShootoutBoard } from './shootout-board'
import { ShootoutSetup } from './shootout-setup'
import { useShootoutDraft } from './use-shootout-draft'

/** The most kicks a side scores in a shoot-out written down: sudden death ends long before. */
const mostKicks = 30

const sidesInOrder: readonly Side[] = ['home', 'away']

/**
 * What settled a level game, written down afterwards (design/match-deciders.md
 * section 3.4): extra time and its goals, the shoot-out's score ("Pênaltis
 * 4 x 3" is the whole entry for most), its kicks one by one, or only who went
 * through. It holds a draft and writes nothing: the sheet's save sends it.
 * Collapsed to one chip until opened, or open by itself when the rule
 * expects it on a level score.
 */
export function DeciderFields({
  draft,
  onChange,
  score,
  level,
  autoOpen,
  teams,
  people,
  squad,
  goalsCreated,
  society,
  bestOf,
}: {
  draft: DeciderDraft
  onChange: (next: DeciderDraft) => void
  /** The game's score, as typed or as logged. */
  score: Score
  /** What the game settles is level with that score: a shoot-out or a call means something. */
  level: boolean
  /** Open from the start: the rule expects something on a level score. */
  autoOpen: boolean
  teams: Record<Side, TeamSheet>
  people: Record<Side, readonly PlayerId[]>
  squad: Squad
  /** The goals are created in the same save: "Gols na prorrogação" is asked. */
  goalsCreated: boolean
  /** The game format is society: the running kind is offered. */
  society: boolean
  /** A shoot-out's usual length here, for its kicks. */
  bestOf: number
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [opened, setOpened] = useState(false)
  /* "Detalhar cobranças" asks best of how many and who kicked first before the board. */
  const [settingUp, setSettingUp] = useState(false)
  const said = draft.extraTime !== 'none' || draft.settle.kind !== 'none'
  const names: Record<Side, string> = { home: teamName(teams.home), away: teamName(teams.away) }

  function extraSide(side: Side, goals: Score) {
    return {
      name: names[side],
      colours: teams[side].colours,
      picture: teamPicture(teams[side]),
      value: goals[side],
      min: 0,
      /* Each side's extra-time goals cannot exceed its score. */
      max: score[side],
      decreaseLabel: intl.formatMessage(
        { id: 'deciderFields.extraGoals.less' },
        { team: names[side] },
      ),
      increaseLabel: intl.formatMessage(
        { id: 'deciderFields.extraGoals.more' },
        { team: names[side] },
      ),
      testId: `decider-extra-${side}`,
    }
  }

  function kicksSide(side: Side, kicks: Score) {
    return {
      name: names[side],
      colours: teams[side].colours,
      picture: teamPicture(teams[side]),
      value: kicks[side],
      min: 0,
      max: mostKicks,
      decreaseLabel: intl.formatMessage(
        { id: 'deciderFields.shootout.less' },
        { team: names[side] },
      ),
      increaseLabel: intl.formatMessage(
        { id: 'deciderFields.shootout.more' },
        { team: names[side] },
      ),
      testId: `decider-kicks-${side}`,
    }
  }

  if (!opened && !autoOpen && !said) {
    return (
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        data-testid="decider-fields-open"
        onClick={() => {
          setOpened(true)
        }}
      >
        <FormattedMessage id="deciderFields.open" />
        <ChevronRight aria-hidden="true" className="size-4" />
      </Button>
    )
  }

  function settle(next: DraftSettle): void {
    onChange({ ...draft, settle: next })
  }
  function style(next: ShootoutStyle): void {
    onChange({ ...draft, style: next })
  }
  const { settle: current } = draft
  const shootoutScore = current.kind === 'score' ? current : { home: 0, away: 0 }

  return (
    <section
      aria-label={intl.formatMessage({ id: 'deciderFields.title' })}
      className="@container flex flex-col gap-4 rounded-2xl border border-border p-3"
      data-testid="decider-fields"
    >
      <Segmented
        label={intl.formatMessage({ id: 'deciderFields.extraTime' })}
        value={draft.extraTime}
        onValueChange={(extraTime) => {
          onChange({ ...draft, extraTime })
        }}
        options={[
          { value: 'none', label: intl.formatMessage({ id: 'deciderFields.extraTime.none' }) },
          { value: 'full', label: intl.formatMessage({ id: 'deciderFields.extraTime.full' }) },
          {
            value: 'goldenGoal',
            label: intl.formatMessage({ id: 'deciderFields.extraTime.goldenGoal' }),
          },
        ]}
      />

      {draft.extraTime !== 'none' && goalsCreated ? (
        <div className="flex flex-col gap-2" data-testid="decider-extra-goals">
          <div className="flex items-center gap-1">
            <p className="text-sm font-semibold">
              <FormattedMessage id="deciderFields.extraGoals" />
            </p>
            <FieldHelp
              label={intl.formatMessage({ id: 'deciderFields.extraGoals' })}
              help={intl.formatMessage({ id: 'deciderFields.extraGoals.help' })}
            />
          </div>
          {draft.extraGoals === null ? (
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              data-testid="decider-extra-goals-say"
              onClick={() => {
                onChange({ ...draft, extraGoals: { home: 0, away: 0 } })
              }}
            >
              <FormattedMessage id="deciderFields.extraGoals.unsaid" />
            </Button>
          ) : (
            <ScoreSides
              label={intl.formatMessage({ id: 'deciderFields.extraGoals' })}
              home={extraSide('home', draft.extraGoals)}
              away={extraSide('away', draft.extraGoals)}
              onChange={(side, value) => {
                const goals = draft.extraGoals ?? { home: 0, away: 0 }
                onChange({ ...draft, extraGoals: { ...goals, [side]: value } })
              }}
            />
          )}
        </div>
      ) : null}

      {level ? (
        <div className="flex flex-col gap-3">
          {society ? (
            <Segmented
              label={intl.formatMessage({ id: 'deciderFields.style' })}
              value={draft.style}
              onValueChange={style}
              options={[
                {
                  value: 'penalty',
                  label: intl.formatMessage({ id: 'deciderFields.style.penalty' }),
                },
                {
                  value: 'running',
                  label: intl.formatMessage({ id: 'deciderFields.style.running' }),
                },
              ]}
            />
          ) : null}

          {current.kind === 'kicks' ? (
            <DraftBoard
              settle={current}
              kickStyle={draft.style}
              teams={teams}
              people={people}
              squad={squad}
              score={score}
              onChange={settle}
              onScoreOnly={() => {
                const { scored } = draftState(current)
                settle(
                  scored.home === 0 && scored.away === 0
                    ? { kind: 'none' }
                    : { kind: 'score', ...scored },
                )
              }}
            />
          ) : settingUp ? (
            <ShootoutSetup
              teams={teams}
              bestOf={bestOf}
              kickStyle={draft.style}
              society={society}
              onBack={() => {
                setSettingUp(false)
              }}
              onStart={(choice) => {
                setSettingUp(false)
                onChange({
                  ...draft,
                  style: choice.style,
                  settle: { kind: 'kicks', bestOf: choice.bestOf, first: choice.first, kicks: [] },
                })
              }}
            />
          ) : current.kind === 'winner' ? (
            <div className="flex flex-col gap-3" data-testid="decider-winner">
              <Segmented
                label={intl.formatMessage({ id: 'deciderFields.winner' })}
                value={current.side}
                onValueChange={(side) => {
                  settle({ ...current, side })
                }}
                options={sidesInOrder.map((side) => ({ value: side, label: names[side] }))}
              />
              <Segmented
                label={intl.formatMessage({ id: 'deciderFields.by' })}
                value={current.by}
                onValueChange={(by) => {
                  settle({ ...current, by })
                }}
                options={[
                  {
                    value: 'penalties',
                    label: intl.formatMessage({ id: 'deciderFields.by.penalties' }),
                  },
                  { value: 'lots', label: intl.formatMessage({ id: 'deciderFields.by.lots' }) },
                ]}
              />
            </div>
          ) : (
            <>
              <ScoreSides
                label={intl.formatMessage({ id: 'deciderFields.shootout' }, { style: draft.style })}
                home={kicksSide('home', shootoutScore)}
                away={kicksSide('away', shootoutScore)}
                onChange={(side, value) => {
                  const next = { ...shootoutScore, [side]: value }
                  settle(
                    next.home === 0 && next.away === 0
                      ? { kind: 'none' }
                      : { kind: 'score', ...next },
                  )
                }}
              />
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <Button
                  variant="ghost"
                  className="px-0"
                  data-testid="decider-kicks"
                  onClick={() => {
                    setSettingUp(true)
                  }}
                >
                  <FormattedMessage id="deciderFields.kicks" />
                  <ChevronRight aria-hidden="true" className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  className="px-0"
                  data-testid="decider-winner-only"
                  onClick={() => {
                    settle({ kind: 'winner', side: 'home', by: 'penalties' })
                  }}
                >
                  <FormattedMessage id="deciderFields.winnerOnly" />
                  <ChevronRight aria-hidden="true" className="size-4" />
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}

      {said ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start px-0"
          data-testid="decider-clear"
          onClick={() => {
            setSettingUp(false)
            onChange({ ...draft, extraTime: 'none', extraGoals: null, settle: { kind: 'none' } })
          }}
        >
          <Eraser aria-hidden="true" className="size-4" />
          <FormattedMessage id="deciderFields.clear" />
        </Button>
      ) : null}
    </section>
  )
}

/** The board in draft mode, with the score its kicks add up to and the way back to the score alone. */
function DraftBoard({
  settle,
  kickStyle: style,
  teams,
  people,
  squad,
  score,
  onChange,
  onScoreOnly,
}: {
  settle: Extract<DraftSettle, { kind: 'kicks' }>
  kickStyle: ShootoutStyle
  teams: Record<Side, TeamSheet>
  people: Record<Side, readonly PlayerId[]>
  squad: Squad
  score: Score
  onChange: (next: DraftSettle) => void
  onScoreOnly: () => void
}) {
  const model = useShootoutDraft(settle, style, onChange)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-text-muted" role="status">
          <FormattedMessage
            id="deciderFields.kicks.total"
            values={{ score: scoreText(model.state.scored) }}
          />
        </p>
        <Button variant="ghost" size="sm" data-testid="decider-kicks-back" onClick={onScoreOnly}>
          <FormattedMessage id="deciderFields.kicks.back" />
        </Button>
      </div>
      <StageCard>
        <ShootoutBoard
          model={model}
          teams={teams}
          people={people}
          squad={squad}
          keepers={{ home: undefined, away: undefined }}
          gameScore={score}
        />
      </StageCard>
    </div>
  )
}
