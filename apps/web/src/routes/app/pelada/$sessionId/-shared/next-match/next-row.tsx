import {
  squadOf,
  streakOf,
  type Bonds,
  type DayLineRow,
  type PlayedMatch,
  type PlayerId,
  type PreviewSide,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { dot, versus } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { type Squad } from '../../../../-shared/use-squad'
import { type MatchUp, type MatchUpHint } from '../match-up/use-match-up'
import { FillPlace, type FillTarget } from './fill-place'
import { NextMatchPanel } from './next-match-panel'
import { OutsideLine } from './outside-line'

/**
 * The hint while a match is being played: a team on the pitch that has won the
 * matches before this one in a row, for the groups where that sends it out
 * whatever happens. Between matches `useMatchUp` gives its own.
 */
export function liveHintOf(
  finished: readonly PlayedMatch[],
  playing: readonly TeamSheet[],
): MatchUpHint {
  let best: MatchUpHint
  for (const team of playing) {
    const wins = streakOf(finished, team.id)
    if (wins >= 2 && (best?.kind !== 'streak' || wins > best.wins)) {
      best = { kind: 'streak', team, wins }
    }
  }
  return best
}

export type CallOutProps = {
  /** The day's line, with the match being played and the next one. */
  line: readonly DayLineRow[]
  /** Who is looking. */
  viewerId: PlayerId
  /** Both sides of the next match as they are shown. */
  shown: Record<Side, PreviewSide>
  /** The match being played, to name the team of someone on the pitch. */
  now?: Record<Side, TeamSheet> | undefined
  /** Who was told to sit the next one out. */
  resting?: ReadonlySet<PlayerId> | undefined
}

/**
 * The viewer's own place in the next match, in one line: "Você entra na
 * próxima, pelo Verde", "Você é o 2º de fora". Plain props, so any screen of
 * the day can show it to a player without the panel. Nothing when the viewer
 * is not in the day's line.
 */
export function CallOut({ line, viewerId, shown, now, resting }: CallOutProps) {
  const teamName = useTeamName()
  const row = line.find((entry) => entry.playerId === viewerId)
  if (!row) return null
  const { standing, lentTo, outsideFor } = row

  function says() {
    if (standing.where === 'outside') {
      if (resting?.has(viewerId) === true) return <FormattedMessage id="nextRow.you.resting" />
      return <FormattedMessage id="nextRow.you.outside" values={{ turn: standing.turn }} />
    }
    if (standing.where === 'next') {
      const there = shown[standing.side]
      if (there.kind !== 'team') return null
      const team = teamName(there.sheet)
      if (lentTo !== undefined) {
        return <FormattedMessage id="nextRow.you.lent" values={{ team }} />
      }
      return (
        <FormattedMessage
          id={outsideFor > 0 ? 'nextRow.you.enters' : 'nextRow.you.stays'}
          values={{ team }}
        />
      )
    }
    /* On the pitch and already in the next match: a rematch, or sides by hand. */
    for (const side of [shown.home, shown.away]) {
      if (side.kind === 'team' && squadOf(side.sheet.lineup).includes(viewerId)) {
        return <FormattedMessage id="nextRow.you.stays" values={{ team: teamName(side.sheet) }} />
      }
    }
    /* On the pitch: whoever wins stays, so the result decides. */
    const wearing = now?.[standing.side]
    const winnerStays = shown.home.kind === 'winner' || shown.away.kind === 'winner'
    if (!wearing || !winnerStays) return null
    return <FormattedMessage id="nextRow.you.ifWins" values={{ team: teamName(wearing) }} />
  }

  const text = says()
  if (text === null) return null
  return (
    <p
      className="rounded-xl bg-surface-muted px-3 py-2 text-sm font-semibold"
      data-testid="next-you"
    >
      {text}
    </p>
  )
}

/** A side of the next match as the row names it. */
function RowSide({ side }: { side: PreviewSide }) {
  const teamName = useTeamName()
  if (side.kind === 'winner') {
    return (
      <span className="truncate text-text-muted">
        <FormattedMessage id="nextMatch.winner" />
      </span>
    )
  }
  const name = teamName(side.sheet)
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <TeamBadge
        colours={side.sheet.colours}
        picture={teamPicture(side.sheet)}
        name={name}
        size="sm"
      />
      <span className="truncate font-semibold">{name}</span>
    </span>
  )
}

/** Places still empty on the sides that are known, where lineups are kept at all. */
function missingOf(shown: Record<Side, PreviewSide>): number {
  let missing = 0
  for (const side of [shown.home, shown.away]) {
    if (side.kind !== 'team' || squadOf(side.sheet.lineup).length === 0) continue
    missing += side.sheet.lineup.slots.filter((id) => id === null).length
  }
  return missing
}

/**
 * "Próxima: Verde x quem ganhar · faltam 2" under "Encerrar jogo": one row in
 * the thumb zone that opens the next match as a sheet, so it can be settled
 * while the ball rolls. Read-only for whoever may not run the board, with
 * their own turn called out under it.
 */
export function NextRow({
  matchUp,
  squad,
  bonds,
  viewerId,
  now,
  hint,
  readOnly = false,
}: {
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  viewerId: PlayerId
  /** The match being played. */
  now?: Record<Side, TeamSheet> | undefined
  /** What the panel says under its rules; `matchUp.hint` when absent. */
  hint?: MatchUpHint
  readOnly?: boolean
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<FillTarget>()
  const { shown, selected, line, resting } = matchUp
  const sameTeams = selected?.key === 'rematch'
  const missing = selected?.choice.kind === 'bare' ? 0 : missingOf(shown)
  const panelUp = hint === undefined ? matchUp : { ...matchUp, hint }

  return (
    <div className="flex flex-col gap-2" data-testid="next-row">
      <button
        type="button"
        data-testid="next-row-open"
        onClick={() => {
          setOpen(true)
        }}
        className="flex min-h-12 w-full items-center gap-2 rounded-2xl border-2 border-border px-3 text-left text-sm hover:bg-surface-muted"
      >
        <span className="shrink-0 text-xs font-semibold tracking-wide text-text-muted uppercase">
          <FormattedMessage id="nextMatch.next" />
        </span>
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          {sameTeams ? (
            <span className="truncate font-semibold">
              <FormattedMessage id="nextMatch.sameTeams" />
            </span>
          ) : (
            <>
              <RowSide side={shown.home} />
              <span className="shrink-0 text-text-muted">{versus}</span>
              <RowSide side={shown.away} />
            </>
          )}
          {missing > 0 ? (
            <span className="shrink-0 text-text-muted">
              {dot}
              <FormattedMessage id="nextMatch.short" values={{ count: missing }} />
            </span>
          ) : null}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
        <span className="sr-only">
          <FormattedMessage id={readOnly ? 'nextRow.see' : 'nextRow.open'} />
        </span>
      </button>
      <CallOut line={line} viewerId={viewerId} shown={shown} now={now} resting={resting} />
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={intl.formatMessage({ id: 'nextMatch.title' })}
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        testId="next-row-sheet"
        footer={
          <Button
            fullWidth
            data-testid="next-row-back"
            onClick={() => {
              setOpen(false)
            }}
          >
            <FormattedMessage id="nextRow.back" />
          </Button>
        }
      >
        <div className="flex flex-col gap-5">
          <NextMatchPanel matchUp={panelUp} squad={squad} bonds={bonds} readOnly={readOnly} />
          <OutsideLine
            line={line}
            squad={squad}
            resting={resting}
            {...(readOnly
              ? {}
              : {
                  onPick: (playerId: PlayerId) => {
                    setAsked({ kind: 'outside', playerId })
                  },
                })}
          />
        </div>
        {/* Inside the sheet, so it opens over it instead of closing it. */}
        {readOnly ? null : (
          <FillPlace
            target={asked}
            onClose={() => {
              setAsked(undefined)
            }}
            matchUp={matchUp}
            squad={squad}
          />
        )}
      </Sheet>
    </div>
  )
}
