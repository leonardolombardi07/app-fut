import {
  AttributeGroup,
  attributesIn,
  changesByPlayer,
  displayName,
  fullName,
  historyOf,
  scoreAt,
  sharedPlaces,
  type AttributeChange,
  type AttributeKey,
  type GroupId,
  type Player,
  type SkillScore,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { FieldHelp } from '@/components/ui/field'
import { Menu, MenuRadioGroup, MenuRadioItem } from '@/components/ui/menu'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/cn'
import { coreSubject, useAttributeChanges, useMemberships, useNow, usePlayers } from '@/lib/data'
import { calendarDateIn, useClockZone } from '@/lib/local-time'
import { useFormat } from '@/lib/format'
import { needlesOf, normalize } from '@/lib/search'
import { ExpandingSearch } from '../../../../../-shared/data-table/expanding-search'
import { type GroupLook } from '../../../../../-shared/group-mark'
import { PlayerAvatar } from '../../../../../-shared/player-avatar'
import { PlayerLink } from '../../../../../-shared/player-peek'
import { Screen, Section } from '../../../../../-shared/screen'
import { ScoreChange } from '../../../../../-shared/skill/score-change'
import { periodOptions } from '../../../../../-shared/stats/period-options'
import {
  defaultPeriod,
  periodOf,
  samePeriod,
  searchOf,
  within,
  type Period,
} from '../../../../../-shared/stats/period'
import { StatsFilters } from '../../../../../-shared/stats/stats-filters'
import { type MovesSearch, type MovesSide } from './search'

/*
 * Who rose and who fell in a period: each number at the start of the period
 * (the snapshot before the first save in it) against the last save in it.
 * Two snapshots compared, never diffs added up (architecture.md 18,
 * "Attribute snapshots"). A number unknown at either end gives no row.
 */

type Placed = { move: Move; place: number }

type Move = {
  player: Player
  from: SkillScore
  to: SkillScore
  delta: number
  /** The last save in the period. */
  at: string
}

const keys: readonly AttributeKey[] = [
  'overall',
  ...AttributeGroup.options,
  ...AttributeGroup.options.flatMap((group) => attributesIn(group).map((detail) => detail.name)),
]

function keyOf(param: string | undefined): AttributeKey {
  return keys.find((key) => key === param) ?? 'overall'
}

function isGroup(key: AttributeKey): key is AttributeGroup {
  return AttributeGroup.safeParse(key).success
}

function keyLabel(key: AttributeKey): MessageKey {
  if (key === 'overall') return 'attribute.table.general'
  return isGroup(key) ? `attribute.group.${key}` : `attribute.${key}`
}

function movesOf(
  changes: readonly AttributeChange[],
  members: readonly Player[],
  key: AttributeKey,
  period: Period,
  today: Date,
  timeZone: string,
): { moves: Move[]; still: number } {
  const byPlayer = changesByPlayer(changes)
  const moves: Move[] = []
  let still = 0
  for (const player of members) {
    const inPeriod = historyOf(byPlayer.get(player.id) ?? []).snapshots.filter((snapshot) =>
      within(period, snapshot.at, today, timeZone),
    )
    const first = inPeriod[0]
    const last = inPeriod.at(-1)
    if (first === undefined || last === undefined) continue
    /* A first rating inside the period is where they start from. */
    const from = scoreAt(first.previous ?? first.attributes, key, player.position)
    const to = scoreAt(last.attributes, key, player.position)
    if (from === null || to === null) continue
    if (from === to) {
      still += 1
      continue
    }
    moves.push({ player, from, to, delta: to - from, at: last.at })
  }
  return { moves, still }
}

const collator = new Intl.Collator('pt-BR')

function byName(a: Move, b: Move): number {
  return collator.compare(displayName(a.player), displayName(b.player))
}

export function Moves({
  groupId,
  group,
  search,
  onSearch,
}: {
  groupId: GroupId
  group: GroupLook | undefined
  search: MovesSearch
  onSearch: (next: Partial<MovesSearch>) => void
}) {
  const intl = useIntl()
  const at = useNow()
  const players = usePlayers([coreSubject(groupId)])
  const memberships = useMemberships(groupId)
  const changes = useAttributeChanges(groupId)
  const [query, setQuery] = useState('')
  const timeZone = useClockZone()
  const today = useMemo(() => calendarDateIn(at, timeZone), [at, timeZone])
  const key = keyOf(search.atributo)
  const side: MovesSide = search.lado ?? 'subiram'
  const period = useMemo(() => periodOf(search.periodo, today), [search.periodo, today])
  const years = useMemo(
    () =>
      [...new Set(changes.map((change) => new Date(change.at).getFullYear()))].sort(
        (a, b) => b - a,
      ),
    [changes],
  )
  const options = periodOptions(intl, today, years)
  const periodLabel =
    options.find((option) => samePeriod(option.period, period))?.label ??
    intl.formatMessage({ id: 'stats.period' })
  /* Members only: the log outlives a membership, and a removed player is not news. */
  const members = useMemo(
    () => memberships.flatMap((membership) => players.get(membership.playerId) ?? []),
    [memberships, players],
  )
  const { moves, still } = useMemo(
    () => movesOf(changes, members, key, period, today, timeZone),
    [changes, members, key, period, today, timeZone],
  )
  /* Places come from everyone, so a search narrows the list without renumbering it. */
  const { rises, falls } = useMemo(() => {
    const needles = needlesOf(query)
    function placed(list: Move[]): Placed[] {
      const places = sharedPlaces(list.map((move) => Math.abs(move.delta)))
      return list
        .map((move, index) => ({ move, place: places[index] ?? index + 1 }))
        .filter(({ move }) => {
          const haystack = normalize(`${fullName(move.player)} ${move.player.nickname ?? ''}`)
          return needles.every((needle) => haystack.includes(needle))
        })
    }
    return {
      rises: placed(
        moves.filter((move) => move.delta > 0).sort((a, b) => b.delta - a.delta || byName(a, b)),
      ),
      falls: placed(
        moves.filter((move) => move.delta < 0).sort((a, b) => a.delta - b.delta || byName(a, b)),
      ),
    }
  }, [moves, query])
  const attributeLabel = intl.formatMessage({ id: 'moves.attribute' })

  function column(which: MovesSide, list: readonly Placed[]) {
    const title = intl.formatMessage({ id: which === 'subiram' ? 'moves.up' : 'moves.down' })
    return (
      /* On a narrow screen only the chosen side shows; a wide one has room for both. */
      <div
        className={cn('min-w-0', which !== side && 'hidden @3xl/screen:block')}
        data-testid={`moves-${which}`}
      >
        <Section title={title}>
          {list.length === 0 ? (
            <EmptyState
              title={intl.formatMessage({
                id: which === 'subiram' ? 'moves.empty.up' : 'moves.empty.down',
              })}
              description={intl.formatMessage({ id: 'moves.empty.hint' })}
            />
          ) : (
            <MoveList moves={list} />
          )}
        </Section>
      </div>
    )
  }

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'moves.title' })}
      back={{ to: '/app/grupo/$groupId/jogadores', params: { groupId } }}
    >
      <div className="flex flex-col gap-4" data-testid="moves">
        <StatsFilters
          period={{
            value: period,
            options,
            label: periodLabel,
            fallback: defaultPeriod(today),
            onChange: (next) => {
              onSearch({ periodo: searchOf(next, today) })
            },
          }}
          onClear={() => {
            onSearch({ periodo: undefined })
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Menu
            align="start"
            trigger={
              <button
                type="button"
                data-testid="moves-attribute"
                className={cn(chipClass(true), 'max-w-64 shrink-0')}
              >
                <span className="sr-only">{attributeLabel}</span>
                <span className="truncate">{intl.formatMessage({ id: keyLabel(key) })}</span>
                <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
              </button>
            }
          >
            <MenuRadioGroup
              value={key === 'overall' ? key : undefined}
              onValueChange={() => {
                onSearch({ atributo: undefined })
              }}
            >
              <MenuRadioItem value="overall" testId="moves-attribute-overall">
                {intl.formatMessage({ id: 'attribute.table.general' })}
              </MenuRadioItem>
            </MenuRadioGroup>
            <MenuRadioGroup
              value={isGroup(key) ? key : undefined}
              onValueChange={(next) => {
                onSearch({ atributo: next })
              }}
              heading={intl.formatMessage({ id: 'moves.groups' })}
            >
              {AttributeGroup.options.map((each) => (
                <MenuRadioItem key={each} value={each} testId={`moves-attribute-${each}`}>
                  {intl.formatMessage({ id: `attribute.group.${each}` })}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
            {AttributeGroup.options.map((each) => (
              <MenuRadioGroup
                key={each}
                value={attributesIn(each).some((detail) => detail.name === key) ? key : undefined}
                onValueChange={(next) => {
                  onSearch({ atributo: next })
                }}
                heading={intl.formatMessage({ id: `attribute.group.${each}` })}
              >
                {attributesIn(each).map((detail) => (
                  <MenuRadioItem
                    key={detail.name}
                    value={detail.name}
                    testId={`moves-attribute-${detail.name}`}
                  >
                    {intl.formatMessage({ id: `attribute.${detail.name}` })}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            ))}
          </Menu>
          {/* Its own 44px: beside controls, the "?" must not reach into their touch area. */}
          <span className="flex size-11 shrink-0 items-center justify-center md:size-8">
            <FieldHelp
              label={intl.formatMessage({ id: 'moves.title' })}
              help={intl.formatMessage({ id: 'moves.help' })}
            />
          </span>
          <div className="@3xl/screen:hidden">
            <Segmented
              label={intl.formatMessage({ id: 'moves.direction' })}
              value={side}
              onValueChange={(next) => {
                onSearch({ lado: next === 'subiram' ? undefined : next })
              }}
              options={[
                { value: 'subiram', label: intl.formatMessage({ id: 'moves.up' }) },
                { value: 'cairam', label: intl.formatMessage({ id: 'moves.down' }) },
              ]}
            />
          </div>
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end">
            <ExpandingSearch
              query={query}
              onQueryChange={setQuery}
              testId="moves-search"
              className="@2xl/screen:max-w-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 @3xl/screen:grid-cols-2 @3xl/screen:gap-8">
          {column('subiram', rises)}
          {column('cairam', falls)}
        </div>
        {still === 0 ? null : (
          <p className="text-sm text-text-muted" data-testid="moves-still">
            <FormattedMessage id="moves.still" values={{ count: still }} />
          </p>
        )}
      </div>
    </Screen>
  )
}

/** The whole line opens the player. */
function MoveList({ moves }: { moves: readonly Placed[] }) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <ol className="divide-y divide-border">
      {moves.map(({ move, place }) => (
        <li key={move.player.id}>
          <PlayerLink
            playerId={move.player.id}
            className="flex min-h-16 items-center gap-3 rounded-lg px-1 py-2 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
            testId={`moves-row-${move.player.id}`}
          >
            <span className="inline-flex w-6 shrink-0 justify-end text-xs text-text-muted tabular-nums">
              {place}
            </span>
            <PlayerAvatar player={move.player} zoomable={false} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold">{displayName(move.player)}</span>
              <span className="truncate text-sm text-text-muted">
                <FormattedMessage
                  id="moves.when"
                  values={{ date: intl.formatDate(move.at, { day: 'numeric', month: 'short' }) }}
                />
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              <span className="font-display text-2xl leading-none tabular-nums">
                <FormattedMessage
                  id="moves.fromTo"
                  values={{ from: format.score(move.from), to: format.score(move.to) }}
                />
              </span>
              <ScoreChange change={move} size="sm" />
            </span>
          </PlayerLink>
        </li>
      ))}
    </ol>
  )
}
