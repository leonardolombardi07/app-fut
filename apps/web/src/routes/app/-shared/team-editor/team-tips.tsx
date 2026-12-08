import { type BoardTeam } from '@repo/domain'
import { Lightbulb } from 'lucide-react'
import { useIntl } from 'react-intl'
import { type Edit } from '../team-board/team-actions'
import { type Squad } from '../use-squad'
import { useTeamName } from '@/lib/team-label'
import { type Suggestion } from './suggestions'
import { TipItem } from './suggestions-panel'
import { ToolbarButton, ToolbarPanel } from './toolbar-panel'

/**
 * A team's own suggestions, from its column's head: the bulb and how many,
 * opening them right there (beside it on a desktop, a sheet on a phone).
 * Nothing to suggest, no bulb.
 */
export function TeamTips({
  team,
  tips,
  teams,
  squad,
  onEdit,
}: {
  team: BoardTeam
  /** This team's, from `suggestionsByTeam`. */
  tips: readonly Suggestion[]
  /** Every team, in board order: a fix may change another one. */
  teams: BoardTeam[]
  squad: Squad
  onEdit: ((edit: Edit) => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  if (tips.length === 0) return null
  const name = teamName(team)
  const label = intl.formatMessage({ id: 'board.team.tips' }, { team: name })
  const tone = tips.some((tip) => tip.severity === 'danger')
    ? 'danger'
    : tips.some((tip) => tip.severity === 'warning')
      ? 'warning'
      : 'default'
  return (
    <ToolbarPanel
      title={label}
      testId={`team-tips-${team.id}`}
      trigger={
        <ToolbarButton
          label={label}
          testId={`team-tips-open-${team.id}`}
          icon={<Lightbulb aria-hidden="true" className="size-4.5" />}
          count={tips.length}
          countText={intl.formatMessage({ id: 'board.team.tips.count' }, { count: tips.length })}
          tone={tone}
        />
      }
    >
      <ul className="flex flex-col gap-3">
        {tips.map((tip, index) => (
          <TipItem
            key={`${tip.kind}-${String(index)}`}
            item={tip}
            teams={teams}
            squad={squad}
            onEdit={onEdit}
          />
        ))}
      </ul>
    </ToolbarPanel>
  )
}
