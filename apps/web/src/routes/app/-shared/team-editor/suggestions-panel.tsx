import { paletteColours, squadOf, type BoardTeam, type Bonds } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  CircleAlert,
  CircleCheck,
  Info,
  Lightbulb,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { useOpenSide } from '../player-peek'
import { SideView } from '../side-view'
import { BalanceTable, TeamAverages } from '../team-board/balance-table'
import { painted, type Edit } from '../team-board/team-actions'
import { nameOf, type Squad } from '../use-squad'
import {
  groupOf,
  needsLook,
  suggestionsFor,
  type Severity,
  type Suggestion,
  type SuggestionGroup,
} from './suggestions'
import { ToolbarButton, ToolbarPanel } from './toolbar-panel'
import { useTeamName } from '@/lib/team-label'

const looks: Record<Severity, { icon: LucideIcon; text: string; tone: BadgeTone }> = {
  danger: { icon: CircleAlert, text: 'text-danger', tone: 'danger' },
  warning: { icon: TriangleAlert, text: 'text-warning', tone: 'warning' },
  info: { icon: Info, text: 'text-text-muted', tone: 'neutral' },
  ok: { icon: CircleCheck, text: 'text-positive', tone: 'positive' },
}

const balanceLabels: Record<Severity, MessageKey> = {
  ok: 'teams.balance.good',
  info: 'teams.balance.good',
  warning: 'teams.balance.fair',
  danger: 'teams.balance.poor',
}

const groups: readonly { group: SuggestionGroup; heading: MessageKey; none: MessageKey }[] = [
  { group: 'affinity', heading: 'teams.tips.affinity', none: 'teams.tips.affinity.none' },
  { group: 'colours', heading: 'teams.tips.colours', none: 'teams.tips.colours.none' },
  { group: 'teams', heading: 'teams.tips.teams', none: 'teams.tips.teams.none' },
]

type Tips = {
  teams: BoardTeam[]
  squad: Squad
  bonds: Bonds
  /** Ties and who knows whom are for organizers only. */
  ties: boolean
  onEdit: ((edit: Edit) => void) | undefined
}

/*
 * The panel is drawn by the shell, above the board, and keeps what it was
 * opened with: the board's teams (a suggestion not stored yet among them)
 * reach it through this store, so it always shows the board as it is now and
 * an edit made from it starts from the teams on screen, never a stale copy.
 */
type TipsStore = {
  get: () => Tips
  set: (tips: Tips) => void
  subscribe: (listener: () => void) => () => void
}

function tipsStore(first: Tips): TipsStore {
  let current = first
  const listeners = new Set<() => void>()
  return {
    get() {
      return current
    },
    set(tips) {
      current = tips
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return function unsubscribe() {
        listeners.delete(listener)
      }
    },
  }
}

/**
 * What could be better about the teams, behind one button: balance, who
 * should or should not play together, shirts too alike to tell apart. The
 * button counts what needs a look and takes the colour of the worst, so the
 * state reads at a glance. It opens beside the board, in a column that can
 * be widened or opened to the whole screen (a sheet on a phone): the tables
 * need the room, and the board stays in reach while they change.
 */
export function SuggestionsPanel({ teams, squad, bonds, ties, onEdit }: Tips) {
  const intl = useIntl()
  const openSide = useOpenSide()
  const tips = useMemo(
    () => ({ teams, squad, bonds, ties, onEdit }),
    [teams, squad, bonds, ties, onEdit],
  )
  const [store] = useState(() => tipsStore(tips))
  useEffect(() => {
    store.set(tips)
  }, [store, tips])
  const list = useMemo(
    () => suggestionsFor({ teams, squad, bonds, ties }),
    [teams, squad, bonds, ties],
  )
  if (teams.length === 0) return null
  const count = list.filter(needsLook).length
  const worst = list[0]?.severity ?? 'ok'
  const label = intl.formatMessage({ id: 'teams.tips' })
  const button = (
    <ToolbarButton
      label={label}
      testId="teams-tips-open"
      icon={<Lightbulb aria-hidden="true" className="size-5" />}
      count={count}
      countText={intl.formatMessage({ id: 'teams.tips.count' }, { count })}
      tone={worst === 'danger' ? 'danger' : 'warning'}
      mark={
        worst === 'ok' ? (
          <CircleCheck
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-surface text-positive"
          />
        ) : undefined
      }
      {...(openSide === undefined
        ? {}
        : {
            onClick() {
              openSide('board-tips', (close) => <TipsSide store={store} onClose={close} />)
            },
          })}
    />
  )
  /* Outside the signed-in shell there is no column to open: a panel at the button. */
  if (openSide === undefined) {
    return (
      <ToolbarPanel title={label} testId="teams-tips" trigger={button}>
        <TipsBody {...tips} />
      </ToolbarPanel>
    )
  }
  return button
}

function TipsSide({ store, onClose }: { store: TipsStore; onClose: () => void }) {
  const intl = useIntl()
  const tips = useSyncExternalStore(store.subscribe, store.get, store.get)
  return (
    <SideView
      title={intl.formatMessage({ id: 'teams.tips' })}
      onClose={onClose}
      testId="teams-tips"
      column
    >
      {tips.teams.length === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'teams.none' })} />
      ) : (
        <TipsBody {...tips} />
      )}
    </SideView>
  )
}

/**
 * Laid out by the width it gets: one column in a narrow panel or a sheet,
 * the balance beside the lists once the panel is widened or fills the screen.
 */
function TipsBody({ teams, squad, bonds, ties, onEdit }: Tips) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const list = useMemo(
    () => suggestionsFor({ teams, squad, bonds, ties }),
    [teams, squad, bonds, ties],
  )
  const balance = list.find((item) => item.kind === 'balance')

  function names(ids: readonly string[]): string {
    return intl.formatList(ids, { type: 'conjunction' })
  }

  function text(item: Suggestion): ReactNode {
    switch (item.kind) {
      case 'balance':
        return null
      case 'apart':
        return (
          <FormattedMessage
            id="teams.tips.apart"
            values={{
              a: nameOf(squad, item.a),
              b: nameOf(squad, item.b),
              team: teamName(item.team),
            }}
          />
        )
      case 'alone':
        return (
          <FormattedMessage
            id="teams.tips.alone"
            values={{
              names: names(item.ids.map((id) => nameOf(squad, id))),
              count: item.ids.length,
              team: teamName(item.team),
            }}
          />
        )
      case 'friends':
        return (
          <FormattedMessage
            id="teams.tips.friends"
            values={{
              count: item.pairs.length,
              pairs: names(
                item.pairs
                  .slice(0, 3)
                  .map(([a, b]) =>
                    intl.formatMessage(
                      { id: 'teams.tips.pair' },
                      { a: nameOf(squad, a), b: nameOf(squad, b) },
                    ),
                  ),
              ),
            }}
          />
        )
      case 'colours':
        return (
          <FormattedMessage
            id={
              item.severity === 'warning' ? 'teams.tips.colours.clash' : 'teams.tips.colours.near'
            }
            values={{ a: teamName(item.a), b: teamName(item.b) }}
          />
        )
      case 'size':
        return (
          <FormattedMessage
            id="teams.tips.size"
            values={{
              most: teamName(item.most),
              least: teamName(item.least),
              more: item.more,
              fewer: item.fewer,
            }}
          />
        )
      case 'keeper':
        return (
          <FormattedMessage
            id="teams.tips.keeper"
            values={{
              teams: names(item.teams.map((team) => teamName(team))),
              count: item.teams.length,
            }}
          />
        )
      case 'unknown':
        return <FormattedMessage id="teams.tips.unknown" values={{ count: item.count }} />
    }
  }

  function action(item: Suggestion): ReactNode {
    if (item.kind !== 'colours' || !onEdit || item.swap === undefined) return null
    const swap = item.swap
    const colours = swap.kind === 'shirt' ? swap.colours : paletteColours(swap.entry)
    return (
      <Button
        variant="secondary"
        size="sm"
        data-testid={`tip-swap-${item.b.id}`}
        onClick={() => {
          const edit = painted(teamName, teams, item.b, colours)
          if (edit) onEdit(edit)
        }}
      >
        {swap.kind === 'shirt' ? (
          <FormattedMessage
            id="teams.tips.colours.shirt"
            values={{ team: teamName(item.b), number: swap.index + 1 }}
          />
        ) : (
          <FormattedMessage
            id="teams.tips.colours.swap"
            values={{
              team: teamName(item.b),
              colour: intl.formatMessage({ id: `colour.${swap.entry.name}` }),
            }}
          />
        )}
      </Button>
    )
  }

  return (
    <div className="grid grid-cols-1 items-start gap-x-8 gap-y-4 @3xl:grid-cols-2">
      {balance ? (
        <section className="flex min-w-0 flex-col gap-2" data-testid="tips-balance">
          <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <span role="status">
              <FormattedMessage
                id="teams.balance"
                values={{ spread: format.average(balance.spread) }}
              />
            </span>
            <Badge tone={looks[balance.severity].tone}>
              <FormattedMessage id={balanceLabels[balance.severity]} />
            </Badge>
          </h3>
          <h4 className="sr-only">
            <FormattedMessage id="teams.averages" />
          </h4>
          <TeamAverages teams={teams} squad={squad} />
          <h4 className="mt-2 text-xs text-text-muted">
            <FormattedMessage id="teams.compare" />
          </h4>
          <BalanceTable teams={teams} squad={squad} />
        </section>
      ) : null}
      <div className="flex min-w-0 flex-col gap-4">
        {groups
          .filter(({ group }) => ties || group !== 'affinity')
          .map(({ group, heading, none }) => {
            const items = list.filter((item) => groupOf[item.kind] === group)
            return (
              <section
                key={group}
                className="flex flex-col gap-2 border-t border-border pt-3 @3xl:first:border-t-0 @3xl:first:pt-0"
              >
                <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
                  <FormattedMessage id={heading} />
                </h3>
                {group === 'teams' ? <Headcounts teams={teams} /> : null}
                {items.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-text-muted">
                    <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-positive" />
                    <FormattedMessage id={none} />
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {items.map((item, index) => {
                      const look = looks[item.severity]
                      return (
                        <li
                          key={`${item.kind}-${String(index)}`}
                          className="flex flex-col items-start gap-2 text-sm"
                          data-testid={`tip-${item.kind}`}
                        >
                          <p className="flex items-start gap-2">
                            <look.icon
                              aria-hidden="true"
                              className={cn('mt-0.5 size-4 shrink-0', look.text)}
                            />
                            <span>{text(item)}</span>
                          </p>
                          {action(item)}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
      </div>
    </div>
  )
}

/**
 * How many players each team has, always in sight: a count that differs from
 * the most common one is marked, so an uneven team reads at a glance.
 */
function Headcounts({ teams }: { teams: readonly BoardTeam[] }) {
  const teamName = useTeamName()
  const counts = teams.map((team) => ({ team, count: squadOf(team.lineup).length }))
  const tally = new Map<number, number>()
  for (const { count } of counts) tally.set(count, (tally.get(count) ?? 0) + 1)
  /* The count most teams share; on a tie, the larger one, so the short team is marked. */
  const usual = [...tally].reduce<[number, number] | undefined>(
    (best, entry) =>
      best === undefined || entry[1] > best[1] || (entry[1] === best[1] && entry[0] > best[0])
        ? entry
        : best,
    undefined,
  )?.[0]
  return (
    <ul className="flex flex-wrap gap-1.5" data-testid="tips-headcounts">
      {counts.map(({ team, count }) => {
        const uneven = count !== usual
        return (
          <li
            key={team.id}
            data-uneven={uneven || undefined}
            className={cn(
              'inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1 text-sm',
              uneven ? 'border-warning' : 'border-border',
            )}
          >
            <TeamBadge
              colours={team.colours}
              picture={teamPicture(team)}
              name={teamName(team)}
              size="sm"
            />
            <span className="truncate">
              <FormattedMessage
                id="teams.tips.headcount"
                values={{ team: teamName(team), count }}
              />
            </span>
            {uneven ? (
              <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0 text-warning" />
            ) : null}
            {uneven ? (
              <span className="sr-only">
                {space}
                <FormattedMessage id="teams.tips.headcount.uneven" />
              </span>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
