import {
  displayName,
  freePaletteEntry,
  maxCompetitionTeams,
  paletteColours,
  teamPalette,
  type GroupId,
  type PlayerId,
  type TeamColours,
} from '@repo/domain'
import { Plus, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { Button } from '@/components/ui/button'
import { RequiredMark } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { TeamBadge } from '@/components/ui/team-badge'
import { newId, useMemberships, usePlayers } from '@/lib/data'
import { PlayerAvatar } from '../../-shared/player-avatar'
import { PlayerSearch, type CandidateGroup } from '../../-shared/player-add/player-search'

/*
 * Who takes part in a new championship, picked one by one: its teams and its
 * players. Nothing is assumed from the group: a championship of eight friends
 * in a group of sixty starts with those eight (architecture.md section 11,
 * "Who plays a championship").
 */

/** A team being set up. Its key only tells rows apart on screen. */
export type DraftTeam = { key: string; name: string; colours: TeamColours }

/** The next team: the first shirt nobody wears yet, named by its colour while the palette lasts. */
export function nextDraftTeam(teams: readonly DraftTeam[], intl: IntlShape): DraftTeam {
  const entry = freePaletteEntry(teams)
  const worn = teams.some((team) => team.colours[0] === paletteColours(entry)[0])
  return {
    key: newId(),
    name: worn
      ? intl.formatMessage({ id: 'competitions.create.teamName' }, { number: teams.length + 1 })
      : intl.formatMessage({ id: `colour.${entry.name}` }),
    colours: paletteColours(entry),
  }
}

/** Teams added one at a time; the list's length is the championship's size. */
export function TeamsField({
  teams,
  onChange,
  error,
}: {
  teams: readonly DraftTeam[]
  onChange: (teams: DraftTeam[]) => void
  /** Said under the list, such as "at least three teams". */
  error?: string | undefined
}) {
  const intl = useIntl()
  const labelId = useId()
  const full = teams.length >= maxCompetitionTeams
  return (
    <div className="flex flex-col gap-2" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="text-sm font-semibold">
        <FormattedMessage id="championship.new.teamsPicked" values={{ count: teams.length }} />
        <RequiredMark />
      </span>
      {teams.length === 0 ? null : (
        <ol className="grid grid-cols-1 gap-2" data-testid="championship-teams">
          {teams.map((team, index) => (
            <li
              key={team.key}
              className="flex min-h-12 items-center gap-2 rounded-xl border border-border py-1 pr-1 pl-2"
            >
              <TeamBadge name={team.name} colours={team.colours} size="sm" />
              <input
                value={team.name}
                maxLength={24}
                aria-label={intl.formatMessage(
                  { id: 'championship.new.teamName' },
                  { number: index + 1 },
                )}
                data-testid={`championship-team-${String(index + 1)}`}
                onChange={(event) => {
                  onChange(
                    teams.map((row) =>
                      row.key === team.key ? { ...row, name: event.target.value } : row,
                    ),
                  )
                }}
                onBlur={() => {
                  /* A team is never left nameless: an emptied name goes back to its colour's. */
                  if (team.name.trim() !== '') return
                  const entry = teamPalette.find((each) => each.colour === team.colours[0])
                  onChange(
                    teams.map((row) =>
                      row.key === team.key
                        ? {
                            ...row,
                            name: entry
                              ? intl.formatMessage({ id: `colour.${entry.name}` })
                              : intl.formatMessage(
                                  { id: 'competitions.create.teamName' },
                                  { number: index + 1 },
                                ),
                          }
                        : row,
                    ),
                  )
                }}
                className="min-h-10 min-w-0 flex-1 rounded-lg bg-transparent px-2 font-semibold outline-none focus-visible:outline-2 focus-visible:outline-action"
              />
              <IconButton
                label={intl.formatMessage(
                  { id: 'championship.new.teamRemove' },
                  { team: team.name },
                )}
                onClick={() => {
                  onChange(teams.filter((row) => row.key !== team.key))
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </IconButton>
            </li>
          ))}
        </ol>
      )}
      <Button
        variant="secondary"
        className="self-start"
        disabled={full}
        data-testid="championship-team-add"
        onClick={() => {
          onChange([...teams, nextDraftTeam(teams, intl)])
        }}
      >
        <Plus aria-hidden="true" className="size-4" />
        <FormattedMessage id="championship.new.teamAdd" />
      </Button>
      {error === undefined ? null : <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}

/**
 * The group's people, picked one by one into the championship: none is in
 * until chosen. Typing finds anyone; before typing, the first members wait
 * under the box as a shortcut. Who is picked shows as faces, each a tap from
 * leaving again.
 */
export function PlayersField({
  groupId,
  players: picked,
  taken,
  hintId = 'championship.new.playersHint',
  onChange,
}: {
  groupId: GroupId
  players: readonly PlayerId[]
  /** Already in some other way, such as on a team: never offered. */
  taken?: ReadonlySet<PlayerId> | undefined
  /** What picking means here. */
  hintId?: 'championship.new.playersHint' | 'championship.signUp.hint'
  onChange: (players: PlayerId[]) => void
}) {
  const intl = useIntl()
  const labelId = useId()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const [query, setQuery] = useState('')
  const chosen = useMemo(() => new Set(picked), [picked])
  const groups = useMemo<CandidateGroup[]>(() => {
    const people = memberships
      .filter((row) => !chosen.has(row.playerId) && taken?.has(row.playerId) !== true)
      .flatMap((row) => {
        const player = players.get(row.playerId)
        return player ? [{ player, name: displayName(player) }] : []
      })
      .sort((a, b) => a.name.localeCompare(b.name))
    return [
      {
        key: 'members',
        label: intl.formatMessage({ id: 'championship.new.playersMembers' }),
        people,
        idle: true,
      },
    ]
  }, [memberships, players, chosen, taken, intl])

  return (
    <div className="flex flex-col gap-2" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="text-sm font-semibold">
        <FormattedMessage id="championship.new.playersPicked" values={{ count: picked.length }} />
      </span>
      <p className="text-sm text-text-muted">
        <FormattedMessage id={hintId} />
      </p>
      <PlayerSearch
        label={intl.formatMessage({ id: 'championship.new.playersSearch' })}
        placeholder={intl.formatMessage({ id: 'championship.new.playersSearch' })}
        emptyText={intl.formatMessage({ id: 'championship.new.playersNone' })}
        groups={groups}
        query={query}
        onQueryChange={setQuery}
        onPick={(playerId) => {
          if (!chosen.has(playerId)) onChange([...picked, playerId])
        }}
        testId="championship-players-search"
      />
      {picked.length === 0 ? null : (
        <ul className="flex flex-wrap gap-1.5" data-testid="championship-players">
          {picked.map((id) => {
            const player = players.get(id)
            if (!player) return null
            const name = displayName(player)
            return (
              <li key={id}>
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border py-1 pr-2 pl-1 text-sm font-semibold hover:bg-surface-muted md:min-h-9"
                  onClick={() => {
                    onChange(picked.filter((each) => each !== id))
                  }}
                >
                  <PlayerAvatar player={player} size="sm" zoomable={false} />
                  {name}
                  <X aria-hidden="true" className="size-3.5 text-text-muted" />
                  <span className="sr-only">
                    <FormattedMessage id="championship.new.playerRemove" />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
