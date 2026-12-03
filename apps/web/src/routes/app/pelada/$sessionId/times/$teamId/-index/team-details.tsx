import {
  bondOf,
  fieldGroups,
  groupValue,
  knowEachOther,
  scoreOf,
  sideStart,
  squadOf,
  type BoardTeam,
  type GroupId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { Meter } from '@/components/ui/meter'
import { useFormat } from '@/lib/format'
import { scoreText, versus } from '@/lib/punctuation'
import { Section } from '../../../../../-shared/screen'
import { TeamColourEditor } from '../../../../../-shared/team-board/team-colour'
import { TeamFormations } from '../../../../../-shared/lineup-editor/team-formations'
import { relationOf } from '../../../../../-shared/team-board/board-state'
import {
  pictured,
  reformed,
  renamed,
  type Edit,
} from '../../../../../-shared/team-board/team-actions'
import { TeamAvatarField } from '../../../../../-shared/team-board/team-avatar-field'
import { type SessionDay } from '../../../-shared/use-session-day'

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
      className="grid grid-cols-1 items-start gap-4 @2xl:grid-cols-2 @5xl:grid-cols-1"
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
        <TeamColourEditor team={team} teams={teams} onEdit={onEdit} />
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
export function teamFacts(team: BoardTeam, day: SessionDay) {
  const { squad, bonds } = day
  const members = squadOf(team.lineup)
  const groups = fieldGroups.map((group) => {
    const scores = members.flatMap((id) => {
      const person = squad.byId.get(id)
      if (!person || person.position === 'goalkeeper') return []
      return groupValue(person.attributes, group) ?? []
    })
    return {
      group,
      value:
        scores.length === 0
          ? null
          : Math.round(scores.reduce<number>((sum, score) => sum + score, 0) / scores.length),
    }
  })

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

/** Below the lineup: what the team is good at, who knows whom, and what it played today. */
export function TeamSummary({ team, day }: { team: BoardTeam; day: SessionDay }) {
  const intl = useIntl()
  const format = useFormat()
  const { play } = day
  const { groups, pairs, acquainted, friends } = teamFacts(team, day)

  const matches = play.matches.flatMap((match, index) => {
    if (match.homeTeamId !== team.id && match.awayTeamId !== team.id) return []
    const events = play.eventsByMatch.get(match.id) ?? []
    const home = sideStart(match, events, 'home')
    const away = sideStart(match, events, 'away')
    return home && away ? [{ match, number: index + 1, events, home, away }] : []
  })

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3" data-testid="team-summary">
      <Section title={intl.formatMessage({ id: 'team.strengths' })}>
        <dl className="flex flex-col gap-2">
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
      </Section>
      <Section title={intl.formatMessage({ id: 'team.chemistry' })}>
        {pairs === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="team.chemistry.none" />
          </p>
        ) : (
          <ul className="text-sm">
            <li className="py-1">
              <FormattedMessage id="team.chemistry.know" values={{ count: acquainted, pairs }} />
            </li>
            <li className="py-1">
              <FormattedMessage id="team.chemistry.friends" values={{ count: friends }} />
            </li>
          </ul>
        )}
      </Section>
      <Section title={intl.formatMessage({ id: 'team.matches' })}>
        {matches.length === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="team.matches.none" />
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {matches.map(({ match, number, events, home, away }) => (
              <li key={match.id}>
                <Link
                  to="/app/pelada/$sessionId/partidas/$matchId"
                  params={{ sessionId: day.session.id, matchId: match.id }}
                  className="flex min-h-12 items-center gap-2 text-sm hover:bg-surface-muted"
                >
                  <span className="w-20 shrink-0 text-text-muted">
                    <FormattedMessage id="match.title" values={{ number }} />
                  </span>
                  <TeamBadge
                    colours={home.colours}
                    picture={teamPicture(home)}
                    name={home.name}
                    size="sm"
                  />
                  <span className="sr-only">{home.name}</span>
                  <span className="font-display text-xl">
                    {match.status === 'scheduled' ? versus : scoreText(scoreOf(match, events))}
                  </span>
                  <TeamBadge
                    colours={away.colours}
                    picture={teamPicture(away)}
                    name={away.name}
                    size="sm"
                  />
                  <span className="sr-only">{away.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}
