import {
  deciderOf,
  scoreOf,
  sideNow,
  type Match,
  type MatchEvent,
  type PlayerId,
  type Score,
  type Shootout,
  type ShootoutState,
  type ShootoutStyle,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { Ellipsis, Hash, RotateCcw, Undo2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { StageCard } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { cancelDecider, saveDecider, startShootout } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { type Squad } from '../../use-squad'
import { buzz } from '../buzz'
import { ScoreSides } from '../score-sides'
import { AskSheet } from './ask-sheet'
import { ShootoutBoard, ShootoutWon, stageMain } from './shootout-board'
import { ShootoutSetup } from './shootout-setup'
import { useShootout } from './use-shootout'

/** What a shoot-out starts from when nobody changes it (design/match-deciders.md 2.5). */
export type ShootoutDefaults = {
  bestOf: number
  style: ShootoutStyle
  /** The game format is society: the running kind is offered. */
  society: boolean
}

type Shared = {
  match: Match
  events: readonly MatchEvent[]
  teams: Record<Side, TeamSheet>
  people: Record<Side, readonly PlayerId[]>
  squad: Squad
  defaults: ShootoutDefaults
  /** Shows the board's own score line, where no scoreboard above says it. */
  ownHeader: boolean
  finish: { label: 'end' | 'close'; onFinish: () => void }
}

/**
 * A match's shoot-out, played: the set-up until it starts, then the board
 * over the match's standing shoot-out, with its menu (start again, the score
 * alone, back to the game). Live on Dia do jogo and a championship game, and
 * in the sheet that decides a level match already ended.
 */
export function ShootoutFlow({
  onBack,
  ...props
}: Shared & {
  /** Leaves the set-up with nothing written, or the board once its line is taken back. */
  onBack: () => void
}) {
  const { match, events, teams, defaults } = props
  const standing = deciderOf(match, events)
  const shootout = standing?.kind === 'shootout' ? standing : undefined
  const [restarting, setRestarting] = useState(false)

  if (shootout === undefined || restarting) {
    return (
      <ShootoutSetup
        teams={teams}
        bestOf={shootout?.bestOf ?? defaults.bestOf}
        kickStyle={shootout?.style ?? defaults.style}
        society={defaults.society}
        onBack={() => {
          if (restarting) setRestarting(false)
          else onBack()
        }}
        onStart={(choice) => {
          buzz([30, 50, 30])
          setRestarting(false)
          void startShootout({
            matchId: match.id,
            bestOf: choice.bestOf,
            style: choice.style,
            firstTeamId: teams[choice.first].id,
          })
        }}
      />
    )
  }

  const menu = (
    <ShootoutMenu
      {...props}
      shootout={shootout}
      onRestart={() => {
        setRestarting(true)
      }}
      onBack={onBack}
    />
  )
  return (
    <StageCard>
      {shootout.state === undefined ? (
        <Declared {...props} shootout={shootout} menu={menu} />
      ) : (
        <LiveBoard {...props} shootout={{ ...shootout, state: shootout.state }} menu={menu} />
      )}
    </StageCard>
  )
}

/** A standing shoot-out played kick by kick. */
function LiveBoard({
  match,
  events,
  teams,
  people,
  squad,
  ownHeader,
  finish,
  shootout,
  menu,
}: Shared & { shootout: Shootout & { state: ShootoutState }; menu: ReactNode }) {
  const model = useShootout(match, shootout)
  /* The keeper facing a side's kicks stands in the other side's goal slot. */
  function keeperFacing(side: Side): PlayerId | undefined {
    const facing = sideNow(match, events, side === 'home' ? 'away' : 'home')
    return facing?.lineup.slots[0] ?? undefined
  }
  return (
    <ShootoutBoard
      model={model}
      teams={teams}
      people={people}
      squad={squad}
      keepers={{ home: keeperFacing('home'), away: keeperFacing('away') }}
      gameScore={ownHeader ? scoreOf(match, events) : undefined}
      finish={finish}
      menu={menu}
    />
  )
}

/** A shoot-out written down as its score alone: who won, and the end. */
function Declared({
  teams,
  finish,
  shootout,
  menu,
}: Shared & { shootout: Shootout; menu: ReactNode }) {
  const teamName = useTeamName()
  return (
    <section className="flex flex-col gap-3" data-testid="shootout-declared">
      <div className="flex items-center justify-end">{menu}</div>
      {shootout.winner !== undefined && shootout.score !== null ? (
        <ShootoutWon
          winner={teamName(teams[shootout.winner])}
          score={shootout.score}
          kickStyle={shootout.style}
        />
      ) : null}
      <Button
        size="court"
        fullWidth
        className={stageMain}
        data-testid="shootout-finish"
        onClick={() => {
          buzz([60, 40, 60])
          finish.onFinish()
        }}
      >
        <FormattedMessage id={finish.label === 'end' ? 'shootout.end' : 'shootout.close'} />
      </Button>
    </section>
  )
}

/**
 * The board's menu: start again (asking first when a kick exists), the score
 * alone, and back to the game, which takes the shoot-out's line back.
 */
function ShootoutMenu({
  match,
  teams,
  shootout,
  onRestart,
  onBack,
}: Shared & { shootout: Shootout; onRestart: () => void; onBack: () => void }) {
  const intl = useIntl()
  const [asking, setAsking] = useState<'restart' | 'back'>()
  const [scoring, setScoring] = useState(false)
  const kicked = shootout.kicks.length > 0

  function back(): void {
    void cancelDecider({ matchId: match.id, eventId: shootout.eventId })
    onBack()
  }

  return (
    <>
      <Menu
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'shootout.menu' })}
            tone="onStage"
            data-testid="shootout-menu"
          >
            <Ellipsis aria-hidden="true" />
          </IconButton>
        }
      >
        <MenuItem
          icon={<RotateCcw />}
          testId="shootout-restart"
          onSelect={() => {
            if (kicked) setAsking('restart')
            else onRestart()
          }}
        >
          <FormattedMessage id="shootout.restart" />
        </MenuItem>
        <MenuItem
          icon={<Hash />}
          testId="shootout-score-only"
          onSelect={() => {
            setScoring(true)
          }}
        >
          <FormattedMessage id="shootout.scoreOnly" />
        </MenuItem>
        <MenuItem
          icon={<Undo2 />}
          testId="shootout-back"
          onSelect={() => {
            if (kicked) setAsking('back')
            else back()
          }}
        >
          <FormattedMessage id="decider.back" />
        </MenuItem>
      </Menu>
      <AskSheet
        open={asking !== undefined}
        onOpenChange={(open) => {
          if (!open) setAsking(undefined)
        }}
        question={intl.formatMessage({
          id: asking === 'back' ? 'shootout.cancel.ask' : 'shootout.restart.ask',
        })}
        confirm={intl.formatMessage({
          id: asking === 'back' ? 'decider.back' : 'shootout.restart',
        })}
        testId="shootout-ask"
        onConfirm={() => {
          if (asking === 'back') back()
          else onRestart()
        }}
      />
      <ScoreOnlySheet
        open={scoring}
        onOpenChange={setScoring}
        match={match}
        teams={teams}
        shootout={shootout}
      />
    </>
  )
}

/**
 * "So lancar o placar": the shoot-out's score typed in, replacing what the
 * board had. Confirmed first, as everything written down afterwards.
 */
function ScoreOnlySheet({
  open,
  onOpenChange,
  match,
  teams,
  shootout,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  teams: Record<Side, TeamSheet>
  shootout: Shootout
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [score, setScore] = useState<Score>(
    () => shootout.score ?? shootout.state?.scored ?? { home: 0, away: 0 },
  )
  const [saving, setSaving] = useState(false)
  const level = score.home === score.away
  function side(which: Side) {
    const name = teamName(teams[which])
    return {
      name,
      colours: teams[which].colours,
      value: score[which],
      min: 0,
      max: 60,
      decreaseLabel: intl.formatMessage({ id: 'deciderFields.shootout.less' }, { team: name }),
      increaseLabel: intl.formatMessage({ id: 'deciderFields.shootout.more' }, { team: name }),
      testId: `shootout-score-${which}`,
    }
  }
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'shootout.scoreOnly' })}
      testId="shootout-score-sheet"
      footer={
        <Button
          fullWidth
          pending={saving}
          disabled={level}
          data-testid="shootout-score-save"
          onClick={() => {
            setSaving(true)
            void saveDecider({
              matchId: match.id,
              shootout: {
                ...(shootout.style === 'running' ? { style: 'running' } : {}),
                bestOf: shootout.bestOf,
                ...(shootout.first === undefined
                  ? {}
                  : { first: shootout.first === 'home' ? match.homeTeamId : match.awayTeamId }),
                score,
              },
            }).then((saved) => {
              setSaving(false)
              if (saved) onOpenChange(false)
            })
          }}
        >
          <FormattedMessage
            id={level ? 'deciderFields.problem.level' : 'shootout.scoreOnly.save'}
          />
        </Button>
      }
    >
      <ScoreSides
        label={intl.formatMessage({ id: 'deciderFields.shootout' }, { style: shootout.style })}
        home={side('home')}
        away={side('away')}
        onChange={(which, value) => {
          setScore({ ...score, [which]: value })
        }}
      />
    </Sheet>
  )
}
