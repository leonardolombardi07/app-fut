import { type CompetitionId, type PoolId, type SessionId } from '@repo/domain'
import {
  ChevronRight,
  CircleDollarSign,
  List,
  Plus,
  Trophy,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { SoccerBall } from '@/components/icons/soccer-ball'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { type Scope } from '../../../../-shared/ledger/filters'
import { Pending } from '../../../../-shared/ledger/pending'

/** A pelada, championship or rateio in the list, with what it cost. */
export type ScopeChoice<Id> = {
  id: Id
  label: string
  spent: number
  /** What is still missing there; absent when nothing was due or the viewer may not see it. */
  pending: number | undefined
}

/** How many peladas show before "ver todas". */
const sessionsShown = 6

type Section = 'sessions' | 'competitions' | 'pools'

function same(a: Scope, b: Scope): boolean {
  if (a.kind === 'all' || a.kind === 'home') return a.kind === b.kind
  return a.kind === b.kind && 'id' in b && a.id === b.id
}

/** Which sections are folded, remembered per browser. */
function useFolded(section: Section): [boolean, () => void] {
  const key = `caixa:views:${section}`
  const [folded, setFolded] = useState(
    () => typeof window !== 'undefined' && window.localStorage.getItem(key) === 'folded',
  )
  return [
    folded,
    () => {
      setFolded(!folded)
      window.localStorage.setItem(key, folded ? 'open' : 'folded')
    },
  ]
}

/** One view as a line of the list. Marked when it is the one shown. */
function ViewButton({
  active,
  onClick,
  icon: Icon,
  label,
  detail,
  pending,
  testId,
}: {
  active: boolean
  onClick: () => void
  icon: LucideIcon
  label: string
  detail?: string | undefined
  /** What is still missing there, beside the detail. */
  pending?: number | undefined
  testId: string
}) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      data-testid={testId}
      className={cn(
        'flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm md:min-h-10',
        active ? 'bg-surface-muted font-semibold text-text' : 'text-text hover:bg-surface-muted',
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
      <span className="flex min-w-0 flex-1 flex-col py-1">
        <span className="truncate">{label}</span>
        {detail === undefined && pending === undefined ? null : (
          <span className="truncate text-xs font-normal text-text-muted tabular-nums">
            {detail}
            {detail !== undefined && pending !== undefined ? dot : null}
            {pending === undefined ? null : <Pending amount={pending} />}
          </span>
        )}
      </span>
    </button>
  )
}

/** A foldable part of the list: Peladas, Campeonatos, Rateios. */
function Group({
  section,
  title,
  count,
  action,
  children,
}: {
  section: Section
  title: string
  count: number
  action?: ReactNode
  children: ReactNode
}) {
  const [folded, toggle] = useFolded(section)
  const id = `caixa-views-${section}`
  return (
    <div className="mt-2 flex flex-col gap-0.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-expanded={!folded}
          aria-controls={id}
          onClick={toggle}
          data-testid={`views-${section}`}
          className="flex min-h-9 flex-1 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold tracking-wide text-text-muted uppercase hover:bg-surface-muted"
        >
          <ChevronRight
            aria-hidden="true"
            className={cn('size-4 transition-transform', !folded && 'rotate-90')}
          />
          <span className="flex-1 text-left">{title}</span>
          <span className="tabular-nums">{count}</span>
        </button>
        {action}
      </div>
      {folded ? null : (
        <div id={id} className="flex flex-col gap-0.5">
          {children}
        </div>
      )}
    </div>
  )
}

/**
 * Where to look, as Splitwise's left column: the summary and everything, then
 * the peladas, championships and rateios, each a section that folds away.
 * The icons are the app's own, so a pelada looks like a pelada everywhere.
 */
export function ViewsPanel({
  scope,
  onScope,
  sessions,
  competitions,
  pools,
  onNewPool,
}: {
  scope: Scope
  onScope: (scope: Scope) => void
  sessions: readonly ScopeChoice<SessionId>[]
  competitions: readonly ScopeChoice<CompetitionId>[]
  pools: readonly ScopeChoice<PoolId>[]
  /** Absent when the viewer may not create a rateio. */
  onNewPool: (() => void) | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const [allSessions, setAllSessions] = useState(false)
  const shown = allSessions ? sessions : sessions.slice(0, sessionsShown)
  /* Championships pile up over the years too: the latest few, and the one open if it is older. */
  const [allCompetitions, setAllCompetitions] = useState(false)
  const shownCompetitions = allCompetitions
    ? competitions
    : competitions.filter(
        (competition, index) =>
          index < sessionsShown || same(scope, { kind: 'competition', id: competition.id }),
      )
  function spent(amount: number): string | undefined {
    return amount > 0 ? format.money(amount) : undefined
  }

  return (
    <nav
      aria-label={intl.formatMessage({ id: 'ledger.views' })}
      className="flex flex-col gap-0.5"
      data-testid="ledger-views"
    >
      <ViewButton
        active={scope.kind === 'home'}
        onClick={() => {
          onScope({ kind: 'home' })
        }}
        icon={CircleDollarSign}
        label={intl.formatMessage({ id: 'ledger.view.home' })}
        testId="scope-home"
      />
      <ViewButton
        active={scope.kind === 'all'}
        onClick={() => {
          onScope({ kind: 'all' })
        }}
        icon={List}
        label={intl.formatMessage({ id: 'ledger.filter.all' })}
        testId="scope-all"
      />

      <Group
        section="pools"
        title={intl.formatMessage({ id: 'ledger.pools' })}
        count={pools.length}
        {...(onNewPool === undefined
          ? {}
          : {
              action: (
                <IconButton
                  label={intl.formatMessage({ id: 'ledger.pool.new' })}
                  onClick={onNewPool}
                  className="size-9"
                  data-testid="pool-new"
                >
                  <Plus aria-hidden="true" className="size-4" />
                </IconButton>
              ),
            })}
      >
        {pools.length === 0 ? (
          <p className="px-3 py-1 text-xs text-text-muted">
            <FormattedMessage id="ledger.pools.empty" />
          </p>
        ) : (
          pools.map((pool) => (
            <ViewButton
              key={pool.id}
              active={same(scope, { kind: 'pool', id: pool.id })}
              onClick={() => {
                onScope({ kind: 'pool', id: pool.id })
              }}
              icon={UsersRound}
              label={pool.label}
              detail={spent(pool.spent)}
              pending={pool.pending}
              testId={`scope-pool-${pool.id}`}
            />
          ))
        )}
      </Group>

      {/* Both groups are there in every group: one with nothing in it says so, like the pools. */}
      <Group
        section="sessions"
        title={intl.formatMessage({ id: 'ledger.filter.sessions' })}
        count={sessions.length}
      >
        {sessions.length === 0 ? (
          <p className="px-3 py-1 text-xs text-text-muted">
            <FormattedMessage id="ledger.filter.sessions.empty" />
          </p>
        ) : null}
        {shown.map((session) => (
          <ViewButton
            key={session.id}
            active={same(scope, { kind: 'session', id: session.id })}
            onClick={() => {
              onScope({ kind: 'session', id: session.id })
            }}
            icon={SoccerBall}
            label={session.label}
            detail={spent(session.spent)}
            pending={session.pending}
            testId={`scope-session-${session.id}`}
          />
        ))}
        {sessions.length > shown.length ? (
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={() => {
              setAllSessions(true)
            }}
          >
            <FormattedMessage id="ledger.filter.moreSessions" values={{ count: sessions.length }} />
          </Button>
        ) : null}
      </Group>

      <Group
        section="competitions"
        title={intl.formatMessage({ id: 'ledger.filter.competitions' })}
        count={competitions.length}
      >
        {competitions.length === 0 ? (
          <p className="px-3 py-1 text-xs text-text-muted">
            <FormattedMessage id="ledger.filter.competitions.empty" />
          </p>
        ) : null}
        {shownCompetitions.map((competition) => (
          <ViewButton
            key={competition.id}
            active={same(scope, { kind: 'competition', id: competition.id })}
            onClick={() => {
              onScope({ kind: 'competition', id: competition.id })
            }}
            icon={Trophy}
            label={competition.label}
            detail={spent(competition.spent)}
            pending={competition.pending}
            testId={`scope-competition-${competition.id}`}
          />
        ))}
        {competitions.length > shownCompetitions.length ? (
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={() => {
              setAllCompetitions(true)
            }}
          >
            <FormattedMessage
              id="ledger.filter.moreCompetitions"
              values={{ count: competitions.length }}
            />
          </Button>
        ) : null}
      </Group>
    </nav>
  )
}
