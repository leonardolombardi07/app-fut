import {
  freePaletteEntry,
  paletteColour,
  type BoardTeam,
  type Match,
  type Side,
  type SideSheet,
} from '@repo/domain'
import { Palette } from 'lucide-react'
import { type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Popover } from '@/components/ui/popover'
import { TeamBadge } from '@/components/ui/team-badge'
import { Tooltip } from '@/components/ui/tooltip'
import {
  editCompetitionTeams,
  editTeams,
  setMatchColours,
  teamPicture,
  useMatchTeams,
} from '@/lib/data'
import { useTeamName } from '@/lib/team-label'
import { ColoursEditor } from '../colours-editor'
import { ColourChoices } from '../team-board/team-colour'

/**
 * A side's colours while its match is played, from the lineup sheet. The
 * team's shirts change (`editTeams` in a pelada, `editCompetitionTeams` in a
 * championship), and so does the shirt this match keeps for the side
 * (`setMatchColours`), so the board repaints now. Matches already finished
 * keep the shirt they were played in: a match's sides are the past
 * (architecture.md section 18). A side whose team is gone changes this match only.
 */
export function SideColour({ match, side, sheet }: { match: Match; side: Side; sheet: SideSheet }) {
  const intl = useIntl()
  const teamName = useTeamName()
  const teams = useMatchTeams(match)
  const team = teams.find((row) => row.id === sheet.id)
  const label = intl.formatMessage({ id: 'board.team.colour' }, { team: teamName(sheet) })

  function paint(after: BoardTeam[]): void {
    const { context } = match
    const was = team?.colours?.[0]
    const now = after.find((row) => row.id === sheet.id)?.colours?.[0]
    void (
      context.kind === 'session'
        ? editTeams({ sessionId: context.sessionId, before: teams, after })
        : editCompetitionTeams({ competitionId: context.competitionId, before: teams, after })
    ).then((saved) => {
      /* A refused edit changes nothing; an alternative shirt changed leaves the one worn. */
      if (!saved || now === was) return
      void setMatchColours({ matchId: match.id, side, colours: now === undefined ? null : [now] })
    })
  }

  return (
    <Popover
      title={label}
      align="end"
      trigger={<Trigger sheet={sheet} side={side} label={label} />}
    >
      {team ? (
        <ColourChoices
          team={team}
          teams={[...teams]}
          onEdit={(edit) => {
            paint(edit.teams)
          }}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ColoursEditor
            colours={sheet.colours?.slice(0, 1)}
            base={sheet.colours?.[0] ?? paletteColour(freePaletteEntry([]))}
            max={1}
            testId={`lineup-colours-${side}-list`}
            onChange={(colours) => {
              void setMatchColours({ matchId: match.id, side, colours })
            }}
          />
          {sheet.colours === undefined ? null : (
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => {
                void setMatchColours({ matchId: match.id, side, colours: null })
              }}
            >
              <FormattedMessage id="match.colours.none" />
            </Button>
          )}
        </div>
      )}
    </Popover>
  )
}

/** The side's badge with a brush beside it, as one 44px target; it takes the popover's trigger props. */
function Trigger({
  sheet,
  side,
  label,
  ...props
}: Omit<ComponentProps<'button'>, 'children'> & { sheet: SideSheet; side: Side; label: string }) {
  const teamName = useTeamName()
  return (
    <Tooltip label={label}>
      <button
        type="button"
        data-testid={`lineup-colours-${side}`}
        className="flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-border bg-surface pr-2 pl-1 text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
        {...props}
      >
        <TeamBadge
          colours={sheet.colours}
          picture={teamPicture(sheet)}
          name={teamName(sheet)}
          size="sm"
        />
        <Palette aria-hidden="true" className="size-4" />
        <span className="sr-only">{label}</span>
      </button>
    </Tooltip>
  )
}
