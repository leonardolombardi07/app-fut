import { bondOf, knowEachOther, squadOf, type BoardTeam, type GroupId } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { Meter } from '@/components/ui/meter'
import { useFormat } from '@/lib/format'
import { TeamFormations } from '../lineup-editor/team-formations'
import { relationOf, strengthOf } from '../team-board/board-state'
import { pictured, reformed, renamed, type Edit } from '../team-board/team-actions'
import { TeamAvatarField } from '../team-board/team-avatar-field'
import { type TeamPageData } from './team-page-data'
import { TeamColours } from './team-colours'

/** Picture, name, colours, size and formation. Each applies as it is set. */
export function TeamSettings({
  team,
  teams,
  groupId,
  onEdit,
}: {
  team: BoardTeam
  teams: BoardTeam[]
  groupId: GroupId
  onEdit: (edit: Edit) => void
}) {
  const intl = useIntl()
  return (
    <div
      className="grid grid-cols-1 items-start gap-4 @2xl:grid-cols-2 @4xl:grid-cols-1"
      data-testid="team-settings"
    >
      <TeamAvatarField
        team={team}
        groupId={groupId}
        onChange={(avatar) => {
          const edit = pictured(teams, team, avatar)
          if (edit) onEdit(edit)
        }}
      />
      <TextField
        /* A name changed elsewhere, or by undo, replaces what this field started with. */
        key={team.name}
        label={intl.formatMessage({ id: 'team.name' })}
        required
        defaultValue={team.name}
        maxLength={24}
        data-testid="team-name"
        onBlur={(event) => {
          const edit = renamed(teams, team, event.target.value)
          if (edit) onEdit(edit)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
      />
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-sm font-semibold">
          <FormattedMessage id="board.team.ownColour" />
        </span>
        <TeamColours team={team} teams={teams} onEdit={onEdit} />
      </div>
      <TeamFormations
        team={team}
        onChange={(next) => {
          onEdit(reformed(teams, next))
        }}
      />
    </div>
  )
}

/** What a team is made of: its strength per group of attributes and who knows whom. */
export function teamFacts(team: BoardTeam, day: TeamPageData) {
  const { squad, bonds } = day
  const members = squadOf(team.lineup)
  const groups = strengthOf(members, squad)

  let pairs = 0
  let acquainted = 0
  let friends = 0
  members.forEach((a, index) => {
    for (const b of members.slice(index + 1)) {
      pairs += 1
      if (knowEachOther(bondOf(bonds, a, b))) acquainted += 1
      if (relationOf(bonds, a, b) === 'friend') friends += 1
    }
  })
  return { members, groups, pairs, acquainted, friends }
}

/** What the team is good at: its strength per group of attributes. */
export function TeamStrengths({ team, day }: { team: BoardTeam; day: TeamPageData }) {
  const intl = useIntl()
  const format = useFormat()
  const { groups } = teamFacts(team, day)
  return (
    <dl
      className="grid max-w-3xl grid-cols-1 gap-x-8 gap-y-2 @2xl:grid-cols-2"
      data-testid="team-strengths"
    >
      {groups.map(({ group, value }) => (
        <div key={group}>
          <dt className="text-sm text-text-muted">
            <FormattedMessage id={`attribute.group.${group}`} />
          </dt>
          <dd>
            {value === null ? (
              format.score(value)
            ) : (
              <Meter
                label={intl.formatMessage({ id: `attribute.group.${group}` })}
                value={value}
                max={100}
                valueText={format.score(value)}
              />
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Who knows whom in the team. */
export function TeamChemistry({ team, day }: { team: BoardTeam; day: TeamPageData }) {
  const { pairs, acquainted, friends } = teamFacts(team, day)
  return pairs === 0 ? (
    <p className="text-sm text-text-muted" data-testid="team-chemistry">
      <FormattedMessage id="team.chemistry.none" />
    </p>
  ) : (
    <ul className="text-sm" data-testid="team-chemistry">
      <li className="py-1">
        <FormattedMessage id="team.chemistry.know" values={{ count: acquainted, pairs }} />
      </li>
      <li className="py-1">
        <FormattedMessage id="team.chemistry.friends" values={{ count: friends }} />
      </li>
    </ul>
  )
}
