import {
  checkDraft,
  draftForDay,
  maxTeamDrafts,
  sameBoard,
  teamSetups,
  type TeamDraft,
  type TeamDraftId,
} from '@repo/domain'
import { Copy, Ellipsis, Pencil, Trash2, X } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import {
  createTeamDraft,
  editTeamDraft,
  editTeams,
  removeTeamDraft,
  renameTeamDraft,
  useNow,
} from '@/lib/data'
import { colon, dot, space } from '@/lib/punctuation'
import { BoardEditor } from '../../../../../-shared/team-editor/board-editor'
import { useBoardTeams } from '../../../../../-shared/team-editor/use-board-teams'
import { type Edit } from '../../../../../-shared/team-board/team-actions'
import { TeamNamesProvider } from '../../../../../-shared/team-names'
import { useParticipants } from '../../../-shared/team-editor/participants'
import { type SessionDay } from '../../../-shared/use-session-day'
import { ago, draftName } from './draft-words'

/**
 * A draft of the day's teams on the shared board (`BoardEditor`), in place of
 * the board of the day (design/day-teams.md section 7): the same drag, tap
 * and keyboard moves, stored in the draft with `editTeamDraft` and never in
 * the session's teams. A banner above the toolbar says it is a draft, so
 * nobody takes it for the teams of the day; "Usar estes times" makes it them,
 * through `editTeams`. What is about the real day (the day strip, the marks
 * of who is playing, marking someone absent, adding people to the list from
 * a column) is left out.
 */
export function DraftEditor({
  day,
  draft,
  count,
  lead,
  onClose,
  onOpen,
}: {
  day: SessionDay
  draft: TeamDraft
  /** How many drafts the day keeps, for whether one more fits. */
  count: number
  /** At the start of the board's toolbar: the way to the list of drafts. */
  lead: ReactNode
  /** Back to the teams of the day: on leaving, after using it and after deleting it. */
  onClose: () => void
  /** Puts another draft on screen: the copy just made. */
  onOpen: (draftId: TeamDraftId) => void
}) {
  const intl = useIntl()
  const now = useNow()
  const { session, squad, bonds, insights, play, can } = day
  const participants = useParticipants(session.id)
  const [asking, setAsking] = useState(false)
  const [using, setUsing] = useState(false)
  const setups = useMemo(
    () => teamSetups(squad.pool.length, session.playersPerTeam),
    [squad.pool.length, session.playersPerTeam],
  )
  const board = useBoardTeams({ saved: draft.teams, squad, bonds, setups, suggest: false })
  const name = draftName(intl, draft)
  const author = squad.byId.get(draft.createdBy)
  const check = checkDraft(draft.teams, squad.poolIds)
  const live = play.matches.some((match) => match.status === 'live')

  function commit(edit: Edit): Promise<boolean> {
    return editTeamDraft({
      draftId: draft.id,
      before: draft.teams,
      after: edit.teams,
      ...(edit.removed === undefined ? {} : { removed: edit.removed }),
    })
  }

  async function apply(): Promise<void> {
    setUsing(true)
    /* Compare-and-set against the teams of the day as they are seen here. */
    const stored = await editTeams({
      sessionId: session.id,
      before: play.teams,
      after: draftForDay(draft.teams, check.gone),
    })
    setUsing(false)
    setAsking(false)
    if (stored) onClose()
  }

  function use(): void {
    /* Already the teams of the day: there is nothing to change. */
    if (check.gone.length === 0 && sameBoard(draft.teams, play.teams)) {
      onClose()
      return
    }
    /* Replacing teams, or leaving someone out, cannot be redone by hand: it asks first. */
    if (play.teams.length > 0 || check.gone.length > 0) setAsking(true)
    else void apply()
  }

  const usable = draft.teams.length > 0
  const meta = [
    ...(author === undefined
      ? []
      : [intl.formatMessage({ id: 'drafts.by' }, { name: author.name })]),
    ago(intl, draft.createdAt, now),
    ...(check.unplaced.length > 0 && usable
      ? [intl.formatMessage({ id: 'drafts.unplaced' }, { count: check.unplaced.length })]
      : []),
  ].join(dot)

  const question = [
    ...(play.teams.length > 0 ? [intl.formatMessage({ id: 'drafts.use.replace' })] : []),
    ...(live ? [intl.formatMessage({ id: 'drafts.use.live' })] : []),
    ...(check.gone.length > 0
      ? [
          intl.formatMessage(
            { id: 'drafts.use.gone' },
            {
              count: check.gone.length,
              names: intl.formatList(
                check.gone.map((id) => squad.byId.get(id)?.name ?? ''),
                { type: 'conjunction' },
              ),
            },
          ),
        ]
      : []),
    ...(check.unplaced.length > 0
      ? [intl.formatMessage({ id: 'drafts.use.unplaced' }, { count: check.unplaced.length })]
      : []),
  ].join(space)

  const banner = (
    <div
      className="flex flex-col gap-1 rounded-2xl border-2 border-dashed border-text bg-surface p-2 pl-3"
      data-testid="draft-banner"
    >
      <div className="flex items-center gap-2">
        <span className="shrink-0 rounded-full bg-action px-2.5 py-1 text-xs font-semibold tracking-wide text-on-action uppercase">
          <FormattedMessage id="drafts.badge" />
        </span>
        <DraftName draft={draft} name={name} />
        <Button
          size="sm"
          className="shrink-0 max-md:hidden"
          disabled={!usable}
          pending={using}
          data-testid="draft-use"
          onClick={use}
        >
          <FormattedMessage id="teams.use" />
        </Button>
        <Menu
          trigger={
            <IconButton
              label={intl.formatMessage({ id: 'drafts.options' }, { name })}
              data-testid="draft-menu"
            >
              <Ellipsis aria-hidden="true" className="size-5" />
            </IconButton>
          }
        >
          <MenuItem
            icon={<Copy />}
            disabled={count >= maxTeamDrafts}
            onSelect={() => {
              const copy = createTeamDraft({
                sessionId: session.id,
                teams: draft.teams,
                /* A name holds 40 characters: a long one's copy is cut, not left without a name. */
                name: intl.formatMessage({ id: 'drafts.copyOf' }, { name }).slice(0, 40),
              })
              if (copy !== undefined) onOpen(copy)
            }}
          >
            <FormattedMessage id="drafts.duplicate" />
          </MenuItem>
          <MenuItem
            tone="danger"
            icon={<Trash2 />}
            testId="draft-delete"
            onSelect={() => {
              void removeTeamDraft({
                draftId: draft.id,
                removed: { id: 'removed.draft', values: { name } },
              })
              onClose()
            }}
          >
            <FormattedMessage id="drafts.delete" />
          </MenuItem>
        </Menu>
        <IconButton
          label={intl.formatMessage({ id: 'drafts.close' })}
          data-testid="draft-close"
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </IconButton>
      </div>
      <p className="text-sm text-text-muted" data-testid="draft-meta">
        {meta}
      </p>
    </div>
  )

  return (
    <TeamNamesProvider place={{ kind: 'session', teams: board.teams }}>
      <BoardEditor
        place={{ kind: 'session', sessionId: session.id }}
        groupId={session.groupId}
        board={board}
        squad={squad}
        bonds={bonds}
        insights={insights}
        playersPerTeam={session.playersPerTeam}
        editable
        commit={commit}
        mayAddTeams
        generates
        adding={undefined}
        onParticipants={participants.open}
        ties={{ view: can('ties.view'), edit: can('ties.edit') }}
        checksGone
        emptyText={{ title: 'teams.few', hint: 'teams.few.hint' }}
        fill
        sketch
        above={banner}
        lead={lead}
        foot={
          /* A phone's main action: pinned over the navigation, within the thumb's reach. */
          <div className="bottom-over-nav sticky z-10 md:hidden">
            <Button
              fullWidth
              disabled={!usable}
              pending={using}
              data-testid="draft-use-foot"
              className="shadow-lg"
              onClick={use}
            >
              <FormattedMessage id="teams.use" />
            </Button>
          </div>
        }
      />
      <Sheet
        open={asking}
        onOpenChange={setAsking}
        title={intl.formatMessage({ id: 'drafts.use.ask' })}
        description={question}
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        testId="draft-use-ask"
        footer={
          <div className="flex w-full flex-col gap-2 sm:flex-row-reverse">
            <Button
              fullWidth
              pending={using}
              data-testid="draft-use-confirm"
              onClick={() => void apply()}
            >
              <FormattedMessage id="teams.use" />
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                setAsking(false)
              }}
            >
              <FormattedMessage id="common.cancel" />
            </Button>
          </div>
        }
      />
    </TeamNamesProvider>
  )
}

/** The draft's name: a press opens it for typing, and leaving the field stores it. */
function DraftName({ draft, name }: { draft: TeamDraft; name: string }) {
  const intl = useIntl()
  const [editing, setEditing] = useState(false)
  if (!editing) {
    return (
      <button
        type="button"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-lg text-left font-semibold md:min-h-9"
        data-testid="draft-name"
        onClick={() => {
          setEditing(true)
        }}
      >
        <span className="sr-only">
          {intl.formatMessage({ id: 'drafts.rename' })}
          {colon}
        </span>
        <span className="truncate">{name}</span>
        <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
      </button>
    )
  }
  return (
    <input
      /* Opened by pressing the name: the caret belongs in it. */
      ref={(input) => {
        input?.focus()
      }}
      type="text"
      aria-label={intl.formatMessage({ id: 'drafts.name' })}
      defaultValue={draft.name ?? ''}
      placeholder={name}
      maxLength={40}
      data-testid="draft-name-input"
      className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2 text-base md:min-h-9"
      onBlur={(event) => {
        setEditing(false)
        void renameTeamDraft({ draftId: draft.id, name: event.target.value })
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
        if (event.key !== 'Escape') return
        event.currentTarget.value = draft.name ?? ''
        event.currentTarget.blur()
      }}
    />
  )
}
