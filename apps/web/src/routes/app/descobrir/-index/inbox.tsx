import {
  awaiting,
  displayName,
  evaluateEntry,
  fitsRole,
  initials,
  isPlayerCall,
  outsiderProfile,
  ruleForStanding,
  spotsLeft,
  type GroupId,
  type NetworkFacts,
  type OpenCall,
  type PlayerAvailability,
  PlayerId,
  type Standing,
} from '@repo/domain'
import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { inviteToCall } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot, unknownValue } from '@/lib/punctuation'
import { CompareIcon } from '../../-shared/compare-icon'
import { ApplicantActions, InviteButton } from '../../-shared/hiring/applicant-actions'
import { type CandidateFace } from '../../-shared/hiring/candidate-table'
import { OpenCallSheet } from '../../-shared/hiring/open-call-sheet'
import { shownPolicy } from '../../-shared/shown-policy'
import { type ManagedCall } from './player-details'
import { PostWhen } from './player-details'
import { CallWhere } from './call-where'
import { ago } from './words'
import { labelsOf, type Subject } from './world'

export type InboxCall = ManagedCall & { subject: Subject }

type Props = {
  calls: readonly InboxCall[]
  /** Who posted that they are free, as far as the pages loaded (`freePlayers`). */
  posts: readonly PlayerAvailability[]
  /** More posts to load, and how that goes. */
  /** `total`: everyone free, as the server counts them, however many pages are in. */
  free: { total: number; hasMore: boolean; loading: boolean; failed: boolean; more: () => void }
  cards: ReadonlyMap<PlayerId, NetworkFacts>
  players: ReadonlyMap<PlayerId, CandidateFace>
  standingOf: (groupId: GroupId, playerId: PlayerId) => Standing
  /** The group new calls are opened for. */
  groupId: GroupId | undefined
  now: string
  /** In order. */
  selected: readonly PlayerId[]
  onOpenPlayer: (playerId: PlayerId) => void
  onTogglePlayer: (playerId: PlayerId) => void
  onOpenCall: (callId: string) => void
}

export function Inbox(props: Props) {
  const intl = useIntl()
  const [opening, setOpening] = useState(false)
  const waiting = props.calls.reduce(
    (sum, { call }) => sum + call.applications.filter((row) => awaiting(row) === 'group').length,
    0,
  )

  return (
    <div className="@container flex flex-col gap-4 md:gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm text-text-muted" role="status">
          <FormattedMessage id="discover.inbox.summary" values={{ count: waiting }} />
        </p>
        {props.groupId === undefined ? null : (
          <Button
            data-testid="call-new"
            onClick={() => {
              setOpening(true)
            }}
          >
            <Plus aria-hidden="true" className="size-5" />
            <FormattedMessage id="discover.open.title" />
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 @5xl:grid-cols-2">
        <section className="flex flex-col gap-3" aria-labelledby="inbox-asked">
          <h2
            id="inbox-asked"
            className="text-sm font-semibold tracking-wide text-text-muted uppercase"
          >
            <FormattedMessage id="discover.applicants" />
          </h2>
          {props.calls.length === 0 ? (
            <EmptyState
              title={intl.formatMessage({ id: 'discover.inbox.empty.title' })}
              description={intl.formatMessage({ id: 'discover.inbox.empty.description' })}
            />
          ) : (
            props.calls.map((item) => <CallBlock key={item.call.id} item={item} {...props} />)
          )}
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="inbox-free">
          <h2
            id="inbox-free"
            className="text-sm font-semibold tracking-wide text-text-muted uppercase"
          >
            <FormattedMessage id="discover.free" values={{ count: props.free.total }} />
          </h2>
          {props.posts.length === 0 ? (
            <p className="text-sm text-text-muted">
              <FormattedMessage id="discover.free.empty" />
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {props.posts.map((post) => (
                <FreeRow key={post.id} post={post} {...props} />
              ))}
            </ul>
          )}
          <FreeMore {...props.free} />
        </section>
      </div>

      {opening && props.groupId !== undefined ? (
        <OpenCallSheet
          groupId={props.groupId}
          now={props.now}
          onClose={() => {
            setOpening(false)
          }}
        />
      ) : null}
    </div>
  )
}

/** The next page of who is free: asked for, loading, or failed with a retry. */
function FreeMore({ hasMore, loading, failed, more }: Omit<Props['free'], 'total'>) {
  if (failed) {
    return (
      <div
        className="flex flex-wrap items-center gap-3"
        role="alert"
        data-testid="free-more-failed"
      >
        <p className="text-sm text-text-muted">
          <FormattedMessage id="discover.free.more.failed" />
        </p>
        <Button variant="secondary" size="sm" data-testid="free-more-retry" onClick={more}>
          <FormattedMessage id="discover.more.retry" />
        </Button>
      </div>
    )
  }
  if (loading) {
    return (
      <p className="text-sm text-text-muted" role="status">
        <FormattedMessage id="discover.free.more.loading" />
      </p>
    )
  }
  return hasMore ? (
    <Button variant="secondary" data-testid="free-more" onClick={more}>
      <FormattedMessage id="discover.free.more" />
    </Button>
  ) : null
}

/** Who is waiting on the organizer first, then who was asked, then the answered. */
const waitingOrder = { group: 0, player: 1, none: 2 } as const

function waitingRank(application: { status: string }): number {
  return waitingOrder[awaiting(application) ?? 'none']
}

/** Module scope: React Compiler cannot yet lower `??` inside `||` in a component. */
function byWaiting(a: { status: string; at: string }, b: { status: string; at: string }): number {
  return waitingRank(a) - waitingRank(b) || b.at.localeCompare(a.at)
}

function CallBlock({ item, ...props }: Props & { item: InboxCall }) {
  const intl = useIntl()
  const { call, subject, title } = item
  const left = spotsLeft(call)
  const rows = [...call.applications].sort(byWaiting)
  return (
    <Card className="flex flex-col gap-3 p-0" data-testid={`inbox-${call.id}`}>
      <div className="flex items-start gap-3 px-4 pt-4">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            data-testid={`open-${call.id}`}
            onClick={() => {
              props.onOpenCall(call.id)
            }}
            className="text-left font-semibold underline-offset-4 hover:underline"
          >
            {title}
          </button>
          <p className="text-sm text-text-muted first-letter:uppercase">
            <CallWhere labels={labelsOf(subject)} />
          </p>
        </div>
        <Badge tone={left > 0 ? 'positive' : 'neutral'}>
          {left > 0 ? (
            <FormattedMessage
              id={call.kind === 'competitionEntry' ? 'discover.spots.teams' : 'discover.spots'}
              values={{ count: left }}
            />
          ) : (
            <FormattedMessage id="discover.filled.short" />
          )}
        </Badge>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-text-muted">
          <FormattedMessage id="discover.applicants.empty" />
        </p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {rows.map((row) => {
            const player = props.players.get(row.playerId)
            const card = props.cards.get(row.playerId)
            if (!player || !card) return null
            return (
              <PersonRow
                key={row.playerId}
                player={player}
                card={card}
                selected={props.selected.includes(player.id)}
                onOpen={props.onOpenPlayer}
                onToggle={props.onTogglePlayer}
                sub={
                  'teamName' in row ? (
                    <FormattedMessage id="discover.team.captain" values={{ team: row.teamName }} />
                  ) : undefined
                }
                meets={meets(call, card, props.standingOf(call.groupId, player.id))}
                when={ago(intl, row.at, props.now)}
              >
                <ApplicantActions call={call} playerId={player.id} />
              </PersonRow>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/** As far as the network knows them. */
function meets(call: OpenCall, card: NetworkFacts, standing: Standing): boolean {
  return evaluateEntry(
    ruleForStanding(shownPolicy(call.policy), standing),
    outsiderProfile(card, { vouched: false, hasDebt: false }),
  ).allowed
}

function FreeRow({ post, ...props }: Props & { post: PlayerAvailability }) {
  const intl = useIntl()
  /* Whose post: their Person, whose id the network's cards are keyed by. */
  const poster = PlayerId.parse(post.personId)
  const player = props.players.get(poster)
  const card = props.cards.get(poster)
  if (!player || !card) return null
  const open = props.calls.filter(
    ({ call }) =>
      isPlayerCall(call) &&
      call.status === 'open' &&
      fitsRole(post.role, call.role) &&
      !call.applications.some((row) => row.playerId === poster),
  )
  const asked = props.calls.filter(({ call }) =>
    call.applications.some((row) => row.playerId === poster),
  )
  return (
    <li>
      <Card className="p-0" data-testid={`free-${poster}`}>
        <ul>
          <PersonRow
            player={player}
            card={card}
            selected={props.selected.includes(player.id)}
            onOpen={props.onOpenPlayer}
            onToggle={props.onTogglePlayer}
            sub={
              <>
                <FormattedMessage id={`discover.post.role.${post.role}`} />
                {dot}
                <PostWhen post={post} />
              </>
            }
            when={ago(intl, post.postedAt, props.now)}
          >
            <InviteChoice
              open={open}
              asked={asked.length > 0}
              playerId={player.id}
              hasCalls={props.calls.length > 0}
            />
          </PersonRow>
        </ul>
        {post.note === undefined ? null : (
          <p className="px-4 pb-3 text-sm text-text-muted">{post.note}</p>
        )}
      </Card>
    </li>
  )
}

function InviteChoice({
  open,
  asked,
  playerId,
  hasCalls,
}: {
  open: readonly InboxCall[]
  asked: boolean
  playerId: PlayerId
  hasCalls: boolean
}) {
  const [first, second] = open
  if (first === undefined) {
    return asked ? (
      <Badge tone="neutral">
        <FormattedMessage id="discover.invite.asked" />
      </Badge>
    ) : (
      <span className="text-xs text-text-muted">
        <FormattedMessage id={hasCalls ? 'discover.invite.noFit' : 'discover.invite.noCall'} />
      </span>
    )
  }
  if (second === undefined) {
    return <InviteButton call={first.call} playerId={playerId} label={first.title} />
  }
  return (
    <Menu
      align="end"
      trigger={
        <Button variant="secondary" size="sm" data-testid={`invite-${playerId}`}>
          <FormattedMessage id="discover.invite" />
        </Button>
      }
    >
      {open.map(({ call, title }) => (
        <MenuItem
          key={call.id}
          testId={`invite-${call.id}-${playerId}`}
          onSelect={() => {
            void inviteToCall({ callId: call.id, playerId })
          }}
        >
          {title}
        </MenuItem>
      ))}
    </Menu>
  )
}

function PersonRow({
  player,
  card,
  selected,
  onOpen,
  onToggle,
  sub,
  meets: meetsPolicy,
  when,
  children,
}: {
  player: CandidateFace
  card: NetworkFacts
  selected: boolean
  onOpen: (playerId: PlayerId) => void
  onToggle: (playerId: PlayerId) => void
  sub?: ReactNode
  /** `undefined` where there is no policy to meet. */
  meets?: boolean
  when: string
  children: ReactNode
}) {
  const intl = useIntl()
  const format = useFormat()
  const name = displayName(player)
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3',
        selected && 'bg-surface-muted',
      )}
      data-testid={`person-${player.id}`}
    >
      <button
        type="button"
        onClick={() => {
          onOpen(player.id)
        }}
        className="flex min-h-11 min-w-0 flex-1 basis-56 items-center gap-3 text-left"
        data-testid={`person-open-${player.id}`}
      >
        <Avatar initials={initials(name)} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate font-semibold">{name}</span>
            {meetsPolicy === undefined ? null : (
              <Badge tone={meetsPolicy ? 'positive' : 'warning'}>
                <FormattedMessage id={meetsPolicy ? 'discover.meets' : 'discover.meetsNot'} />
              </Badge>
            )}
          </span>
          {sub === undefined ? null : (
            <span className="block truncate text-sm text-text-muted">{sub}</span>
          )}
          <span className="block truncate text-xs text-text-muted">
            <FormattedMessage id={`position.${card.position ?? 'none'}`} />
            {dot}
            <FormattedMessage id="discover.card.daysShort" values={{ count: card.days }} />
            {dot}
            <FormattedMessage
              id="discover.card.reliabilityShort"
              values={{
                value: card.reliability === null ? unknownValue : format.percent(card.reliability),
              }}
            />
            {dot}
            {when}
          </span>
        </span>
      </button>
      <div className="ml-auto flex max-w-full min-w-0 items-center gap-2">
        <IconButton
          label={intl.formatMessage(
            { id: selected ? 'discover.compare.remove' : 'discover.compare.add' },
            { name },
          )}
          aria-pressed={selected}
          data-testid={`compare-${player.id}`}
          className={cn(
            'border',
            selected ? 'border-action bg-action text-on-action' : 'border-border',
          )}
          onClick={() => {
            onToggle(player.id)
          }}
        >
          <CompareIcon className="size-5" />
        </IconButton>
        {children}
      </div>
    </li>
  )
}
