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
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Tooltip } from '@/components/ui/tooltip'
import { newTeamId, type GroupForm } from '@/lib/data'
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
import { SharedKeepers } from './shared-keepers'
import {
  asSharedKeeper,
  duplicated,
  newTeamLook,
  notSharedKeeper,
  sortedAll,
  reformed,
  shared as sharedInto,
  sortedTeams,
  type Edit,
} from '../team-board/team-actions'
import { TeamBoard, type BoardKeepers } from '../team-board/team-board'
import { ZoomControls, useBoardZoom, zoomClass } from '../team-board/board-zoom'
import { TeamColourEditor } from '../team-board/team-colour'
import { TeamMenu } from '../team-board/team-menu'
import { TiesSheet } from '../affinity/lazy-ties-sheet'
import { type WaitingOrder } from '../team-board/waiting-menu'
import { type Squad } from '../use-squad'
import { ViewMenu, type ViewOption } from '../view-menu'
import { FilterPanel } from './filter-panel'
import { BoardSearchButton, BoardSearchField, useBoardSearch } from './board-search'
import { CardDisplayPanel } from './card-display-panel'
import { GenerateSheet } from './generate-sheet'
import { PitchActions } from './pitch-actions'
import { SetupChoices } from './setup-choices'
import { ShareTo } from './share-to'
import { SortMenu } from './sort-menu'
import { TeamLink } from './team-link'
import { suggestionsByTeam, suggestionsFor } from './suggestions'
import { SuggestionsPanel } from './suggestions-panel'
import { TeamTips } from './team-tips'
import { type BoardTeams } from './use-board-teams'
import { useTeamName } from '@/lib/team-label'

type TeamsView = 'board' | 'pitch'

const views: readonly ViewOption<TeamsView>[] = [
  { value: 'board', label: 'teams.view.board', icon: SquareKanban },
  { value: 'pitch', label: 'teams.view.pitch', icon: Goal },
]

/**
 * Teams, a pelada day's or a championship's, edited live: each change is
 * saved as it is made, through the owner's `commit`.
 */
export function BoardEditor({
  place,
  groupId,
  board,
  squad,
  bonds,
  form,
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
  keepers,
}: {
  /**
   * The shared goalkeepers, on no team: a column of the board, a strip above
   * the pitches. Absent where there are none to have (a draft). `squad`
   * leaves them out of its pool.
   */
  keepers?: BoardKeepers | undefined
  above?: ReactNode
  /** The owner's own control at the start of the toolbar, before the view. */
  lead?: ReactNode
  foot?: ReactNode
  /** A draft: nothing leads to a team's page, which is the real team's, and they are not shared as lineups. */
  sketch?: boolean
  /** Read-only marks on columns and cards. Absent: only the teams. */
  status?: BoardStatus | undefined
  help?: ReactNode
  floatingActions?: boolean
  place: BoardPlace
  groupId: GroupId
  board: BoardTeams
  squad: Squad
  bonds: Bonds
  form: Pick<GroupForm, 'records'>
  playersPerTeam: TeamSize
  editable: boolean
  /** Resolves to whether it was stored. */
  commit: (edit: Edit) => Promise<boolean>
  /** The board's own limit applies too. */
  mayAddTeams: boolean
  generates: boolean
  /** Behind the generate sheet's "?". */
  generateAbout?: string | undefined
  adding: BoardAdding | undefined
  onParticipants: () => void
  /** Only a session has attendance. */
  onAbsent?: ((playerId: PlayerId) => void) | undefined
  /** From the viewer's standing: never from managing the teams alone. */
  ties: { view: boolean; edit: boolean }
  checksGone: boolean
  emptyText: { title: MessageKey; hint: MessageKey }
  waitingOrderLabel?: MessageKey | undefined
  /** The board takes the height that is left, with each column scrolling by itself. */
  fill?: boolean
  next?: { label: ReactNode; onNext: () => void }
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { teams, unsaved, suggesting, setups, setup } = board
  const [view, setView] = useState<TeamsView>('board')
  const [lens, setLens] = useState<Lens>('rating')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [tiesOf, setTiesOf] = useState<PlayerId>()
  /* Never saved, never part of an edit. */
  const [filter, setFilter] = useState<BoardFilter>(noFilter)
  /* The people waiting have no stored order: sorting them is only a view, as filtering is. */
  const [waitingOrder, setWaitingOrder] = useState<WaitingOrder>('confirmed')
  const zoom = useBoardZoom()
  const sessionId = sessionOf(place)
  /*
   * A sketch's teams have no page, and neither has a suggestion's: its teams
   * are not stored until used, so a link to one led to "not found".
   */
  const pages = sketch || unsaved ? undefined : place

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

  const onTipEdit = editable ? (edit: Edit) => void commit(edit) : undefined
  const tipsBoard = { teams, squad, bonds, ties: ties.view, onEdit: onTipEdit }

  /* Each team's own, for the bulb in its column's head. */
  const tipsByTeam = useMemo(
    () => suggestionsByTeam(suggestionsFor({ teams, squad, bonds, ties: ties.view })),
    [teams, squad, bonds, ties.view],
  )

  const matches = useMemo(() => playerMatcher(filter, squad), [filter, squad])
  const hiddenTeams = useMemo(() => new Set(filter.hiddenTeams), [filter.hiddenTeams])
  const sight = useMemo(() => {
    const placed = new Map<PlayerId, boolean>()
    for (const team of teams) {
      for (const id of squadOf(team.lineup)) {
        placed.set(id, placed.get(id) === true || !hiddenTeams.has(team.id))
      }
    }
    const everyone = new Set([...squad.poolIds, ...(keepers?.list ?? []), ...placed.keys()])
    const shown = [...everyone].filter(
      (id) => placed.get(id) !== false && (matches === undefined || matches(id)),
    ).length
    return { shown, total: everyone.size }
  }, [teams, squad.poolIds, keepers?.list, hiddenTeams, matches])
  const filtering = activeCount(filter) > 0
  const search = useBoardSearch(filter.query)
  const area = useRef<HTMLDivElement>(null)
  /* Who the name typed finds first: the teams in sight, then who waits, then the shared goalkeepers. */
  const firstFound = useMemo(() => {
    if (matches === undefined || filter.query.trim() === '') return undefined
    const inTeams = teams
      .filter((team) => !hiddenTeams.has(team.id))
      .flatMap((team) => squadOf(team.lineup))
    const placed = new Set(teams.flatMap((team) => squadOf(team.lineup)))
    const waiting = squad.poolIds.filter((id) => !placed.has(id))
    return [...inTeams, ...waiting, ...(keepers?.list ?? [])].find(matches)
  }, [matches, filter.query, teams, hiddenTeams, squad.poolIds, keepers?.list])
  const using = editable && unsaved && next === undefined
  /* A phone's row has no room for the suggestions and the filter beside the pitch's lens or "Usar". */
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
    <div
      ref={area}
      className={cn('flex flex-col gap-3', fill && 'md:flex-1')}
      data-testid="team-editor"
    >
      {above}
      {suggesting && setup ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-text-muted" data-testid="teams-suggestion">
            <FormattedMessage
              id="teams.suggestion"
              values={{ count: squad.pool.length, teams: setup.teamCount, size: setup.size }}
            />
          </p>
          {setups.length > 1 ? (
            <SetupChoices setups={setups} value={setup.kind} onValueChange={board.setSetupKind} />
          ) : null}
        </div>
      ) : null}

      {/*
        On a phone "..." swaps the row's start for the less used tools. They
        stay mounted while out of sight, so a sheet opened from one stays open.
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
            {view === 'board' ? <CardDisplayPanel games={status?.games} /> : null}
          </div>
          {/* Only a class moves them, so a sheet opened from one stays open. */}
          <div className={cn('contents', !roomy && !toolsOpen && 'max-md:hidden')}>
            <SuggestionsPanel {...tipsBoard} />
            <FilterPanel
              filter={filter}
              onChange={setFilter}
              teams={teams}
              shown={sight.shown}
              total={sight.total}
            />
          </div>
          <div className={cn('contents', toolsOpen && 'max-md:hidden')}>
            <BoardSearchButton search={search} />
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
                <span className="sm:hidden">
                  <FormattedMessage id="teams.use.short" />
                </span>
                <span className="max-sm:hidden">
                  <FormattedMessage id="teams.use" />
                </span>
              </Button>
            ) : null}
          </div>
          {/* A filter that is on, when the filter is under it, shows on it so it is not forgotten. */}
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

      <BoardSearchField
        search={search}
        query={filter.query}
        onQueryChange={(query) => {
          setFilter({ ...filter, query })
        }}
        first={firstFound}
        within={area}
      />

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

      {keepers && view === 'pitch' ? (
        <SharedKeepers
          of={keepers.of}
          keepers={keepers.list}
          squad={squad}
          onAdd={
            editable
              ? (playerId) => {
                  const edit = asSharedKeeper(teams, squad, playerId, keepers.list)
                  if (edit) void commit(edit)
                }
              : undefined
          }
          onRemove={
            editable
              ? (playerId) => {
                  void commit(notSharedKeeper(teams, playerId, keepers.list))
                }
              : undefined
          }
        />
      ) : null}

      {view === 'board' ? (
        <TeamBoard
          keepers={keepers}
          groupId={groupId}
          place={pages}
          shares={place.kind === 'session'}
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
          teamTips={(team) => (
            <TeamTips team={team} tips={tipsByTeam.get(team.id) ?? []} board={tipsBoard} />
          )}
        />
      ) : (
        <LineupEditor
          teams={teams}
          squad={squad}
          bonds={bonds}
          form={form}
          lens={lens}
          onEdit={editable ? (edit) => void commit(edit) : undefined}
          matches={matches}
          hiddenTeams={hiddenTeams}
          sessionId={sessionId}
          selectionNote={
            editable && place.kind === 'session'
              ? (pick) => (
                  <ShareTo
                    pick={pick}
                    teams={teams}
                    onShare={(shared, teamId) => {
                      const edit = sharedInto(teams, squad, shared, teamId)
                      if (edit) void commit(edit)
                    }}
                  />
                )
              : undefined
          }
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
        weights={board.weights}
        onWeightsChange={board.setWeights}
        ties={ties.view}
        about={generateAbout}
        onGenerate={() => {
          const generated = board.generate(ties.view)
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
