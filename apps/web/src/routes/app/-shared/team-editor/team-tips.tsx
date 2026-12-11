import { type BoardTeam, type TeamId } from '@repo/domain'
import { CircleCheck, Lightbulb } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { useTeamName } from '@/lib/team-label'
import { suggestionsByTeam, suggestionsFor, type Suggestion } from './suggestions'
import { TipItem, type Tips } from './suggestions-panel'
import { ToolbarButton, ToolbarSide } from './toolbar-panel'

/**
 * A team's own suggestions, from its column's head: the bulb and how many,
 * opening them in the side panel as the board's are. Nothing to suggest, no
 * bulb.
 */
export function TeamTips({
  team,
  tips,
  board,
}: {
  team: BoardTeam
  /** This team's, from `suggestionsByTeam`. */
  tips: readonly Suggestion[]
  /** What the open panel reads again on every change: a fix may change another team. */
  board: Tips
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const name = teamName(team)
  const label = intl.formatMessage({ id: 'board.team.tips' }, { team: name })
  const tone = tips.some((tip) => tip.severity === 'danger')
    ? 'danger'
    : tips.some((tip) => tip.severity === 'warning')
      ? 'warning'
      : 'default'
  return (
    <ToolbarSide
      sideKey={`team-tips-${team.id}`}
      testId={`team-tips-${team.id}`}
      content={{
        value: { board, teamId: team.id, label },
        title: (value: Shown) => value.label,
        body: (value: Shown) => <TeamTipsBody {...value} />,
      }}
      trigger={
        tips.length === 0 ? null : (
          <ToolbarButton
            label={label}
            testId={`team-tips-open-${team.id}`}
            icon={<Lightbulb aria-hidden="true" className="size-4.5" />}
            count={tips.length}
            countText={intl.formatMessage({ id: 'board.team.tips.count' }, { count: tips.length })}
            tone={tone}
          />
        )
      }
    />
  )
}

type Shown = { board: Tips; teamId: TeamId; label: string }

/** Read again from the board, so it stays right while the panel is open. */
function TeamTipsBody({ board, teamId }: Shown) {
  const intl = useIntl()
  const { teams, squad, bonds, ties, onEdit } = board
  if (!teams.some((team) => team.id === teamId)) {
    return <EmptyState title={intl.formatMessage({ id: 'teams.none' })} />
  }
  const tips = suggestionsByTeam(suggestionsFor({ teams, squad, bonds, ties })).get(teamId) ?? []
  if (tips.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-text-muted">
        <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-positive" />
        <FormattedMessage id="teams.tips.teams.none" />
      </p>
    )
  }
  return (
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
  )
}
