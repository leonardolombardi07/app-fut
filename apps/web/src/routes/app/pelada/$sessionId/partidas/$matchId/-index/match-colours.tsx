import { kitColour } from '@repo/design-tokens'
import {
  TeamColour,
  sameColours,
  type BoardTeam,
  type Match,
  type Side,
  type TeamSheet,
} from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { KitBadge } from '@/components/ui/kit-badge'
import { Sheet } from '@/components/ui/sheet'
import { setMatchColours } from '@/lib/data'
import { ColoursEditor } from '../../../../../-shared/colours-editor'

/**
 * The colours each side wore in this match, such as bibs over shirts when
 * two teams clash. Only this match changes: the teams keep their own colours.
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
  return (
    <section className="flex min-w-0 flex-col gap-3" data-testid={`match-colours-${side}`}>
      <h3 className="flex min-w-0 items-center gap-2 font-semibold">
        <KitBadge kit={sheet.kit} colours={sheet.colours} name={sheet.name} size="sm" />
        <span className="truncate">{sheet.name}</span>
      </h3>
      <ColoursEditor
        colours={sheet.colours}
        base={TeamColour.parse(kitColour(sheet.kit))}
        testId={`match-colours-${side}-list`}
        onChange={(colours) => {
          void setMatchColours({ matchId: match.id, side, colours })
        }}
      />
      <div className="flex flex-wrap gap-2">
        {team && !sameColours(team.colours, sheet.colours) ? (
          <Button
            variant="secondary"
            size="sm"
            data-testid={`match-colours-${side}-team`}
            onClick={() => {
              void setMatchColours({ matchId: match.id, side, colours: team.colours ?? null })
            }}
          >
            <FormattedMessage id="match.colours.team" values={{ team: team.name }} />
          </Button>
        ) : null}
        {sheet.colours === undefined ? null : (
          <Button
            variant="ghost"
            size="sm"
            data-testid={`match-colours-${side}-kit`}
            onClick={() => {
              void setMatchColours({ matchId: match.id, side, colours: null })
            }}
          >
            <FormattedMessage id="match.colours.kit" />
          </Button>
        )}
      </div>
    </section>
  )
}
