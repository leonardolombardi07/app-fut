import {
  participantsOf,
  squadOf,
  type BoardTeam,
  type Bonds,
  type PlayerId,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { teamPicture } from '@/lib/data'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { levelOf } from '../../../../-shared/team-board/board-state'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from './use-match-up'
import { type TeamNamer, useTeamName } from '@/lib/team-label'
import { optionLabel } from '../next-match/option-label'

function SidePreview({
  team,
  squad,
  entering,
}: {
  team: TeamSheet
  squad: Squad
  entering: ReadonlySet<PlayerId>
}) {
  const teamName = useTeamName()
  const format = useFormat()
  const members = squadOf(team.lineup)
  const level = levelOf(team.lineup, squad)
  return (
    <div className="min-w-0 rounded-2xl border-2 border-border p-2">
      <p className="flex items-center gap-1.5">
        <TeamBadge
          colours={team.colours}
          picture={teamPicture(team)}
          name={teamName(team)}
          size="sm"
        />
        <span className="min-w-0 flex-1 truncate font-display text-xl leading-none uppercase">
          {teamName(team)}
        </span>
        {level.average === null ? null : (
          <span className="font-display text-xl leading-none">{format.average(level.average)}</span>
        )}
      </p>
      {members.length === 0 ? (
        <p className="mt-2 text-sm text-text-muted">
          <FormattedMessage id="next.noLineup" />
        </p>
      ) : (
        <ul className="mt-2 text-sm">
          {members.map((id) => (
            <li
              key={id}
              className={cn('flex justify-between gap-1', entering.has(id) && 'font-semibold')}
            >
              <span className="truncate">{nameOf(squad, id)}</span>
              {entering.has(id) ? (
                <span className="shrink-0 text-positive">
                  <FormattedMessage id="next.enters" />
                </span>
              ) : team.lineup.bench.includes(id) ? (
                <span className="shrink-0 text-text-muted">
                  <FormattedMessage id="next.bench" />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A team in a picker: its badge, then its name, which the search finds. */
function teamOption(teamName: TeamNamer, team: BoardTeam): ComboboxOption<TeamId> {
  return {
    value: team.id,
    label: teamName(team),
    media: (
      <TeamBadge
        colours={team.colours}
        picture={teamPicture(team)}
        name={teamName(team)}
        size="sm"
      />
    ),
  }
}

/**
 * Who played a match written down afterwards: one list of the ways to put it
 * together, then a preview of both squads, editable by hand. At the pitch the
 * next match is `NextMatchPanel` instead.
 */
export function MatchUpPicker({
  matchUp,
  squad,
  bonds,
  preview = true,
}: {
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  /** Off where both squads are already listed right beside it, as where a score is entered. */
  preview?: boolean
}) {
  const teamName = useTeamName()
  const intl = useIntl()
  const [adjusting, setAdjusting] = useState(false)
  const { options, selected, pair, picks, last } = matchUp
  const bare = selected?.choice.kind === 'bare'

  const { entering, leaving } = useMemo(() => {
    const none = { entering: new Set<PlayerId>(), leaving: [] as PlayerId[] }
    if (!last || bare) return none
    const played = participantsOf(last.match, last.events)
    const before = new Set([...played.home, ...played.away])
    if (before.size === 0) return none
    const next = new Set([...squadOf(pair.home.lineup), ...squadOf(pair.away.lineup)])
    return {
      entering: new Set([...next].filter((id) => !before.has(id))),
      leaving: [...before].filter((id) => !next.has(id)),
    }
  }, [last, bare, pair.home, pair.away])

  return (
    <div className="flex flex-col gap-3" data-testid="match-up">
      <Combobox
        label={intl.formatMessage({ id: 'next.lineup' })}
        value={selected?.key}
        data-testid="match-up-select"
        options={options.map((option) => ({
          value: option.key,
          label: optionLabel(intl, matchUp, option),
        }))}
        onValueChange={(key) => {
          matchUp.choose(key)
        }}
      />

      {/* In a form even two teams are shown, badges first: which is which is the point of it. */}
      {selected?.choice.kind === 'teams' && matchUp.teams.length > 1 ? (
        <div className="grid grid-cols-2 gap-2">
          <Combobox
            label={intl.formatMessage({ id: 'play.home' })}
            required
            value={picks.home?.id}
            data-testid="pick-home"
            options={matchUp.teams.map((team) => teamOption(teamName, team))}
            onValueChange={(home) => {
              const away = picks.away?.id
              matchUp.pickTeams(away === undefined || away === home ? { home } : { home, away })
            }}
          />
          <Combobox
            label={intl.formatMessage({ id: 'play.away' })}
            required
            value={picks.away?.id}
            data-testid="pick-away"
            options={matchUp.teams
              .filter((team) => team.id !== picks.home?.id)
              .map((team) => teamOption(teamName, team))}
            onValueChange={(away) => {
              const home = picks.home?.id
              if (home !== undefined) matchUp.pickTeams({ home, away })
            }}
          />
        </div>
      ) : null}

      {bare ? null : (
        <>
          {adjusting ? (
            <LineupEditor
              teams={[pair.home, pair.away]}
              squad={squad}
              bonds={bonds}
              onEdit={(edit) => {
                matchUp.adjust(edit.teams)
              }}
            />
          ) : preview ? (
            <div className="grid grid-cols-2 gap-2">
              <SidePreview team={pair.home} squad={squad} entering={entering} />
              <SidePreview team={pair.away} squad={squad} entering={entering} />
            </div>
          ) : null}
          {leaving.length === 0 ? null : (
            <p className="text-sm text-text-muted" data-testid="next-leaving">
              <FormattedMessage
                id="next.leaving"
                values={{
                  names: intl.formatList(
                    leaving.map((id) => nameOf(squad, id)),
                    { type: 'conjunction' },
                  ),
                }}
              />
            </p>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={adjusting}
            data-testid="next-adjust"
            onClick={() => {
              setAdjusting(!adjusting)
            }}
          >
            <FormattedMessage id={adjusting ? 'next.adjust.done' : 'next.adjust'} />
          </Button>
        </>
      )}
    </div>
  )
}
