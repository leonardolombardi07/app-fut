import {
  maxBoardTeams,
  emptyLineup,
  squadOf,
  teamSetups,
  withoutPlayers,
  type BoardTeam,
  type PlayerId,
  type TeamSetup,
} from '@repo/domain'
import { Check, Goal, Shuffle, SquareKanban, UserPlus, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { editTeams, markPresence, newTeamId } from '@/lib/data'
import { cn } from '@/lib/cn'
import { teamLenses, type Lens } from '../../../../-shared/lens/lens'
import { LensMenu } from '../../../../-shared/lens/lens-menu'
import { FormationPicker } from '../../../../-shared/lineup-editor/formation-picker'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import {
  activeCount,
  noFilter,
  playerMatcher,
  type BoardFilter,
} from '../../../../-shared/team-board/board-filter'
import {
  duplicated,
  newTeamLook,
  sortedAll,
  reformed,
  sortedTeams,
  type Edit,
} from '../../../../-shared/team-board/team-actions'
import { TeamBoard } from '../../../../-shared/team-board/team-board'
import { ZoomControls, useBoardZoom, zoomClass } from '../../../../-shared/team-board/board-zoom'
import { TeamColourEditor } from '../../../../-shared/team-board/team-colour'
import { TeamMenu } from '../../../../-shared/team-board/team-menu'
import { TiesSheet } from '../../../../-shared/affinity/ties-sheet'
import { type WaitingOrder } from '../../../../-shared/team-board/waiting-menu'
import { ViewMenu, type ViewOption } from '../../../../-shared/view-menu'
import { type SessionDay } from '../use-session-day'
import { useBoardAdding } from './board-adding'
import { FilterPanel } from './filter-panel'
import { CardDisplayPanel } from './card-display-panel'
import { GenerateSheet } from './generate-sheet'
import { useParticipants } from './participants'
import { SetupChoices } from './setup-choices'
import { SortMenu } from './sort-menu'
import { TeamLink } from './team-link'
import { SuggestionsPanel } from './suggestions-panel'
import { suggestTeams, type Friendship } from './suggest-teams'

type TeamsView = 'board' | 'pitch'

const views: readonly ViewOption<TeamsView>[] = [
  { value: 'board', label: 'teams.view.board', icon: SquareKanban },
  { value: 'pitch', label: 'teams.view.pitch', icon: Goal },
]

/**
 * The organizer's tool for teams, and it is live: each change is saved as it
 * is made. With no teams it shows a suggestion, saved by "use these" or by the
 * first change to it, so the easy day is one tap.
 */
export function TeamEditor({
  day,
  editable,
  fill = false,
  next,
}: {
  day: SessionDay
  editable: boolean
  /** The board takes the height that is left, with each column scrolling by itself. */
  fill?: boolean
  /** On court: what follows having teams. */
  next?: { label: ReactNode; onNext: () => void }
}) {
  const intl = useIntl()
  const { session, squad, bonds, insights, play, roster, can } = day
  const [view, setView] = useState<TeamsView>('board')
  const [lens, setLens] = useState<Lens>('rating')
  const [friendship, setFriendship] = useState<Friendship>('mixed')
  const [variant, setVariant] = useState(0)
  const [setupKind, setSetupKind] = useState<TeamSetup['kind']>('bench')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [tiesOf, setTiesOf] = useState<PlayerId>()
  /* What this person looks at: never saved, never part of an edit. */
  const [filter, setFilter] = useState<BoardFilter>(noFilter)
  /* The people waiting have no stored order: sorting them is only a view, as filtering is. */
  const [waitingOrder, setWaitingOrder] = useState<WaitingOrder>('confirmed')
  /* Ids for suggested teams, so they are the same team from render to render. */
  const [teamIds] = useState(() => Array.from({ length: maxBoardTeams }, () => newTeamId()))
  const participants = useParticipants(session.id)
  const zoom = useBoardZoom()

  const setups = useMemo(
    () => teamSetups(squad.pool.length, session.playersPerTeam),
    [squad.pool.length, session.playersPerTeam],
  )
  const setup = setups.find((option) => option.kind === setupKind) ?? setups[0]

  const saved = play.teams
  const suggesting = editable && saved.length === 0 && session.status !== 'finished'
  const suggestion = useMemo(
    () =>
      suggesting && setup
        ? suggestTeams({ intl, squad, bonds, setup, friendship, variant, teamIds, current: [] })
        : undefined,
    [suggesting, setup, intl, squad, bonds, friendship, variant, teamIds],
  )
  const teams = suggestion ?? saved
  const unsaved = suggestion !== undefined && suggestion.length > 0

  const gone = useMemo(
    () =>
      new Set(
        teams
          .flatMap((team) => squadOf(team.lineup))
          .filter((id) => squad.byId.get(id)?.available !== true),
      ),
    [teams, squad.byId],
  )
  const tidy = gone.size === 0 || session.status === 'finished'

  const matches = useMemo(() => playerMatcher(filter, squad), [filter, squad])
  const hiddenTeams = useMemo(() => new Set(filter.hiddenTeams), [filter.hiddenTeams])
  /* Everyone on the board, and how many of them the filter leaves in sight. */
  const sight = useMemo(() => {
    const placed = new Map<PlayerId, boolean>()
    for (const team of teams) {
      for (const id of squadOf(team.lineup)) {
        placed.set(id, placed.get(id) === true || !hiddenTeams.has(team.id))
      }
    }
    const everyone = new Set([...squad.poolIds, ...placed.keys()])
    const shown = [...everyone].filter(
      (id) => placed.get(id) !== false && (matches === undefined || matches(id)),
    ).length
    return { shown, total: everyone.size }
  }, [teams, squad.poolIds, hiddenTeams, matches])
  const filtering = activeCount(filter) > 0

  function commit(edit: Edit): Promise<boolean> {
    return editTeams({
      sessionId: session.id,
      /* A suggestion is not stored yet: its first change stores all of it. */
      before: saved,
      after: edit.teams,
      label: edit.label,
      /* What takes something away offers undo where it happened. */
      announce: edit.teams.length < saved.length,
    })
  }

  const adding = useBoardAdding(day, teams, (edit) => void commit(edit))

  function addTeam(): void {
    if (teams.length >= maxBoardTeams) return
    const { name, colours } = newTeamLook(intl, teams)
    const team: BoardTeam = {
      id: newTeamId(),
      name,
      colours,
      lineup: emptyLineup(session.playersPerTeam),
      order: Math.min(99, Math.max(-1, ...teams.map((row) => row.order)) + 1),
      cardOrder: [],
    }
    void commit({
      teams: [...teams, team],
      label: { id: 'change.team.add', values: { team: name } },
    })
  }

  if (teams.length === 0 && (!editable || squad.pool.length < 4)) {
    return (
      <EmptyState
        title={intl.formatMessage({ id: editable ? 'teams.few' : 'teams.none' })}
        {...(editable
          ? {
              description: intl.formatMessage({ id: 'teams.few.hint' }),
              /* Who is going comes first: teams are made from them. */
              action: (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button data-testid="teams-empty-participants" onClick={participants.open}>
                    <UserPlus aria-hidden="true" className="size-4" />
                    <FormattedMessage id="board.participants" />
                  </Button>
                  <Button variant="secondary" onClick={addTeam}>
                    <FormattedMessage id="teams.add" />
                  </Button>
                </div>
              ),
            }
          : {})}
      />
    )
  }

  function duplicate(team: BoardTeam): void {
    void commit(duplicated(intl, teams, team, newTeamId()))
  }
  const room = teams.length < maxBoardTeams
  const onDuplicate = editable && room ? duplicate : undefined

  function markAbsent(playerId: PlayerId): void {
    const attendance = roster.confirmed.find((row) => row.playerId === playerId)
    if (attendance) markPresence({ attendanceId: attendance.id, present: false })
  }

  return (
    <div className={cn('flex flex-col gap-3', fill && 'md:flex-1')} data-testid="team-editor">
      {suggesting && setup ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-text-muted" data-testid="teams-suggestion">
            <FormattedMessage
              id="teams.suggestion"
              values={{ count: squad.pool.length, teams: setup.teamCount, size: setup.size }}
            />
          </p>
          {/* One way to play is not a choice: the easy day goes straight to the teams. */}
          {setups.length > 1 ? (
            <SetupChoices setups={setups} value={setup.kind} onValueChange={setSetupKind} />
          ) : null}
        </div>
      ) : null}

      {/*
        One bar, as a Trello board's header: how to look on the left; what
        could be better, what to show and what to do on the right.
      */}
      <div
        className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-surface-muted p-1.5"
        data-testid="teams-toolbar"
      >
        <ViewMenu
          value={view}
          onValueChange={setView}
          options={views}
          about="teams.view"
          testId="teams-view"
        />
        {view === 'pitch' ? (
          <LensMenu
            variant="menu"
            value={lens}
            onValueChange={setLens}
            options={teamLenses}
            attributes
          />
        ) : null}
        {filtering ? (
          <span
            className="inline-flex min-h-9 items-center gap-1 rounded-full bg-surface pl-3 text-sm font-semibold max-sm:hidden"
            data-testid="teams-filtered"
          >
            <FormattedMessage
              id="board.filter.shown"
              values={{ shown: sight.shown, total: sight.total }}
            />
            <IconButton
              label={intl.formatMessage({ id: 'board.filter.clear' })}
              className="size-9"
              onClick={() => {
                setFilter(noFilter)
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </IconButton>
          </span>
        ) : null}
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1">
          <ZoomControls />
          <span aria-hidden="true" className="mx-1 h-6 w-px bg-border max-md:hidden" />
          <SuggestionsPanel
            teams={teams}
            squad={squad}
            bonds={bonds}
            ties={can('ties.view')}
            onEdit={editable ? (edit) => void commit(edit) : undefined}
          />
          {editable ? (
            <SortMenu
              onSortTeams={(sort) => {
                const edit = sortedTeams(intl, teams, squad, sort)
                if (edit) void commit(edit)
              }}
              /* Card order shows only on the board: on the pitch, places decide. */
              onSortCards={
                view === 'board'
                  ? (sort) => {
                      setWaitingOrder(sort)
                      const edit = sortedAll(intl, teams, squad, sort)
                      if (edit) void commit(edit)
                    }
                  : undefined
              }
            />
          ) : null}
          {/* What a card shows: cards are only on the board, the pitch has its lens. */}
          {view === 'board' ? <CardDisplayPanel /> : null}
          <FilterPanel
            filter={filter}
            onChange={setFilter}
            teams={teams}
            shown={sight.shown}
            total={sight.total}
          />
          {editable ? (
            <>
              <span aria-hidden="true" className="mx-1 h-6 w-px bg-border" />
              <Tooltip label={intl.formatMessage({ id: 'teams.generate' })}>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={setups.length === 0}
                  data-testid="teams-generate"
                  onClick={() => {
                    setGenerating(true)
                  }}
                >
                  <Shuffle aria-hidden="true" className="size-4" />
                  <span className="max-lg:sr-only">
                    <FormattedMessage id="teams.generate" />
                  </span>
                </Button>
              </Tooltip>
            </>
          ) : null}
          {editable && unsaved && !next ? (
            <Button
              size="sm"
              pending={saving}
              data-testid="teams-save"
              onClick={() => {
                setSaving(true)
                void commit({ teams, label: { id: 'change.team.balance' } }).then(() => {
                  setSaving(false)
                })
              }}
            >
              <Check aria-hidden="true" className="size-4" />
              <FormattedMessage id="teams.use" />
            </Button>
          ) : null}
        </div>
      </div>

      {editable && !tidy ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-warning p-2">
          <p className="text-sm">
            <FormattedMessage id="teams.gone" values={{ count: gone.size }} />
          </p>
          <Button
            variant="secondary"
            size="sm"
            data-testid="teams-remove-gone"
            onClick={() => {
              void commit({
                teams: teams.map((team) => ({
                  ...team,
                  lineup: withoutPlayers(team.lineup, gone),
                })),
                label: { id: 'change.team.gone' },
              })
            }}
          >
            <FormattedMessage id="teams.gone.action" />
          </Button>
        </div>
      ) : null}

      {view === 'board' ? (
        <TeamBoard
          groupId={session.groupId}
          sessionId={session.id}
          teams={teams}
          fill={fill}
          squad={squad}
          bonds={bonds}
          onEdit={editable ? (edit) => void commit(edit) : undefined}
          onAddTeam={editable && room ? addTeam : undefined}
          onAbsent={editable ? markAbsent : undefined}
          onEditTies={can('ties.edit') ? setTiesOf : undefined}
          onDuplicate={onDuplicate}
          matches={matches}
          hiddenTeams={hiddenTeams}
          onParticipants={participants.open}
          waitingOrder={waitingOrder}
          onWaitingOrder={setWaitingOrder}
          adding={editable ? adding : undefined}
        />
      ) : (
        <LineupEditor
          teams={teams}
          squad={squad}
          bonds={bonds}
          insights={insights}
          lens={lens}
          onEdit={editable ? (edit) => void commit(edit) : undefined}
          matches={matches}
          hiddenTeams={hiddenTeams}
          sessionId={session.id}
          teamBadge={
            editable
              ? (team) => (
                  <TeamColourEditor
                    team={team}
                    teams={teams}
                    onEdit={(edit) => void commit(edit)}
                    cue
                  />
                )
              : undefined
          }
          teamFormation={
            editable
              ? (team) => (
                  <FormationPicker
                    team={team}
                    onChange={(next) => void commit(reformed(teams, next))}
                  />
                )
              : undefined
          }
          teamName={(team) => <TeamLink team={team} sessionId={session.id} />}
          onParticipants={participants.open}
          adding={editable ? adding : undefined}
          contentClass={zoomClass[zoom]}
          teamMenu={
            editable
              ? (team) => (
                  <TeamMenu
                    team={team}
                    teams={teams}
                    squad={squad}
                    sessionId={session.id}
                    groupId={session.groupId}
                    onEdit={(edit) => void commit(edit)}
                    onDuplicate={onDuplicate}
                    sortable={false}
                    tone="onPitch"
                  />
                )
              : undefined
          }
        />
      )}

      {next ? (
        <Button
          size="court"
          fullWidth
          pending={saving}
          data-testid="teams-save"
          onClick={() => {
            if (!unsaved) {
              next.onNext()
              return
            }
            setSaving(true)
            void commit({ teams, label: { id: 'change.team.balance' } }).then((stored) => {
              setSaving(false)
              if (stored) next.onNext()
            })
          }}
        >
          {unsaved ? <FormattedMessage id="teams.use" /> : next.label}
        </Button>
      ) : null}

      <GenerateSheet
        open={generating}
        onOpenChange={setGenerating}
        setups={setups}
        kind={setup?.kind ?? 'bench'}
        onKindChange={setSetupKind}
        friendship={friendship}
        onFriendshipChange={setFriendship}
        onGenerate={() => {
          if (!setup) return
          /* Every press is another option, not the same answer again. */
          const nextVariant = variant + 1
          setVariant(nextVariant)
          setGenerating(false)
          void commit({
            teams: suggestTeams({
              intl,
              squad,
              bonds,
              setup,
              friendship,
              variant: nextVariant,
              /* Ids no team has: deleting and adding must not bring one back twice. */
              teamIds: Array.from({ length: maxBoardTeams }, () => newTeamId()),
              current: teams,
            }),
            label: { id: 'change.team.balance' },
          })
        }}
      />
      {can('ties.edit') ? (
        <TiesSheet
          groupId={session.groupId}
          playerId={tiesOf}
          source={{ kind: 'bonds', bonds }}
          first={squad.poolIds}
          onClose={() => {
            setTiesOf(undefined)
          }}
        />
      ) : null}
    </div>
  )
}
