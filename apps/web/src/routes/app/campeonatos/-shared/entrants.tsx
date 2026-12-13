import {
  displayName,
  freePaletteEntry,
  maxCompetitionTeams,
  paletteColour,
  type GroupId,
  type Player,
  type PlayerId,
  type TeamColours,
} from '@repo/domain'
import { ChevronDown, Pencil, Search, UserPlus, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Stepper } from '@/components/ui/stepper'
import { IconButton } from '@/components/ui/icon-button'
import { Popover } from '@/components/ui/popover'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { coreSubject, newId, useMemberships, usePlayers } from '@/lib/data'
import { TeamColoursField } from '../../-shared/colours-editor'
import { AddToGroupSheet } from '../../-shared/participants/add-to-group'
import { ListToggle } from '../../-shared/participants/list-toggle'
import { NameFilter, filterWords, nameMatches } from '../../-shared/participants/name-filter'
import { PlayerSearch, type CandidateGroup } from '../../-shared/player-add/player-search'
import { PlayerRow } from '../../-shared/player-row'
import { labelText } from '@/lib/team-label'

/* Nothing is assumed from the group (architecture.md 11 "Who plays a championship"). */

/** Its key only tells rows apart on screen. */
export type DraftTeam = { key: string; name: string; colours: TeamColours | undefined }

export function nextDraftTeam(): DraftTeam {
  return { key: newId(), name: '', colours: undefined }
}

/**
 * More are added at the end, unnamed and unpainted: no colour is made up, the
 * badge stays neutral until one is picked. Fewer are taken from the end.
 */
export function teamsOfCount(teams: readonly DraftTeam[], count: number): DraftTeam[] {
  const next = teams.slice(0, count)
  while (next.length < count) next.push(nextDraftTeam())
  return next
}

export function TeamsField({
  teams,
  onChange,
  min,
  error,
}: {
  teams: readonly DraftTeam[]
  onChange: (teams: DraftTeam[]) => void
  min: number
  error?: string | undefined
}) {
  const intl = useIntl()
  const listId = useId()
  /*
   * Open from the start, so the badges that open each team's colours are in
   * sight; one tap folds sixteen rows away.
   */
  const [naming, setNaming] = useState(true)

  function update(key: string, next: Partial<DraftTeam>): void {
    onChange(teams.map((row) => (row.key === key ? { ...row, ...next } : row)))
  }

  return (
    <div className="flex flex-col gap-3">
      <Stepper
        label={intl.formatMessage({ id: 'championship.new.teamCount' })}
        help={intl.formatMessage({ id: 'championship.new.teamCount.help' })}
        required
        decreaseLabel={intl.formatMessage({ id: 'championship.new.teams.less' })}
        increaseLabel={intl.formatMessage({ id: 'championship.new.teams.more' })}
        min={Math.min(min, teams.length)}
        max={maxCompetitionTeams}
        value={teams.length}
        testId="championship-team-count"
        onValueChange={(count) => {
          onChange(teamsOfCount(teams, count))
        }}
      />
      {teams.length === 0 ? null : (
        <Button
          variant="ghost"
          size="sm"
          className="-mt-2 self-start"
          aria-expanded={naming}
          aria-controls={listId}
          data-testid="championship-teams-naming"
          onClick={() => {
            setNaming(!naming)
          }}
        >
          <FormattedMessage id="championship.new.teamsNames" />
          <ChevronDown
            aria-hidden="true"
            className={cn('size-4 transition-transform', naming && 'rotate-180')}
          />
        </Button>
      )}
      {teams.length === 0 || !naming ? null : (
        <ol
          id={listId}
          className="grid grid-cols-1 gap-2 @xl:grid-cols-2"
          aria-label={intl.formatMessage({ id: 'championship.new.teamsNames' })}
          data-testid="championship-teams"
        >
          {teams.map((team, index) => {
            /* Shown, never stored: a team nobody named is called by its place. */
            const placeholder = labelText(intl, { kind: 'ordinal', ordinal: index + 1 })
            const label = team.name.trim() === '' ? placeholder : team.name.trim()
            return (
              <li
                key={team.key}
                className="flex min-h-12 min-w-0 items-center gap-1 rounded-xl border border-border py-1 pr-1 pl-1"
              >
                <ColourChoice
                  team={label}
                  colours={team.colours}
                  others={teams.filter((row) => row.key !== team.key)}
                  testId={`championship-team-colour-${String(index + 1)}`}
                  onChange={(colours) => {
                    update(team.key, { colours })
                  }}
                />
                <input
                  value={team.name}
                  maxLength={24}
                  placeholder={placeholder}
                  aria-label={intl.formatMessage(
                    { id: 'championship.new.teamName' },
                    { number: index + 1 },
                  )}
                  data-testid={`championship-team-${String(index + 1)}`}
                  onChange={(event) => {
                    update(team.key, { name: event.target.value })
                  }}
                  className="min-h-10 min-w-0 flex-1 rounded-lg bg-transparent px-2 font-semibold outline-none placeholder:font-normal placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-action"
                />
                <IconButton
                  label={intl.formatMessage({ id: 'championship.new.teamRemove' }, { team: label })}
                  onClick={() => {
                    onChange(teams.filter((row) => row.key !== team.key))
                  }}
                >
                  <X aria-hidden="true" className="size-4" />
                </IconButton>
              </li>
            )
          })}
        </ol>
      )}
      {error === undefined ? null : <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}

function ColourChoice({
  team,
  colours,
  others,
  testId,
  onChange,
}: {
  team: string
  colours: TeamColours | undefined
  /** So a team without colours shows the next shirt nobody wears. */
  others: readonly DraftTeam[]
  testId: string
  onChange: (colours: TeamColours | undefined) => void
}) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'championship.new.teamColour' }, { team })
  return (
    <Popover
      align="start"
      title={label}
      trigger={
        <button
          type="button"
          data-testid={testId}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-muted"
        >
          {/* The pencil says the badge opens something: the colours can be changed here. */}
          <span className="relative">
            <TeamBadge name={team} colours={colours} />
            <span className="absolute -right-1.5 -bottom-1.5 flex size-4 items-center justify-center rounded-full border border-border bg-surface text-text">
              <Pencil aria-hidden="true" className="size-2.5" />
            </span>
          </span>
          <span className="sr-only">{label}</span>
        </button>
      }
    >
      <TeamColoursField
        colours={colours}
        base={paletteColour(freePaletteEntry(others))}
        testId={`${testId}-editor`}
        onChange={onChange}
      />
    </Popover>
  )
}

const othersShown = 8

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
  hintId?: 'championship.new.playersHint' | 'championship.signUp.hint'
  onChange: (players: PlayerId[]) => void
}) {
  const intl = useIntl()
  const labelId = useId()
  const players = usePlayers([coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState('')
  const [adding, setAdding] = useState('')
  /* The full add sheet, with the name typed in the search when it came from there. */
  const [newcomer, setNewcomer] = useState<{ open: boolean; name: string }>({
    open: false,
    name: '',
  })
  const [allOthers, setAllOthers] = useState(false)
  const chosen = useMemo(() => new Set(picked), [picked])

  const lists = useMemo(() => {
    const collator = new Intl.Collator(intl.locale)
    const inList = picked.flatMap((id) => {
      const player = players.get(id)
      return player ? [player] : []
    })
    const others = memberships
      .filter((row) => !chosen.has(row.playerId) && taken?.has(row.playerId) !== true)
      .flatMap((row) => {
        const player = players.get(row.playerId)
        return player ? [player] : []
      })
      .sort((a, b) => collator.compare(displayName(a), displayName(b)))
    return { picked: inList, others }
  }, [intl.locale, picked, players, memberships, chosen, taken])

  const candidates = useMemo<CandidateGroup[]>(
    () => [
      {
        key: 'members',
        label: intl.formatMessage({ id: 'championship.new.playersMembers' }),
        people: lists.others.map((player) => ({ player, name: displayName(player) })),
      },
    ],
    [intl, lists.others],
  )

  function put(playerId: PlayerId): void {
    if (!chosen.has(playerId)) onChange([...picked, playerId])
  }
  function take(playerId: PlayerId): void {
    onChange(picked.filter((each) => each !== playerId))
  }

  const words = filterWords(filter)
  const shownPicked = lists.picked.filter((player) => nameMatches(player, words))
  const shownOthers = lists.others.filter((player) => nameMatches(player, words))
  /* The rest of the group waits below the form's other fields: a few, until asked for all. */
  const cut = words.length === 0 && !allOthers && shownOthers.length > othersShown
  const listedOthers = cut ? shownOthers.slice(0, othersShown) : shownOthers
  const typed = adding.trim()

  function rows(list: readonly Player[], going: boolean) {
    return (
      <ol
        className="divide-y divide-border"
        data-testid={going ? 'championship-players' : 'championship-players-others'}
      >
        {list.map((player) => {
          const name = displayName(player)
          return (
            <PlayerRow
              key={player.id}
              player={player}
              linked={false}
              detail={<FormattedMessage id={`position.${player.position ?? 'none'}`} />}
              trailing={
                <ListToggle
                  label={intl.formatMessage(
                    { id: going ? 'championship.new.playerTake' : 'championship.new.playerPut' },
                    { name },
                  )}
                  going={going}
                  testId={`championship-player-${going ? 'remove' : 'add'}-${player.id}`}
                  onToggle={() => {
                    if (going) take(player.id)
                    else put(player.id)
                  }}
                />
              }
            />
          )
        })}
      </ol>
    )
  }

  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby={labelId}>
      <div className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 items-center gap-1">
          <span id={labelId} className="text-sm font-semibold">
            <FormattedMessage id="championship.new.playersTitle" />
          </span>
          <FieldHelp
            label={intl.formatMessage({ id: 'championship.new.playersTitle' })}
            help={intl.formatMessage({ id: hintId })}
          />
        </span>
        <IconButton
          label={intl.formatMessage({
            id: searching
              ? 'championship.new.playersFilter.close'
              : 'championship.new.playersFilter',
          })}
          aria-pressed={searching}
          data-testid="championship-players-filter-toggle"
          className="-my-2"
          onClick={() => {
            setSearching(!searching)
            setFilter('')
          }}
        >
          <Search aria-hidden="true" className="size-5" />
        </IconButton>
      </div>
      {searching ? (
        <NameFilter
          value={filter}
          onChange={setFilter}
          onClose={() => {
            setSearching(false)
          }}
          label={intl.formatMessage({ id: 'championship.new.playersFilter' })}
          placeholder={intl.formatMessage({ id: 'championship.new.playersFilter.placeholder' })}
          testId="championship-players-filter"
        />
      ) : (
        <div className="flex flex-col gap-2">
          <PlayerSearch
            label={intl.formatMessage({ id: 'championship.new.playersAdd' })}
            placeholder={intl.formatMessage({ id: 'championship.new.playersAdd.placeholder' })}
            emptyText={intl.formatMessage({ id: 'championship.new.playersNone' })}
            groups={candidates}
            query={adding}
            onQueryChange={setAdding}
            onPick={put}
            testId="championship-players-search"
          />
          <Button
            variant="secondary"
            size="sm"
            className="self-start max-md:min-h-11"
            data-testid="championship-players-new"
            onClick={() => {
              setNewcomer({ open: true, name: typed })
            }}
          >
            <UserPlus aria-hidden="true" className="size-4" />
            <FormattedMessage id="participants.addToGroup" />
          </Button>
        </div>
      )}

      {words.length > 0 && shownPicked.length + shownOthers.length === 0 ? (
        <p className="text-sm text-text-muted" role="status">
          <FormattedMessage id="championship.new.playersFilter.empty" />
        </p>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-4 @2xl:grid-cols-2">
        {words.length > 0 && shownPicked.length === 0 ? null : (
          <section className="flex min-w-0 flex-col gap-1">
            <h3
              className="text-sm font-semibold tracking-wide text-text-muted uppercase tabular-nums"
              data-testid="championship-players-count"
            >
              <FormattedMessage
                id="championship.new.playersCount"
                values={{ count: picked.length }}
              />
            </h3>
            {shownPicked.length === 0 ? (
              <p className="py-2 text-sm text-text-muted">
                <FormattedMessage id="championship.new.playersEmpty" />
              </p>
            ) : (
              rows(shownPicked, true)
            )}
          </section>
        )}
        {shownOthers.length === 0 ? null : (
          <section className="flex min-w-0 flex-col gap-1">
            <h3 className="text-sm font-semibold tracking-wide text-text-muted uppercase tabular-nums">
              <FormattedMessage
                id="championship.new.playersOthers"
                values={{ count: lists.others.length }}
              />
            </h3>
            {rows(listedOthers, false)}
            {cut ? (
              <Button
                variant="ghost"
                size="sm"
                className="self-start"
                data-testid="championship-players-others-all"
                onClick={() => {
                  setAllOthers(true)
                }}
              >
                <FormattedMessage
                  id="championship.new.playersOthers.all"
                  values={{ count: shownOthers.length }}
                />
              </Button>
            ) : null}
          </section>
        )}
      </div>
      {/* Joining the group is saved at once and stays even if the championship is not created. */}
      <AddToGroupSheet
        groupId={groupId}
        open={newcomer.open}
        onOpenChange={(open) => {
          setNewcomer({ ...newcomer, open })
        }}
        initialName={newcomer.name}
        help={intl.formatMessage({ id: 'championship.new.playersAddHelp' })}
        onAdded={(playerId) => {
          setAdding('')
          put(playerId)
        }}
      />
    </div>
  )
}
