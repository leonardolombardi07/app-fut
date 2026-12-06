import {
  checkDraft,
  maxTeamDrafts,
  sameBoard,
  type BoardTeam,
  type SessionId,
  type TeamDraft,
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
import { PlayerAvatar } from '../../../../../-shared/player-avatar'
import { type Squad } from '../../../../../-shared/use-squad'
import { ago, draftName } from './draft-words'

/**
 * The day's drafts of teams (design/day-teams.md section 7): a bottom sheet
 * on a phone, a sidebar from tablet width up. A row opens its draft; the
 * footer starts a new one, from the teams of the day when there are any.
 */
export function DraftsSheet({
  open,
  onOpenChange,
  sessionId,
  drafts,
  dayTeams,
  squad,
  openId,
  onOpen,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: SessionId
  drafts: readonly TeamDraft[]
  /** The teams of the day as stored: what a new draft may start from. */
  dayTeams: readonly BoardTeam[]
  squad: Squad
  /** The draft on screen, if one is. */
  openId: string | undefined
  /** Puts a draft on screen in place of the board. */
  onOpen: (draftId: TeamDraftId) => void
}) {
  const intl = useIntl()
  const full = drafts.length >= maxTeamDrafts

  function start(teams: readonly BoardTeam[], name?: string): void {
    const draftId = createTeamDraft({
      sessionId,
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
      help={intl.formatMessage({ id: 'drafts.help' })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="drafts-sheet"
      footer={
        full ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="drafts.full" values={{ count: drafts.length }} />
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
            description={intl.formatMessage({ id: 'drafts.empty.hint' })}
          />
        </div>
      ) : (
        <ul className="flex flex-col gap-2 pb-4">
          {drafts.map((draft) => (
            <DraftRow
              key={draft.id}
              draft={draft}
              dayTeams={dayTeams}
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
  squad,
  current,
  onOpen,
  onDuplicate,
}: {
  draft: TeamDraft
  dayTeams: readonly BoardTeam[]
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
                <FormattedMessage id="drafts.gone" values={{ count: check.gone.length }} />
              </Badge>
            ) : null}
            {check.unplaced.length > 0 && draft.teams.length > 0 ? (
              <Badge>
                <FormattedMessage id="drafts.unplaced" values={{ count: check.unplaced.length }} />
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
