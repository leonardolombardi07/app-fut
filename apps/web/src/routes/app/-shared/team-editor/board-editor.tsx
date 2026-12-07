import {
  maxBoardTeams,
  emptyLineup,
  squadOf,
  withoutPlayers,
  type BoardTeam,
  type Bonds,
  type GroupId,
  type PlayerId,
  type TeamSize,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Check, Ellipsis, Goal, Shuffle, SquareKanban, UserPlus, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { newTeamId, type GroupInsights } from '@/lib/data'
import { cn } from '@/lib/cn'
import { teamLenses, type Lens } from '../lens/lens'
import { LensMenu } from '../lens/lens-menu'
import { FormationPicker } from '../lineup-editor/formation-picker'
import { LineupEditor } from '../lineup-editor/lineup-editor'
import { activeCount, noFilter, playerMatcher, type BoardFilter } from '../team-board/board-filter'
import { type BoardAdding } from '../team-board/adding'
import { ShareLineups } from '../share/share-lineups'
import { sessionOf, type BoardPlace } from '../team-board/board-place'
import { type BoardStatus } from '../team-board/board-status'
import {
  duplicated,
  newTeamLook,
  sortedAll,
  reformed,
  sortedTeams,
  type Edit,
} from '../team-board/team-actions'
import { TeamBoard } from '../team-board/team-board'
import { ZoomControls, useBoardZoom, zoomClass } from '../team-board/board-zoom'
import { TeamColourEditor } from '../team-board/team-colour'
import { TeamMenu } from '../team-board/team-menu'
import { TiesSheet } from '../affinity/lazy-ties-sheet'
import { type WaitingOrder } from '../team-board/waiting-menu'
import { type Squad } from '../use-squad'
import { ViewMenu, type ViewOption } from '../view-menu'
import { FilterPanel } from './filter-panel'
import { CardDisplayPanel } from './card-display-panel'
import { GenerateSheet } from './generate-sheet'
import { PitchActions } from './pitch-actions'
import { SetupChoices } from './setup-choices'
import { SortMenu } from './sort-menu'
import { TeamLink } from './team-link'
import { SuggestionsPanel } from './suggestions-panel'
import { type BoardTeams } from './use-board-teams'
import { useTeamName } from '@/lib/team-label'

type TeamsView = 'board' | 'pitch'

const views: readonly ViewOption<TeamsView>[] = [
  { value: 'board', label: 'teams.view.board', icon: SquareKanban },
  { value: 'pitch', label: 'teams.view.pitch', icon: Goal },
]

/**
 * The organizer's tool for teams, a pelada day's or a championship's, and it
 * is live: each change is saved as it is made. What differs between the two
 * comes in as props from a thin wrapper (`TeamEditor` for a session,
 * `ChampionshipBoard` for a championship), which also owns the command that
 * stores the teams: `editTeams` or `editCompetitionTeams`.
 */
export function BoardEditor({
  place,
  groupId,
  board,
  squad,
  bonds,
  insights,
  playersPerTeam,
  editable,
  commit,
  mayAddTeams,
  generates,
  generateAbout,
  adding,
  onParticipants,
  onAbsent,
  ties,
  checksGone,
  emptyText,
  waitingOrderLabel,
  fill = false,
  next,
  above,
  lead,
  foot,
  sketch = false,
  status,
  help,
  floatingActions = false,
}: {
  /** A row of the owner's above the toolbar: what is going on around the teams. */
  above?: ReactNode
  /** The owner's own control at the start of the toolbar, before the view. */
  lead?: ReactNode
  /** The owner's own row under the teams: what is done with them as a whole. */
  foot?: ReactNode
  /**
   * The teams are a sketch, not the place's own (a draft): nothing leads to a
   * team's page, which is the real team's, and they are not shared as lineups.
   */
  sketch?: boolean
  /** Read-only marks on columns and cards for what is going on. Absent: only the teams. */
  status?: BoardStatus | undefined
  /** What there is to know about these teams, behind a "?" in the toolbar (`FieldHelp`). */
  help?: ReactNode
  /** On the Campo, a phone gets a small floating button for adding people (`PitchActions`). */
  floatingActions?: boolean
  place: BoardPlace
  groupId: GroupId
  /** The teams shown, from `useBoardTeams`. */
  board: BoardTeams
  squad: Squad
  bonds: Bonds
  insights: GroupInsights
  playersPerTeam: TeamSize
  editable: boolean
  /** Stores the teams, resolving to whether it was stored. */
  commit: (edit: Edit) => Promise<boolean>
  /** Whether a team may be added (and copied) now. The board's own limit applies too. */
  mayAddTeams: boolean
  /** Whether the teams can be made automatically here at all. */
  generates: boolean
  /** How the teams are made where there is only one way, behind the generate sheet's "?". */
  generateAbout?: string | undefined
  /** Who a column's foot adds. */
  adding: BoardAdding | undefined
  /** Opens the list of who plays, beside the screen. */
  onParticipants: () => void
  /** Marks someone on the list as not there. Only a session has attendance. */
  onAbsent?: ((playerId: PlayerId) => void) | undefined
  /** From the viewer's standing: never from managing the teams alone. */
  ties: { view: boolean; edit: boolean }
  /** Whether people on a team who can no longer play are pointed out. */
  checksGone: boolean
  /** What an empty board says: who may change it is told how to start. */
  emptyText: { title: MessageKey; hint: MessageKey }
  /** The waiting column's own order, as this place keeps it. */
  waitingOrderLabel?: MessageKey | undefined
  /** The board takes the height that is left, with each column scrolling by itself. */
  fill?: boolean
  /** On court: what follows having teams. */
  next?: { label: ReactNode; onNext: () => void }
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { teams, unsaved, suggesting, setups, setup } = board
  const [view, setView] = useState<TeamsView>('board')
  const [lens, setLens] = useState<Lens>('rating')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  /* A phone's toolbar shows its less used tools in place of the rest. */
  const [toolsOpen, setToolsOpen] = useState(false)
  const [tiesOf, setTiesOf] = useState<PlayerId>()
  /* What this person looks at: never saved, never part of an edit. */
  const [filter, setFilter] = useState<BoardFilter>(noFilter)
  /* The people waiting have no stored order: sorting them is only a view, as filtering is. */
  const [waitingOrder, setWaitingOrder] = useState<WaitingOrder>('confirmed')
  const zoom = useBoardZoom()
  const sessionId = sessionOf(place)
  /* Where a team's page lives. A sketch's teams have none. */
  const pages = sketch ? undefined : place

  const gone = useMemo(
    () =>
      checksGone
        ? new Set(
            teams
              .flatMap((team) => squadOf(team.lineup))
              .filter((id) => squad.byId.get(id)?.available !== true),
          )
        : new Set<PlayerId>(),
    [checksGone, teams, squad.byId],
  )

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
  /* "Usar" stands in the toolbar while the teams on screen are not the stored ones. */
  const using = editable && unsaved && next === undefined
  /*
   * A phone's row has room for the suggestions and the filter beside the
   * view, drafts and making the teams, but not also beside the pitch's lens
   * or "Usar": then they go under "..." with the less used tools.
   */
  const roomy = view === 'board' && !using

  const room = mayAddTeams && teams.length < maxBoardTeams

  function addTeam(): void {
    if (!room) return
    const team: BoardTeam = {
      id: newTeamId(),
      ...newTeamLook(intl, teams),
      lineup: emptyLineup(playersPerTeam),
      order: Math.min(99, Math.max(-1, ...teams.map((row) => row.order)) + 1),
      cardOrder: [],
    }
    void commit({
      teams: [...teams, team],
    })
  }

  if (teams.length === 0 && (!editable || squad.pool.length < 4)) {
    const empty = (
      <EmptyState
        title={intl.formatMessage({ id: editable ? emptyText.title : 'teams.none' })}
        {...(editable
          ? {
              description: intl.formatMessage({ id: emptyText.hint }),
              /* Who plays comes first: teams are made from them. */
              action: (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button data-testid="teams-empty-participants" onClick={onParticipants}>
                    <UserPlus aria-hidden="true" className="size-4" />
                    <FormattedMessage id="board.participants" />
                  </Button>
                  {room ? (
                    <Button variant="secondary" onClick={addTeam}>
                      <FormattedMessage id="teams.add" />
                    </Button>
                  ) : null}
                </div>
              ),
            }
          : {})}
      />
    )
    /* What goes on around the teams is said even with no teams to show. */
    return above === undefined ? (
      empty
    ) : (
      <div className="flex flex-col gap-3">
        {above}
        {empty}
      </div>
    )
  }

  function duplicate(team: BoardTeam): void {
    void commit(duplicated(intl, teams, team, newTeamId()))
  }
  const onDuplicate = editable && room ? duplicate : undefined

  return (
    <div className={cn('flex flex-col gap-3', fill && 'md:flex-1')} data-testid="team-editor">
      {above}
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
            <SetupChoices setups={setups} value={setup.kind} onValueChange={board.setSetupKind} />
          ) : null}
        </div>
      ) : null}

      {/*
        One bar, as a Trello board's header: how to look on the left; what
        could be better, what to show and what to do on the right. On a phone
        it is one row, from edge to edge inside a hub, right under the hub's header
        (`data-lead`, C12.24): the view, making the teams, the suggestions, the
        filter (while there is room) and "..." stay, and "..." swaps the row's
        start for the less used tools (sharing, order, what a card shows). They stay mounted while out of
        sight, so a sheet opened from one stays open; swapping keeps each
        menu beside its own button.
      */}
      <div
        className="flex items-center gap-1.5 rounded-2xl bg-surface-muted p-1.5 md:flex-wrap @max-2xl/hub:-mx-4 @max-2xl/hub:rounded-none @max-2xl/hub:border-b @max-2xl/hub:border-border @max-2xl/hub:px-2 @max-2xl/hub:py-1"
        data-testid="teams-toolbar"
        data-lead=""
      >
        <div
          className={cn(
            'scroll-strip flex min-w-0 items-center gap-1.5 overflow-x-auto md:overflow-visible',
            toolsOpen && 'max-md:hidden',
          )}
        >
          {lead}
          <ViewMenu
            value={view}
            onValueChange={setView}
            options={views}
            about="teams.view"
            testId="teams-view"
            collapse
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
          {help}
          {filtering ? (
            <span
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-surface pl-3 text-sm font-semibold max-sm:hidden"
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
        </div>
        <div className="ml-auto flex shrink-0 items-center justify-end gap-1 max-md:gap-0 md:min-w-0 md:shrink md:flex-wrap">
          <div className={cn('contents', !toolsOpen && 'max-md:hidden')} data-testid="teams-tools">
            {sketch ? null : (
              <ShareLineups
                source={{ kind: 'board', place, teams: unsaved ? [] : teams }}
                className="md:size-9"
              />
            )}
            <ZoomControls />
            <span aria-hidden="true" className="mx-1 h-6 w-px bg-border max-md:hidden" />
            {editable ? (
              <SortMenu
                available={view === 'board'}
                onSortTeams={(sort) => {
                  const edit = sortedTeams(intl, teamName, teams, squad, sort)
                  if (edit) void commit(edit)
                }}
                onSortCards={(sort) => {
                  setWaitingOrder(sort)
                  const edit = sortedAll(intl, teams, squad, sort)
                  if (edit) void commit(edit)
                }}
              />
            ) : null}
            {/* What a card shows: cards are only on the board, the pitch has its lens. */}
            {view === 'board' ? <CardDisplayPanel games={status?.games} /> : null}
          </div>
          {/*
            Used most, so on a phone they keep their own icon in both rows
            while there is room (C15.10): how good the teams are, and
            narrowing the board. Only a class moves them, so a sheet opened
            from one stays open.
          */}
          <div className={cn('contents', !roomy && !toolsOpen && 'max-md:hidden')}>
            <SuggestionsPanel
              teams={teams}
              squad={squad}
              bonds={bonds}
              ties={ties.view}
              onEdit={editable ? (edit) => void commit(edit) : undefined}
            />
            <FilterPanel
              filter={filter}
              onChange={setFilter}
              teams={teams}
              shown={sight.shown}
              total={sight.total}
            />
          </div>
          <div className={cn('contents', toolsOpen && 'max-md:hidden')}>
            {editable && generates ? (
              <>
                <span aria-hidden="true" className="mx-1 h-6 w-px bg-border max-md:hidden" />
                <Tooltip label={intl.formatMessage({ id: 'teams.generate' })}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={setups.length === 0}
                    data-testid="teams-generate"
                    className="max-md:mr-1 max-md:px-3"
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
            {using ? (
              <Button
                size="sm"
                pending={saving}
                data-testid="teams-save"
                onClick={() => {
                  setSaving(true)
                  void commit({ teams }).then(() => {
                    setSaving(false)
                  })
                }}
              >
                <Check aria-hidden="true" className="size-4" />
                {/* A phone's toolbar has no room for the whole sentence beside the view and the tools. */}
                <span className="sm:hidden">
                  <FormattedMessage id="teams.use.short" />
                </span>
                <span className="max-sm:hidden">
                  <FormattedMessage id="teams.use" />
                </span>
              </Button>
            ) : null}
          </div>
          {/*
            A phone's way to the less used tools. A filter that is on, when
            the filter is under it, shows on it so it is not forgotten.
          */}
          <IconButton
            label={intl.formatMessage({ id: 'teams.toolbar.more' })}
            aria-expanded={toolsOpen}
            data-testid="teams-toolbar-more"
            className="relative md:hidden"
            onClick={() => {
              setToolsOpen(!toolsOpen)
            }}
          >
            {toolsOpen ? <X aria-hidden="true" /> : <Ellipsis aria-hidden="true" />}
            {filtering && !roomy && !toolsOpen ? (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-surface-muted bg-action"
              />
            ) : null}
          </IconButton>
        </div>
      </div>

      {editable && gone.size > 0 ? (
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
              })
            }}
          >
            <FormattedMessage id="teams.gone.action" />
          </Button>
        </div>
      ) : null}

      {view === 'board' ? (
        <TeamBoard
          groupId={groupId}
          place={pages}
          teams={teams}
          fill={fill}
          squad={squad}
          bonds={bonds}
          onEdit={editable ? (edit) => void commit(edit) : undefined}
          onAddTeam={editable && room ? addTeam : undefined}
          onAbsent={editable ? onAbsent : undefined}
          onEditTies={ties.edit ? setTiesOf : undefined}
          onDuplicate={onDuplicate}
          matches={matches}
          hiddenTeams={hiddenTeams}
          onParticipants={onParticipants}
          waitingOrder={waitingOrder}
          onWaitingOrder={setWaitingOrder}
          waitingOrderLabel={waitingOrderLabel}
          adding={editable ? adding : undefined}
          status={status}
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
          sessionId={sessionId}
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
                    onChange={(changed) => void commit(reformed(teams, changed))}
                  />
                )
              : undefined
          }
          teamName={(team) =>
            pages === undefined ? (
              <span className="truncate">{teamName(team)}</span>
            ) : (
              <TeamLink team={team} place={pages} />
            )
          }
          onParticipants={onParticipants}
          adding={editable ? adding : undefined}
          contentClass={zoomClass[zoom]}
          dock
          floating={
            floatingActions && editable ? (
              <PitchActions teams={teams} adding={adding} onParticipants={onParticipants} />
            ) : undefined
          }
          teamMenu={
            editable
              ? (team) => (
                  <TeamMenu
                    team={team}
                    teams={teams}
                    squad={squad}
                    place={pages}
                    groupId={groupId}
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

      {foot}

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
            void commit({ teams }).then((stored) => {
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
        onKindChange={board.setSetupKind}
        friendship={board.friendship}
        onFriendshipChange={board.setFriendship}
        about={generateAbout}
        onGenerate={() => {
          const generated = board.generate()
          setGenerating(false)
          if (generated) void commit({ teams: generated })
        }}
      />
      {ties.edit ? (
        <TiesSheet
          groupId={groupId}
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
