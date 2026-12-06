import { squadOf, type Bonds, type PlayerId, type PreviewSide, type Side } from '@repo/domain'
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
import { type MatchUp } from '../match-up/use-match-up'
import { FillPlace, type FillTarget } from './fill-place'
import { NextMatchPanel } from './next-match-panel'
import { OutsideLine } from './outside-line'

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
 * while the ball rolls. Read-only for whoever may not run the board: the same
 * picture, and nobody is told about themself (the panel is the organizer's).
 */
export function NextRow({
  matchUp,
  squad,
  bonds,
  readOnly = false,
}: {
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  readOnly?: boolean
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<FillTarget>()
  const { shown, selected, line, resting } = matchUp
  const sameTeams = selected?.key === 'rematch'
  const missing = selected?.choice.kind === 'bare' ? 0 : missingOf(shown)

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
          <NextMatchPanel matchUp={matchUp} squad={squad} bonds={bonds} readOnly={readOnly} />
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
