import {
  positionFit,
  positionsOf,
  type BoardTeam,
  type PlayerId,
  type Position,
  type PositionFit,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { CircleCheck, Info, Lightbulb, TriangleAlert, type LucideIcon } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { type Squad } from '../use-squad'
import { ToolbarButton, ToolbarPanel } from '../team-editor/toolbar-panel'

type Fit = {
  playerId: PlayerId
  name: string
  /** The place they stand in. */
  position: Position
  /** Their own main position. Absent: they said only other positions. */
  main: Position | undefined
  fit: PositionFit
}

const looks: Record<PositionFit, { icon: LucideIcon; text: string; message: MessageKey }> = {
  never: { icon: TriangleAlert, text: 'text-warning', message: 'positionFit.never' },
  sameLine: { icon: Info, text: 'text-text-muted', message: 'positionFit.sameLine' },
  other: { icon: CircleCheck, text: 'text-positive', message: 'positionFit.other' },
  main: { icon: CircleCheck, text: 'text-positive', message: 'positionFit.main' },
}

/* Worst first: what most likely wants a change. */
const rank: Record<PositionFit, number> = { never: 0, sameLine: 1, other: 2, main: 3 }

/** How each place of a team suits who stands in it. The bench has no place to judge. */
function fitsOf(team: BoardTeam, squad: Squad): Fit[] {
  const positions = positionsOf(team.lineup)
  return team.lineup.slots.flatMap((playerId, index) => {
    const person = playerId === null ? undefined : squad.byId.get(playerId)
    const position = positions[index]
    if (!person || position === undefined) return []
    const fit = positionFit(person.player, position)
    if (fit === null) return []
    return [
      {
        playerId: person.id,
        name: person.name,
        position,
        main: person.position,
        fit,
      },
    ]
  })
}

/** Worth a look: who plays away from where they say they play. */
function needsLook(fit: Fit): boolean {
  return fit.fit === 'never' || fit.fit === 'sameLine'
}

function FitLine({ fit }: { fit: Fit }) {
  const intl = useIntl()
  const look = looks[fit.fit]
  return (
    <p className="flex items-start gap-2 text-sm" data-testid={`position-fit-${fit.playerId}`}>
      <look.icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', look.text)} />
      <span>
        <FormattedMessage
          id={look.message}
          values={{
            name: fit.name,
            position: intl.formatMessage({ id: `position.${fit.position}` }),
            main: intl.formatMessage({ id: `position.${fit.main ?? 'none'}` }),
          }}
        />
      </span>
    </p>
  )
}

/**
 * Suggestions about the team on the pitch, as the session board has for all
 * teams: who stands away from their position, or where they never play. Read
 * from the positions people list, so worded softly.
 */
export function PositionTips({
  team,
  squad,
  editable,
}: {
  team: BoardTeam
  squad: Squad
  /** Who edits taps a player to select them, and sees their own line there. */
  editable: boolean
}) {
  const intl = useIntl()
  const fits = fitsOf(team, squad).sort((a, b) => rank[a.fit] - rank[b.fit])
  const flagged = fits.filter(needsLook)
  const label = intl.formatMessage({ id: 'positionFit.tips' })
  return (
    <ToolbarPanel
      title={label}
      testId="team-position-tips"
      trigger={
        <ToolbarButton
          label={label}
          testId="team-position-tips-open"
          icon={<Lightbulb aria-hidden="true" className="size-5" />}
          count={flagged.length}
          countText={intl.formatMessage({ id: 'positionFit.count' }, { count: flagged.length })}
          tone="warning"
          mark={
            fits.length > 0 ? (
              <CircleCheck
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-surface text-positive"
              />
            ) : undefined
          }
        />
      }
    >
      {flagged.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-text-muted">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-positive" />
          <FormattedMessage id="positionFit.none" />
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {flagged.map((fit) => (
            <li key={fit.playerId}>
              <FitLine fit={fit} />
            </li>
          ))}
        </ul>
      )}
      {editable ? (
        <p className="border-t border-border pt-3 text-xs text-text-muted">
          <FormattedMessage id="positionFit.hint" />
        </p>
      ) : null}
    </ToolbarPanel>
  )
}

/** For the selected player: how their place suits them. Nothing on the bench or waiting. */
export function PositionNote({
  team,
  squad,
  playerId,
}: {
  team: BoardTeam
  squad: Squad
  playerId: PlayerId
}) {
  const fit = fitsOf(team, squad).find((row) => row.playerId === playerId)
  if (!fit) return null
  return (
    <div className="mt-2 border-t border-border pt-2" data-testid="selection-position-fit">
      <FitLine fit={fit} />
    </div>
  )
}
