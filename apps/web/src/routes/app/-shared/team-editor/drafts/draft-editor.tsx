import {
  draftForDay,
  maxTeamDrafts,
  sameBoard,
  type BoardTeam,
  type Bonds,
  type GroupId,
  type PlayerId,
  type TeamDraft,
  type TeamDraftContext,
  type TeamDraftId,
  type TeamSetup,
  type TeamSize,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Copy, Ellipsis, Pencil, Trash2, X } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import {
  createTeamDraft,
  editTeamDraft,
  removeTeamDraft,
  renameTeamDraft,
  useNow,
  type GroupInsights,
} from '@/lib/data'
import { colon, dot, space } from '@/lib/punctuation'
import { type BoardPlace } from '../../team-board/board-place'
import { type Edit } from '../../team-board/team-actions'
import { TeamNamesProvider } from '../../team-names'
import { type Squad } from '../../use-squad'
import { BoardEditor } from '../board-editor'
import { useBoardTeams } from '../use-board-teams'
import { ago, draftCheck, draftName, draftWords } from './draft-words'

/** How the teams of the place are numbered, as its own board numbers them. */
type NamesPlace = ComponentProps<typeof TeamNamesProvider>['place']

/** The place's own board, as a draft of it is drawn: what differs between a day and a championship. */
export type DraftBoard = {
  context: TeamDraftContext
  place: BoardPlace
  groupId: GroupId
  squad: Squad
  bonds: Bonds
  insights: GroupInsights
  playersPerTeam: TeamSize
  /**
   * Who stays on the place's teams though not among who waits: a
   * championship's rosters keep who left the group. Never counted as gone.
   */
  stays: ReadonlySet<PlayerId>
  /** Whether people on a team who can no longer play are pointed out, as on the place's board. */
  checksGone: boolean
  /** What "Começar em branco" starts from: nothing, or a championship's teams with nobody on them. */
  blank: readonly BoardTeam[]
  /** Whether a draft may hold a team the place does not have: a championship may stop taking teams. */
  mayAddTeams: boolean
  /** The ways a draft's teams may be made automatically. */
  setups: readonly TeamSetup[]
  /** How the teams are made where there is only one way, behind the generate sheet's "?". */
  generateAbout?: string | undefined
  ties: { view: boolean; edit: boolean }
  onParticipants: () => void
  emptyText: { title: MessageKey; hint: MessageKey }
  waitingOrderLabel?: MessageKey | undefined
  names: (teams: readonly BoardTeam[]) => NamesPlace
}

/** How a draft becomes the place's teams. */
export type DraftUse = {
  /** The place's teams as stored: what using a draft replaces. */
  current: readonly BoardTeam[]
  /**
   * Why these teams cannot become the place's, said where it is used.
   * `undefined`: they can.
   */
  blockedBy: (teams: readonly BoardTeam[]) => string | undefined
  /** What else the question before using these teams says (a match being played does not change). */
  notes: (teams: readonly BoardTeam[]) => string[]
  /** Stores the teams as the place's: `editTeams`, `editCompetitionTeams`. */
  apply: (teams: BoardTeam[]) => Promise<boolean>
}

/**
 * A draft of a place's teams (a pelada day's, a championship's) on the shared
 * board (`BoardEditor`), in place of the place's own board (design/
 * day-teams.md section 7): the same drag, tap and keyboard moves, stored in
 * the draft with `editTeamDraft` and never in the place's teams. A banner
 * above the toolbar says it is a draft, so nobody takes it for the real
 * teams; "Usar estes times" makes it them, through the command the owner
 * passes in `use`. What is about the real teams (the day strip, the marks of
 * who is playing, marking someone absent, adding people from a column, a
 * team's page, sharing) is left out.
 */
export function DraftEditor({
  draft,
  count,
  lead,
  onClose,
  onOpen,
  board: place,
  use: using,
}: {
  draft: TeamDraft
  /** How many drafts the place keeps, for whether one more fits. */
  count: number
  /** At the start of the board's toolbar: the way to the list of drafts. */
  lead: ReactNode
  /** Back to the place's teams: on leaving, after using it and after deleting it. */
  onClose: () => void
  /** Puts another draft on screen: the copy just made. */
  onOpen: (draftId: TeamDraftId) => void
  board: DraftBoard
  use: DraftUse
}) {
  const intl = useIntl()
  const now = useNow()
  const { context, squad, bonds, insights, setups } = place
  const words = draftWords(context)
  const [asking, setAsking] = useState(false)
  const [applying, setApplying] = useState(false)
  const board = useBoardTeams({ saved: draft.teams, squad, bonds, setups, suggest: false })
  const name = draftName(intl, draft)
  const author = squad.byId.get(draft.createdBy)
  const check = draftCheck(place, draft.teams)
  const after = draftForDay(draft.teams, check.gone)
  const blocked = draft.teams.length > 0 ? using.blockedBy(after) : undefined
  const current = using.current

  function commit(edit: Edit): Promise<boolean> {
    return editTeamDraft({
      draftId: draft.id,
      before: draft.teams,
      after: edit.teams,
      ...(edit.removed === undefined ? {} : { removed: edit.removed }),
    })
  }

  async function apply(): Promise<void> {
    setApplying(true)
    /* Compare-and-set against the place's teams as they are seen here. */
    const stored = await using.apply(after)
    setApplying(false)
    setAsking(false)
    if (stored) onClose()
  }

  function use(): void {
    /* Already the place's teams: there is nothing to change. */
    if (check.gone.length === 0 && sameBoard(draft.teams, current)) {
      onClose()
      return
    }
    /* Replacing teams, or leaving someone out, cannot be redone by hand: it asks first. */
    if (current.length > 0 || check.gone.length > 0) setAsking(true)
    else void apply()
  }

  const usable = draft.teams.length > 0 && blocked === undefined
  const meta = [
    ...(author === undefined
      ? []
      : [intl.formatMessage({ id: 'drafts.by' }, { name: author.name })]),
    ago(intl, draft.createdAt, now),
    ...(check.unplaced.length > 0 && draft.teams.length > 0
      ? [intl.formatMessage({ id: words.unplaced }, { count: check.unplaced.length })]
      : []),
  ].join(dot)

  const question = [
    ...(current.length > 0 ? [intl.formatMessage({ id: 'drafts.use.replace' })] : []),
    ...using.notes(after),
    ...(check.gone.length > 0
      ? [
          intl.formatMessage(
            { id: words.useGone },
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
      ? [intl.formatMessage({ id: words.useUnplaced }, { count: check.unplaced.length })]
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
          pending={applying}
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
                context,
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
      {/* Must be read before trying to use it: what keeps it from becoming the teams. */}
      {blocked === undefined ? null : (
        <p className="text-sm font-semibold text-warning" data-testid="draft-blocked">
          {blocked}
        </p>
      )}
    </div>
  )

  return (
    <TeamNamesProvider place={place.names(board.teams)}>
      <BoardEditor
        place={place.place}
        groupId={place.groupId}
        board={board}
        squad={squad}
        bonds={bonds}
        insights={insights}
        playersPerTeam={place.playersPerTeam}
        editable
        commit={commit}
        mayAddTeams={place.mayAddTeams}
        generates
        generateAbout={place.generateAbout}
        adding={undefined}
        onParticipants={place.onParticipants}
        ties={place.ties}
        checksGone={place.checksGone}
        emptyText={place.emptyText}
        waitingOrderLabel={place.waitingOrderLabel}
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
              pending={applying}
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
              pending={applying}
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
