import {
  checkDraft,
  maxTeamDrafts,
  sameBoard,
  draftForDay,
  type BoardTeam,
  type TeamDraft,
  type TeamDraftContext,
  type TeamDraftId,
} from '@repo/domain'
import { Copy, Ellipsis, Trash2 } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Sheet } from '@/components/ui/sheet'
import { createTeamDraft, removeTeamDraft, useNow } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { PlayerAvatar } from '../../player-avatar'
import { type Squad } from '../../use-squad'
import { ago, draftName, draftWords } from './draft-words'

/**
 * A place's drafts of teams, a day's or a championship's (design/
 * day-teams.md section 7): a bottom sheet on a phone, a sidebar from tablet
 * width up. A row opens its draft; the footer starts a new one, from the
 * place's teams when there are any.
 */
export function DraftsSheet({
  open,
  onOpenChange,
  context,
  drafts,
  dayTeams,
  blockedBy,
  squad,
  openId,
  onOpen,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  context: TeamDraftContext
  drafts: readonly TeamDraft[]
  /** The place's teams as stored: what a new draft may start from. */
  dayTeams: readonly BoardTeam[]
  /** Whether a draft's teams could not become the place's (`DraftUse`). */
  blockedBy: (teams: readonly BoardTeam[]) => string | undefined
  squad: Squad
  /** The draft on screen, if one is. */
  openId: string | undefined
  /** Puts a draft on screen in place of the board. */
  onOpen: (draftId: TeamDraftId) => void
}) {
  const intl = useIntl()
  const full = drafts.length >= maxTeamDrafts
  const words = draftWords(context)

  function start(teams: readonly BoardTeam[], name?: string): void {
    const draftId = createTeamDraft({
      context,
      teams,
      ...(name === undefined ? {} : { name }),
    })
    if (draftId !== undefined) onOpen(draftId)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'drafts.title' })}
      help={intl.formatMessage({ id: words.help })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="drafts-sheet"
      footer={
        full ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id={words.full} values={{ count: drafts.length }} />
          </p>
        ) : dayTeams.length > 0 ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row-reverse">
            <Button
              fullWidth
              data-testid="drafts-new-copy"
              onClick={() => {
                start(dayTeams)
              }}
            >
              <FormattedMessage id="drafts.new.copy" />
            </Button>
            <Button
              variant="secondary"
              fullWidth
              data-testid="drafts-new-blank"
              onClick={() => {
                start([])
              }}
            >
              <FormattedMessage id="drafts.new.blank" />
            </Button>
          </div>
        ) : (
          <Button
            fullWidth
            data-testid="drafts-new-blank"
            onClick={() => {
              start([])
            }}
          >
            <FormattedMessage id="drafts.new" />
          </Button>
        )
      }
    >
      {drafts.length === 0 ? (
        <div className="pb-4">
          <EmptyState
            title={intl.formatMessage({ id: 'drafts.empty' })}
            description={intl.formatMessage({ id: words.emptyHint })}
          />
        </div>
      ) : (
        <ul className="flex flex-col gap-2 pb-4">
          {drafts.map((draft) => (
            <DraftRow
              key={draft.id}
              draft={draft}
              dayTeams={dayTeams}
              blockedBy={blockedBy}
              words={words}
              squad={squad}
              current={draft.id === openId}
              onOpen={() => {
                onOpen(draft.id)
              }}
              onDuplicate={
                full
                  ? undefined
                  : () => {
                      start(
                        draft.teams,
                        intl
                          .formatMessage({ id: 'drafts.copyOf' }, { name: draftName(intl, draft) })
                          .slice(0, 40),
                      )
                    }
              }
            />
          ))}
        </ul>
      )}
    </Sheet>
  )
}

function DraftRow({
  draft,
  dayTeams,
  blockedBy,
  words,
  squad,
  current,
  onOpen,
  onDuplicate,
}: {
  draft: TeamDraft
  dayTeams: readonly BoardTeam[]
  blockedBy: (teams: readonly BoardTeam[]) => string | undefined
  words: ReturnType<typeof draftWords>
  squad: Squad
  current: boolean
  onOpen: () => void
  /** Absent: the day keeps as many drafts as it may. */
  onDuplicate: (() => void) | undefined
}) {
  const intl = useIntl()
  const now = useNow()
  const name = draftName(intl, draft)
  const author = squad.byId.get(draft.createdBy)
  const check = checkDraft(draft.teams, squad.poolIds)
  const when = ago(intl, draft.createdAt, now)
  const blocked =
    draft.teams.length > 0 && blockedBy(draftForDay(draft.teams, check.gone)) !== undefined
  const madeBy =
    author === undefined
      ? when
      : [intl.formatMessage({ id: 'drafts.by' }, { name: author.name }), when].join(dot)
  return (
    <li
      className={
        current
          ? 'flex items-center gap-1 rounded-2xl border-2 border-text pr-1'
          : 'flex items-center gap-1 rounded-2xl border border-border pr-1'
      }
      data-testid={`draft-row-${draft.id}`}
    >
      <button
        type="button"
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 text-left hover:bg-surface-muted"
        aria-current={current ? 'true' : undefined}
        onClick={onOpen}
      >
        {author === undefined ? null : (
          <PlayerAvatar player={author.player} size="sm" zoomable={false} />
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-semibold">{name}</span>
          <span className="truncate text-sm text-text-muted">{madeBy}</span>
          <span className="text-sm text-text-muted">
            <FormattedMessage
              id="drafts.size"
              values={{ teams: draft.teams.length, players: check.placed }}
            />
          </span>
          {/* What is off about it now: said here, before it is opened or used. */}
          <span className="flex flex-wrap gap-1 empty:hidden">
            {check.gone.length > 0 ? (
              <Badge tone="warning">
                <FormattedMessage id={words.gone} values={{ count: check.gone.length }} />
              </Badge>
            ) : null}
            {check.unplaced.length > 0 && draft.teams.length > 0 ? (
              <Badge>
                <FormattedMessage id={words.unplaced} values={{ count: check.unplaced.length }} />
              </Badge>
            ) : null}
            {blocked ? (
              <Badge tone="warning">
                <FormattedMessage id="drafts.blocked" />
              </Badge>
            ) : null}
            {draft.teams.length > 0 && sameBoard(draft.teams, dayTeams) ? (
              <Badge tone="positive">
                <FormattedMessage id="drafts.current" />
              </Badge>
            ) : null}
          </span>
        </span>
      </button>
      <Menu
        trigger={
          <IconButton
            label={intl.formatMessage({ id: 'drafts.options' }, { name })}
            data-testid={`draft-menu-${draft.id}`}
          >
            <Ellipsis aria-hidden="true" className="size-5" />
          </IconButton>
        }
      >
        <MenuItem
          icon={<Copy />}
          disabled={onDuplicate === undefined}
          onSelect={() => {
            onDuplicate?.()
          }}
        >
          <FormattedMessage id="drafts.duplicate" />
        </MenuItem>
        <MenuItem
          tone="danger"
          icon={<Trash2 />}
          testId={`draft-delete-${draft.id}`}
          onSelect={() => {
            void removeTeamDraft({
              draftId: draft.id,
              removed: { id: 'removed.draft', values: { name } },
            })
          }}
        >
          <FormattedMessage id="drafts.delete" />
        </MenuItem>
      </Menu>
    </li>
  )
}
