import { squadOf, type Match, type TeamSheet } from '@repo/domain'
import { Hash, Play } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { recordResult, startMatch, teamPicture } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { buzz } from '../../../../../-shared/match/buzz'
import { ScoreSides } from '../../../../../-shared/match/score-sides'
import { DeciderFields } from '../../../../../-shared/match/deciders/decider-fields'
import {
  deciderInputOf,
  draftProblem,
  emptyDecider,
  extraGoalsOf,
  withinScore,
  type DeciderDraft,
} from '../../../../../-shared/match/deciders/decider-draft'
import { type Squad } from '../../../../../-shared/use-squad'
import { type gameDeciders } from '../../../-shared/game-deciders'

type GameDeciders = ReturnType<typeof gameDeciders>

/**
 * The page's main action once the game has a date (`main`); a plain secondary
 * one while it has none, as organizers may play ahead of the schedule. Then it
 * asks first: a game started by mistake cannot be put back, and from then on
 * it counts by its start. No date is written for it, as one outside the
 * championship's dates would be refused and block the start.
 */
export function StartButton({ match, main }: { match: Match; main: boolean }) {
  const intl = useIntl()
  const [starting, setStarting] = useState(false)
  const [asking, setAsking] = useState(false)
  const undated = match.scheduledAt === undefined

  function start(): void {
    buzz([30, 50, 30])
    setStarting(true)
    void startMatch({ matchId: match.id }).then((started) => {
      if (!started) setStarting(false)
      setAsking(false)
    })
  }

  return (
    <>
      <Button
        size={main ? 'court' : 'base'}
        variant={main ? 'primary' : 'secondary'}
        fullWidth={main}
        pending={starting}
        data-testid="game-start"
        onClick={() => {
          if (undated) setAsking(true)
          else start()
        }}
      >
        <Play aria-hidden="true" className={main ? 'size-6' : 'size-4'} />
        <FormattedMessage id="game.page.start" />
      </Button>
      {undated ? (
        <Sheet
          labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
          open={asking}
          onOpenChange={setAsking}
          title={intl.formatMessage({ id: 'game.page.start.undated.title' })}
          description={intl.formatMessage({ id: 'game.page.start.undated.description' })}
          testId="game-start-undated"
          footer={
            <div className="flex flex-col gap-2">
              <Button
                fullWidth
                pending={starting}
                data-testid="game-start-undated-confirm"
                onClick={start}
              >
                <Play aria-hidden="true" className="size-4" />
                <FormattedMessage id="game.page.start.undated.confirm" />
              </Button>
              <Button
                variant="ghost"
                fullWidth
                onClick={() => {
                  setAsking(false)
                }}
              >
                <FormattedMessage id="common.back" />
              </Button>
            </div>
          }
        />
      ) : null}
    </>
  )
}

/**
 * Quieter than the start on purpose, so it never reads as an equal choice.
 * Keep it mounted while a bare score is saved (`onRecording`), so its sheet
 * waits for the last write.
 */
export function ScoreOnly({
  match,
  home,
  away,
  onRecording,
  deciders,
  squad,
}: {
  match: Match
  home: TeamSheet
  away: TeamSheet
  /** A bare score is a few confirmed writes: the page holds its live board back meanwhile. */
  onRecording: (recording: boolean) => void
  deciders: GameDeciders
  squad: Squad
}) {
  const intl = useIntl()
  const [scoring, setScoring] = useState(false)
  const label = intl.formatMessage({ id: 'game.page.scoreOnly' })
  return (
    <span className="inline-flex items-center">
      <Button
        variant="ghost"
        data-testid="game-score-only"
        onClick={() => {
          setScoring(true)
        }}
      >
        <Hash aria-hidden="true" className="size-4" />
        {label}
      </Button>
      <FieldHelp label={label} help={intl.formatMessage({ id: 'game.page.start.help' })} />
      <WhileOpen open={scoring}>
        <ScoreOnlySheet
          open={scoring}
          onOpenChange={setScoring}
          match={match}
          home={home}
          away={away}
          onRecording={onRecording}
          deciders={deciders}
          squad={squad}
        />
      </WhileOpen>
    </span>
  )
}

function ScoreOnlySheet({
  open,
  onOpenChange,
  match,
  home,
  away,
  onRecording,
  deciders,
  squad,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  home: TeamSheet
  away: TeamSheet
  onRecording: (recording: boolean) => void
  deciders: GameDeciders
  squad: Squad
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [score, setScore] = useState({ home: 0, away: 0 })
  const [saving, setSaving] = useState(false)
  const [stored, setDecider] = useState<DeciderDraft>(emptyDecider)
  const decider = withinScore(stored, score)
  /* A tie's last leg is level when the aggregate with this score is. */
  const level = deciders.levelWith(score)
  const problem = draftProblem(decider, level)
  const { rule } = deciders
  const homeName = teamName(home)
  const awayName = teamName(away)

  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'game.page.scoreOnly' })}
      testId="score-only-sheet"
      footer={
        <Button
          fullWidth
          pending={saving}
          disabled={problem !== undefined}
          data-testid="quick-result"
          onClick={() => {
            setSaving(true)
            onRecording(true)
            const extraGoals = extraGoalsOf(decider)
            void recordResult({
              matchId: match.id,
              ...score,
              ...(extraGoals === undefined ? {} : { extraGoals }),
              ...deciderInputOf(
                decider,
                { home: match.homeTeamId, away: match.awayTeamId },
                { level, goalsCreated: true, bestOf: deciders.defaults.bestOf },
              ),
            }).then((saved) => {
              setSaving(false)
              onRecording(false)
              if (saved) onOpenChange(false)
            })
          }}
        >
          <FormattedMessage
            id={
              problem === 'level'
                ? 'deciderFields.problem.level'
                : problem === 'open'
                  ? 'deciderFields.problem.open'
                  : 'game.page.scoreOnly.save'
            }
          />
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <ScoreSides
          label={intl.formatMessage({ id: 'game.result' })}
          home={{
            name: homeName,
            colours: home.colours,
            picture: teamPicture(home),
            value: score.home,
            min: 0,
            max: 30,
            decreaseLabel: intl.formatMessage({ id: 'game.goal.less' }, { team: homeName }),
            increaseLabel: intl.formatMessage({ id: 'game.goal.more' }, { team: homeName }),
            testId: 'quick-home',
          }}
          away={{
            name: awayName,
            colours: away.colours,
            picture: teamPicture(away),
            value: score.away,
            min: 0,
            max: 30,
            decreaseLabel: intl.formatMessage({ id: 'game.goal.less' }, { team: awayName }),
            increaseLabel: intl.formatMessage({ id: 'game.goal.more' }, { team: awayName }),
            testId: 'quick-away',
          }}
          onChange={(side, value) => {
            setScore({ ...score, [side]: value })
          }}
        />
        <DeciderFields
          draft={decider}
          onChange={setDecider}
          score={score}
          level={level}
          autoOpen={
            level &&
            score.home + score.away > 0 &&
            (rule.then === 'shootout' || rule.extraTime !== undefined)
          }
          teams={{ home, away }}
          people={{ home: squadOf(home.lineup), away: squadOf(away.lineup) }}
          squad={squad}
          goalsCreated
          society={deciders.defaults.society}
          bestOf={deciders.defaults.bestOf}
        />
      </div>
    </Sheet>
  )
}
