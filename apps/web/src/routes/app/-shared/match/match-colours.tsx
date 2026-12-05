import {
  freePaletteEntry,
  paletteColour,
  type BoardTeam,
  type Match,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TeamBadge } from '@/components/ui/team-badge'
import { TeamPaint } from '@/components/ui/team-paint'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { setMatchColours, teamPicture } from '@/lib/data'
import { ColoursEditor } from '../colours-editor'
import { useTeamName } from '@/lib/team-label'

/* One name per shirt, in the team's order. */
const shirtNames = [
  'colours.slot.primary',
  'colours.slot.secondary',
  'colours.slot.tertiary',
] as const

/**
 * The shirt each side wore in this match: one of the team's, or any colour
 * when two teams clash. Only this match changes: the teams keep their own colours.
 * Side by side from a tablet up, one under the other on a phone.
 */
export function MatchColoursSheet({
  open,
  onOpenChange,
  match,
  home,
  away,
  teams,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  home: TeamSheet
  away: TeamSheet
  /** The session's teams now, to take their current colours from. */
  teams: readonly BoardTeam[]
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={intl.formatMessage({ id: 'match.colours' })}
      description={intl.formatMessage({ id: 'match.colours.hint' })}
    >
      <div className="grid grid-cols-1 gap-6 pb-4 md:grid-cols-2">
        <SideColours
          match={match}
          side="home"
          sheet={home}
          team={teams.find((row) => row.id === home.id)}
        />
        <SideColours
          match={match}
          side="away"
          sheet={away}
          team={teams.find((row) => row.id === away.id)}
        />
      </div>
    </Sheet>
  )
}

function SideColours({
  match,
  side,
  sheet,
  team,
}: {
  match: Match
  side: Side
  sheet: TeamSheet
  team: BoardTeam | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const worn = sheet.colours?.[0]
  const shirts = team?.colours ?? []
  return (
    <section className="flex min-w-0 flex-col gap-3" data-testid={`match-colours-${side}`}>
      <h3 className="flex min-w-0 items-center gap-2 font-semibold">
        <TeamBadge
          colours={sheet.colours}
          picture={teamPicture(sheet)}
          name={teamName(sheet)}
          size="sm"
        />
        <span className="truncate">{teamName(sheet)}</span>
      </h3>
      {shirts.length > 0 && team ? (
        <div
          role="group"
          aria-label={intl.formatMessage({ id: 'match.colours.shirts' }, { team: teamName(team) })}
          className="flex flex-wrap gap-2"
        >
          {shirts.map((colour, index) => (
            <button
              key={colour}
              type="button"
              aria-pressed={colour === worn}
              data-testid={`match-colours-${side}-shirt-${index}`}
              className={cn(
                'flex min-h-11 min-w-16 flex-col items-center gap-1 rounded-xl p-1.5 text-xs font-semibold',
                colour === worn ? 'bg-surface-muted ring-2 ring-text' : 'hover:bg-surface-muted',
              )}
              onClick={() => {
                void setMatchColours({ matchId: match.id, side, colours: [colour] })
              }}
            >
              <TeamPaint colours={[colour]}>
                <span
                  aria-hidden="true"
                  className="size-8 rounded-full border border-border bg-surface painted:bg-team"
                />
              </TeamPaint>
              <FormattedMessage id={shirtNames[index] ?? 'colours.slot.tertiary'} />
            </button>
          ))}
        </div>
      ) : null}
      <ColoursEditor
        colours={worn === undefined ? undefined : [worn]}
        base={team?.colours?.[0] ?? paletteColour(freePaletteEntry([]))}
        max={1}
        testId={`match-colours-${side}-list`}
        onChange={(colours) => {
          void setMatchColours({ matchId: match.id, side, colours })
        }}
      />
      {sheet.colours === undefined ? null : (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          data-testid={`match-colours-${side}-none`}
          onClick={() => {
            void setMatchColours({ matchId: match.id, side, colours: null })
          }}
        >
          <FormattedMessage id="match.colours.none" />
        </Button>
      )}
    </section>
  )
}
