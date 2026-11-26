import {
  Kit,
  emptyLineup,
  squadOf,
  teamSetups,
  withoutPlayers,
  type BoardTeam,
  type PlayerId,
  type TeamSetup,
} from '@repo/domain'
import { Check, Goal, Shuffle, SquareKanban } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Tooltip } from '@/components/ui/tooltip'
import { editTeams, markPresence, newTeamId } from '@/lib/data'
import { cn } from '@/lib/cn'
import { teamLenses, type Lens } from '../../../../-shared/lens/lens'
import { LensMenu } from '../../../../-shared/lens/lens-menu'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { BalanceSummary } from '../../../../-shared/team-board/balance-summary'
import { type Edit } from '../../../../-shared/team-board/team-actions'
import { TeamBoard } from '../../../../-shared/team-board/team-board'
import { TiesSheet } from '../../../../-shared/team-board/ties-sheet'
import { ViewMenu, type ViewOption } from '../../../../-shared/view-menu'
import { type SessionDay } from '../use-session-day'
import { GenerateSheet } from './generate-sheet'
import { SetupChoices } from './setup-choices'
import { freeKit, suggestTeams, type Friendship } from './suggest-teams'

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
  /* Ids for suggested teams, so they are the same team from render to render. */
  const [teamIds] = useState(() => Kit.options.map(() => newTeamId()))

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

  function addTeam(): void {
    const kit = freeKit(teams)
    if (!kit) return
    const name = intl.formatMessage({ id: `kit.${kit}` })
    const team: BoardTeam = {
      id: newTeamId(),
      kit,
      name,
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
              action: (
                <Button variant="secondary" onClick={addTeam}>
                  <FormattedMessage id="teams.add" />
                </Button>
              ),
            }
          : {})}
      />
    )
  }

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

      {/* One toolbar, as a Trello board has: how to look on the left, what to do on the right. */}
      <div className="flex flex-wrap items-center gap-2" data-testid="teams-toolbar">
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
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <BalanceSummary teams={teams} squad={squad} />
          {editable ? (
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
          onAddTeam={editable && freeKit(teams) ? addTeam : undefined}
          onAbsent={editable ? markAbsent : undefined}
          onEditTies={can('ties.edit') ? setTiesOf : undefined}
        />
      ) : (
        <LineupEditor
          teams={teams}
          squad={squad}
          bonds={bonds}
          insights={insights}
          lens={lens}
          onEdit={editable ? (edit) => void commit(edit) : undefined}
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
              teamIds: Kit.options.map(() => newTeamId()),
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
          squad={squad}
          bonds={bonds}
          onClose={() => {
            setTiesOf(undefined)
          }}
        />
      ) : null}
    </div>
  )
}
