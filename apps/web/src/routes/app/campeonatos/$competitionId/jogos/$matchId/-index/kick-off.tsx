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
 * A game ahead, for an organizer: starting it is the way in, as on a
 * pelada's Dia do jogo (the clock, a tap per goal, then who scored and who
 * passed), so it is the big button. The bare score stays one step aside, for
 * a game nobody followed live (C12.43).
 */
export function KickOff({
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
  const [starting, setStarting] = useState(false)
  const [scoring, setScoring] = useState(false)
  const title = intl.formatMessage({ id: 'game.page.start.title' })

  return (
    <section
      aria-labelledby="game-kickoff-heading"
      className="flex flex-col gap-3"
      data-testid="game-kickoff"
    >
      <div className="flex items-center gap-1">
        <h2 id="game-kickoff-heading" className="font-display text-3xl leading-none uppercase">
          {title}
        </h2>
        <FieldHelp label={title} help={intl.formatMessage({ id: 'game.page.start.help' })} />
      </div>
      {/*
       * The start is the way in; the bare score is quieter on purpose, under
       * it on a phone and after it where there is room, so it never reads as
       * an equal choice.
       */}
      <div className="flex flex-col gap-2 @2xl/game:flex-row @2xl/game:items-center @2xl/game:gap-4">
        <Button
          size="court"
          fullWidth
          pending={starting}
          data-testid="game-start"
          className="@2xl/game:flex-1"
          onClick={() => {
            buzz([30, 50, 30])
            setStarting(true)
            void startMatch({ matchId: match.id }).then((started) => {
              if (!started) setStarting(false)
            })
          }}
        >
          <Play aria-hidden="true" className="size-6" />
          <FormattedMessage id="game.page.start" />
        </Button>
        <Button
          variant="ghost"
          data-testid="game-score-only"
          className="self-center"
          onClick={() => {
            setScoring(true)
          }}
        >
          <Hash aria-hidden="true" className="size-4" />
          <FormattedMessage id="game.page.scoreOnly" />
        </Button>
      </div>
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
    </section>
  )
}

/**
 * The score alone, with the pelada's two counters. Saved, the game is
 * finished and its page says what is still missing.
 */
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
