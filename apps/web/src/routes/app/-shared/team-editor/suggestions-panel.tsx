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
import { useMemo, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/cn'
import { useFormat } from '@/lib/format'
import { space } from '@/lib/punctuation'
import { BalanceTable, TeamAverages } from '../team-board/balance-table'
import { moved, painted, type Edit } from '../team-board/team-actions'
import { nameOf, type Squad } from '../use-squad'
import {
  groupOf,
  needsLook,
  suggestionsFor,
  type Severity,
  type Suggestion,
  type SuggestionGroup,
} from './suggestions'
import { ToolbarButton, ToolbarSide } from './toolbar-panel'
import { useTeamName } from '@/lib/team-label'
import { TeamMark } from '@/lib/team-mark'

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
  { group: 'positions', heading: 'teams.tips.positions', none: 'teams.tips.positions.none' },
  { group: 'colours', heading: 'teams.tips.colours', none: 'teams.tips.colours.none' },
  { group: 'teams', heading: 'teams.tips.teams', none: 'teams.tips.teams.none' },
]

export type Tips = {
  teams: BoardTeam[]
  squad: Squad
  bonds: Bonds
  /** Ties and who knows whom are for organizers only. */
  ties: boolean
  onEdit: ((edit: Edit) => void) | undefined
}

/** It opens beside the board, so the board stays in reach while the tables change. */
export function SuggestionsPanel({ teams, squad, bonds, ties, onEdit }: Tips) {
  const intl = useIntl()
  const list = useMemo(
    () => suggestionsFor({ teams, squad, bonds, ties }),
    [teams, squad, bonds, ties],
  )
  const label = intl.formatMessage({ id: 'teams.tips' })
  const count = list.filter(needsLook).length
  const worst = list[0]?.severity ?? 'ok'
  return (
    <ToolbarSide
      sideKey="board-tips"
      testId="teams-tips"
      content={{
        value: { teams, squad, bonds, ties, onEdit },
        title: () => label,
        body: (tips: Tips) =>
          tips.teams.length === 0 ? (
            <EmptyState title={intl.formatMessage({ id: 'teams.none' })} />
          ) : (
            <TipsBody {...tips} />
          ),
      }}
      trigger={
        teams.length === 0 ? null : (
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
          />
        )
      }
    />
  )
}

function TipsBody({ teams, squad, bonds, ties, onEdit }: Tips) {
  const format = useFormat()
  const list = useMemo(
    () => suggestionsFor({ teams, squad, bonds, ties }),
    [teams, squad, bonds, ties],
  )
  const balance = list.find((item) => item.kind === 'balance')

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
                    {items.map((item, index) => (
                      <TipItem
                        key={`${item.kind}-${String(index)}`}
                        item={item}
                        teams={teams}
                        squad={squad}
                        onEdit={onEdit}
                      />
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
      </div>
    </div>
  )
}

/** One suggestion, said in words, with the fix it offers when there is one. */
export function TipItem({
  item,
  teams,
  squad,
  onEdit,
}: {
  item: Suggestion
  teams: BoardTeam[]
  squad: Squad
  onEdit: ((edit: Edit) => void) | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const look = looks[item.severity]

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
      case 'position':
        return (
          <FormattedMessage
            id={item.fit === 'never' ? 'teams.tips.position.never' : 'teams.tips.position.off'}
            values={{
              team: teamName(item.team),
              count: item.people.length,
              people: names(
                item.people.map((person) =>
                  intl.formatMessage(
                    {
                      id:
                        person.main === undefined
                          ? 'teams.tips.position.person'
                          : 'teams.tips.position.person.main',
                    },
                    {
                      name: nameOf(squad, person.playerId),
                      position: intl.formatMessage({ id: `position.${person.position}` }),
                      main: intl.formatMessage({ id: `position.${person.main ?? 'none'}` }),
                    },
                  ),
                ),
              ),
            }}
          />
        )
      case 'twice':
        return (
          <FormattedMessage
            id="teams.tips.twice"
            values={{
              name: nameOf(squad, item.playerId),
              count: item.teams.length,
              teams: names(item.teams.map((team) => teamName(team))),
            }}
          />
        )
    }
  }

  /* Taking them out of one team leaves them in the others: the way back is sharing them again. */
  function leaveActions(item: Extract<Suggestion, { kind: 'twice' }>, edit: (edit: Edit) => void) {
    return (
      <div className="flex flex-wrap gap-2">
        {item.teams.map((team) => (
          <Button
            key={team.id}
            variant="secondary"
            size="sm"
            data-testid={`tip-leave-${team.id}-${item.playerId}`}
            onClick={() => {
              const change = moved(
                teams,
                squad,
                { playerId: item.playerId, teamId: team.id },
                { kind: 'waiting' },
              )
              if (change) edit(change)
            }}
          >
            <FormattedMessage id="teams.tips.twice.leave" values={{ team: teamName(team) }} />
          </Button>
        ))}
      </div>
    )
  }

  function action(item: Suggestion): ReactNode {
    if (item.kind === 'twice' && onEdit) return leaveActions(item, onEdit)
    if (item.kind !== 'colours' || !onEdit || item.swap === undefined) return null
    const swap = item.swap
    const colours = swap.kind === 'shirt' ? swap.colours : paletteColours(swap.entry)
    return (
      <Button
        variant="secondary"
        size="sm"
        data-testid={`tip-swap-${item.b.id}`}
        onClick={() => {
          const edit = painted(teams, item.b, colours)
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
    <li className="flex flex-col items-start gap-2 text-sm" data-testid={`tip-${item.kind}`}>
      <p className="flex items-start gap-2">
        <look.icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', look.text)} />
        <span>{text(item)}</span>
      </p>
      {action(item)}
    </li>
  )
}

/** A count that differs from the most common one is marked. */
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
            <TeamMark team={team} name={teamName(team)} size="sm" />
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
