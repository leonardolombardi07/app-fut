import {
  displayName,
  freePaletteEntry,
  maxCompetitionTeams,
  paletteColours,
  teamPalette,
  TeamColour,
  type GroupId,
  type Player,
  type PlayerId,
  type TeamColours,
} from '@repo/domain'
import { Ban, Check, ChevronDown, Search, UserPlus, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp } from '@/components/ui/field'
import { Stepper } from '@/components/ui/stepper'
import { IconButton } from '@/components/ui/icon-button'
import { Popover } from '@/components/ui/popover'
import { TeamBadge } from '@/components/ui/team-badge'
import { TeamPaint } from '@/components/ui/team-paint'
import { cn } from '@/lib/cn'
import { colourByName } from '@/lib/colour-names'
import { addPlayers, newId, useMemberships, usePlayers } from '@/lib/data'
import { extraColours } from '../../-shared/colours-editor'
import { ListToggle } from '../../-shared/participants/list-toggle'
import { NameFilter, filterWords, nameMatches } from '../../-shared/participants/name-filter'
import { PlayerSearch, type CandidateGroup } from '../../-shared/player-add/player-search'
import { PlayerRow } from '../../-shared/player-row'
import { labelText } from '@/lib/team-label'

/*
 * Who takes part in a new championship, picked one by one: its teams and its
 * players. Nothing is assumed from the group: a championship of eight friends
 * in a group of sixty starts with those eight (architecture.md section 11,
 * "Who plays a championship").
 */

/**
 * A team being set up. Its key only tells rows apart on screen. A new team
 * has no name of its own: it is shown as "Time 2" until the organizer says
 * otherwise (C8.9.3). It starts in the next shirt nobody wears (C12.38), and
 * "Sem cor" is still a choice.
 */
export type DraftTeam = { key: string; name: string; colours: TeamColours | undefined }

/** The next team: nothing chosen for it yet. */
export function nextDraftTeam(): DraftTeam {
  return { key: newId(), name: '', colours: undefined }
}

/**
 * Just this many teams: more are added at the end, each unnamed (called by its
 * place, "Time 5") in the next shirt nobody wears yet; fewer are taken from
 * the end. What was typed for the teams that stay is kept.
 */
export function teamsOfCount(teams: readonly DraftTeam[], count: number): DraftTeam[] {
  const next = teams.slice(0, count)
  while (next.length < count) {
    next.push({
      key: newId(),
      name: '',
      colours: paletteColours(freePaletteEntry(next)),
    })
  }
  return next
}

/**
 * How many teams, as one number: that is all a championship needs to start.
 * Each team can be named and given a shirt below it, now or later.
 */
export function TeamsField({
  teams,
  onChange,
  min,
  error,
}: {
  teams: readonly DraftTeam[]
  onChange: (teams: DraftTeam[]) => void
  /** The fewest teams the stepper goes down to. */
  min: number
  /** Said under the list, such as "at least three teams". */
  error?: string | undefined
}) {
  const intl = useIntl()
  const listId = useId()
  /*
   * The names and shirts wait behind one tap: the number is what starts a
   * championship, and sixteen rows would push the rest of the form off a
   * phone. Open from the start when a copy brought names along.
   */
  const [naming, setNaming] = useState(() => teams.some((team) => team.name.trim() !== ''))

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

/**
 * The shirt a team wears, chosen from the usual ones in a tap: its badge
 * opens them. No colour is a choice too, and where every team starts. More
 * shirts, and any shade, are set on the team's own page later.
 */
function ColourChoice({
  team,
  colours,
  testId,
  onChange,
}: {
  /** The team as shown, named or numbered. */
  team: string
  colours: TeamColours | undefined
  testId: string
  onChange: (colours: TeamColours | undefined) => void
}) {
  const intl = useIntl()
  const [open, setOpen] = useState(false)
  const worn = colours?.[0]
  const choices = [
    ...teamPalette.map((entry) => ({
      label: intl.formatMessage({ id: `colour.${entry.name}` }),
      hex: entry.colour,
    })),
    ...extraColours.flatMap(({ name, label }) => {
      const hex = colourByName(name)
      return hex === undefined ? [] : [{ label: intl.formatMessage({ id: label }), hex }]
    }),
  ]
  function choose(next: TeamColours | undefined): void {
    onChange(next)
    setOpen(false)
  }
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="start"
      title={intl.formatMessage({ id: 'championship.new.teamColour' }, { team })}
      trigger={
        <button
          type="button"
          data-testid={testId}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-muted"
        >
          <TeamBadge name={team} colours={colours} />
          <span className="sr-only">
            <FormattedMessage id="championship.new.teamColour" values={{ team }} />
          </span>
        </button>
      }
    >
      <div
        role="group"
        aria-label={intl.formatMessage({ id: 'championship.new.teamColour' }, { team })}
        className="grid grid-cols-6 gap-2"
      >
        <button
          type="button"
          aria-pressed={worn === undefined}
          data-testid={`${testId}-none`}
          className={cn(
            'flex size-10 items-center justify-center rounded-full border border-dashed border-border text-text-muted',
            worn === undefined && 'ring-2 ring-text ring-offset-2 ring-offset-surface',
          )}
          onClick={() => {
            choose(undefined)
          }}
        >
          <Ban aria-hidden="true" className="size-4" />
          <span className="sr-only">
            <FormattedMessage id="championship.new.teamColour.none" />
          </span>
        </button>
        {choices.map((choice) => {
          const picked = worn === choice.hex
          return (
            <TeamPaint key={choice.hex} colours={[choice.hex]}>
              <button
                type="button"
                aria-pressed={picked}
                data-testid={`${testId}-${choice.hex.slice(1)}`}
                className={cn(
                  'flex size-10 items-center justify-center rounded-full border border-border bg-surface painted:bg-team painted:text-on-team',
                  picked && 'ring-2 ring-text ring-offset-2 ring-offset-surface',
                )}
                onClick={() => {
                  choose([TeamColour.parse(choice.hex)])
                }}
              >
                {picked ? <Check aria-hidden="true" className="size-4" /> : null}
                <span className="sr-only">{choice.label}</span>
              </button>
            </TeamPaint>
          )
        })}
      </div>
    </Popover>
  )
}

/** How many of the rest of the group are listed before "show all". */
const othersShown = 8

/**
 * The group's people, picked one by one into the championship, as a pelada's
 * list of who is going is filled (C8.9.2): a box on top that finds anyone of
 * the group (or adds someone new), then who is in, under its count, and the
 * rest of the group, each a tap from joining or leaving. Nobody is in until
 * chosen. A search narrows both lists instead, when the lists are long.
 */
export function PlayersField({
  groupId,
  players: picked,
  taken,
  hintId = 'championship.new.playersHint',
  hintBehindHelp = false,
  onChange,
}: {
  groupId: GroupId
  players: readonly PlayerId[]
  /** Already in some other way, such as on a team: never offered. */
  taken?: ReadonlySet<PlayerId> | undefined
  /** What picking means here. */
  hintId?: 'championship.new.playersHint' | 'championship.signUp.hint'
  /** The hint behind a "?" beside the heading, as in a sheet or side panel of its own. */
  hintBehindHelp?: boolean
  onChange: (players: PlayerId[]) => void
}) {
  const intl = useIntl()
  const labelId = useId()
  const players = usePlayers()
  const memberships = useMemberships(groupId)
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState('')
  const [adding, setAdding] = useState('')
  const [creating, setCreating] = useState(false)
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

  /*
   * Someone the group does not have yet, named as typed, then picked. Joining
   * the group is saved at once and stays even if the championship is not
   * created: they are a member like any other, as on a pelada's list.
   */
  async function create(name: string): Promise<boolean> {
    const [firstName = name, ...rest] = name.split(/\s+/)
    const lastName = rest.join(' ')
    const added = await addPlayers({
      groupId,
      players: [{ firstName, ...(lastName === '' ? {} : { lastName }) }],
    })
    const playerId = added?.[0]
    if (playerId === undefined) return false
    put(playerId)
    return true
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
          {hintBehindHelp ? (
            <FieldHelp
              label={intl.formatMessage({ id: 'championship.new.playersTitle' })}
              help={intl.formatMessage({ id: hintId })}
            />
          ) : null}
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
      {hintBehindHelp ? null : (
        <p className="-mt-2 text-sm text-text-muted">
          <FormattedMessage id={hintId} />
        </p>
      )}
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
          {typed === '' ? null : (
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              pending={creating}
              data-testid="championship-players-new"
              onClick={() => {
                setCreating(true)
                void create(typed).then((added) => {
                  setCreating(false)
                  if (added) setAdding('')
                })
              }}
            >
              <UserPlus aria-hidden="true" className="size-4" />
              <FormattedMessage id="championship.new.playersNew" />
            </Button>
          )}
        </div>
      )}

      {words.length > 0 && shownPicked.length + shownOthers.length === 0 ? (
        <p className="text-sm text-text-muted" role="status">
          <FormattedMessage id="championship.new.playersFilter.empty" />
        </p>
      ) : null}

      {/* Side by side once the sheet is wide enough, as the pelada's panel does. */}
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
    </div>
  )
}
