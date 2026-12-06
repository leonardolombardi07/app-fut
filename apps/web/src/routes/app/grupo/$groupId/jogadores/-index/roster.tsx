import {
  attributeKey,
  fullName,
  displayName,
  type AttributeRef,
  type GroupId,
  type Membership,
  type Player,
  type PlayerId,
  type Rating,
} from '@repo/domain'
import { HeartHandshake, UserPlus } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Tooltip } from '@/components/ui/tooltip'
import { useSplitView } from '@/components/ui/side-panel'
import { TabPanel, Tabs } from '@/components/ui/tabs'
import {
  useGroup,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
  type GroupInsights,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
import { CountBadge } from '../../../../-shared/data-table/count-badge'
import { ExpandingSearch } from '../../../../-shared/data-table/expanding-search'
import { PlayerRow } from '../../../../-shared/player-row'
import {
  rosterSectionTitle,
  rosterSections,
  sectionOf,
  type RosterSection,
} from '../../../../-shared/roster-section'
import { HeaderAction, Screen, Section } from '../../../../-shared/screen'
import { AttributePanel } from '../../../../-shared/skill/attribute-info'
import { useTableReview } from '../../../../-shared/reviews/eligibility'
import { AttributeTable } from '../../../../-shared/skill/attribute-table/attribute-table'
import { ScoreChip, shownScore } from '../../../../-shared/skill/score-chip'
import { PlayerPanel, opened, type OpenPlayer } from '../../../../-shared/player-panel'
import { PeekProvider } from '../../../../-shared/player-peek'
import { lazySheet } from '@/components/ui/sheet'
import { type PlayersTab } from './search'
import { tabItems } from './tab-items'

/* Adding someone is a drawer with photo and country pickers: loaded as its button is neared. */
const addPerson = lazySheet(() =>
  import('../../../../-shared/add-person-sheet').then((module) => module.AddPersonSheet),
)

type Row = { membership: Membership; player: Player }

/**
 * The group's people, as the attribute table: search, filters, sorting and,
 * for organizers, scores typed in place. Someone from outside keeps the
 * plain list it always had. The first view of Jogadores, under the same row
 * of tabs as the statistics.
 */
export function Roster({
  groupId,
  insights,
  tab,
  onTabChange,
}: {
  groupId: GroupId
  /** The screen's one read of the group's insights. */
  insights: GroupInsights
  /** The view asked for, which may already be another while it is drawn. */
  tab: PlayersTab
  onTabChange: (tab: PlayersTab) => void
}) {
  const intl = useIntl()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const { can, standing } = useStanding(groupId, viewer.playerId)
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  /* The group's own table: an overall impression, linked to something only if the reviewer says. */
  const review = useTableReview(groupId, insights)
  const [open, setOpen] = useState<OpenPlayer>()
  /* One column beside the table at a time: an attribute asked about from a header replaces the player. */
  const [attribute, setAttribute] = useState<AttributeRef>()
  const split = useSplitView()

  function openFromPage(playerId: PlayerId): void {
    setAttribute(undefined)
    setOpen(opened(open, playerId))
  }

  /* Stable between renders, so the table rebuilds only when the people change. */
  const everyone = useMemo(
    () =>
      memberships.flatMap((membership): Row[] => {
        const player = players.get(membership.playerId)
        return player ? [{ membership, player }] : []
      }),
    [memberships, players],
  )

  const affinity = can('ties.view') ? <AffinityLink groupId={groupId} /> : null
  const actions = can('roster.edit') ? (
    <>
      {affinity}
      <HeaderAction
        icon={<UserPlus />}
        label={intl.formatMessage({ id: 'roster.add.title' })}
        testId="roster-add"
        onIntent={addPerson.preload}
        onClick={() => {
          setAdding(true)
        }}
      />
      <addPerson.Sheet
        groupId={groupId}
        open={adding}
        onOpenChange={setAdding}
        onAdded={(playerId) => {
          /*
           * Beside the table, show who was just added, where their details can be
           * filled in. On a phone that would be a second sheet right after this one.
           */
          if (split) setOpen({ playerId, view: { kind: 'player' } })
        }}
      />
    </>
  ) : (
    (affinity ?? undefined)
  )

  /* A player opened from anywhere on the page takes the column beside the table. */
  return (
    <PeekProvider peek={openFromPage}>
      <div className="lg:flex lg:items-start">
        <div className="min-w-0 flex-1">
          <Screen
            group={group}
            title={intl.formatMessage({ id: 'roster.title' })}
            {...(actions === undefined ? {} : { actions })}
          >
            <Tabs
              label={intl.formatMessage({ id: 'roster.tabs' })}
              value={tab}
              onValueChange={onTabChange}
              items={tabItems(intl)}
            >
              <TabPanel value="elenco" className="flex flex-col gap-4 pt-4">
                {standing === 'outsider' ? (
                  <OutsiderRoster
                    rows={everyone}
                    ratings={insights.ratings}
                    search={search}
                    onSearchChange={setSearch}
                  />
                ) : (
                  <AttributeTable
                    rows={everyone}
                    ratings={insights.ratings}
                    changes={insights.overallChanges}
                    diffs={insights.attributeDiffs}
                    editable={can('ratings.edit')}
                    caption={intl.formatMessage({ id: 'roster.title' })}
                    tableKey="roster"
                    removable={can('roster.edit')}
                    affinity={can('ties.edit') ? { insights } : undefined}
                    review={review}
                    search={search}
                    onSearchChange={setSearch}
                    onOpenPlayer={openFromPage}
                    openId={open?.playerId}
                    onAttributeInfo={(next) => {
                      setOpen(undefined)
                      setAttribute(next)
                    }}
                  />
                )}
              </TabPanel>
            </Tabs>
          </Screen>
        </div>
        {standing === 'outsider' || attribute === undefined ? null : (
          <AttributePanel
            key={attributeKey(attribute)}
            groupId={groupId}
            attribute={attribute}
            onClose={() => {
              setAttribute(undefined)
            }}
          />
        )}
        {standing === 'outsider' || open === undefined ? null : (
          <PlayerPanel
            key={open.playerId}
            groupId={groupId}
            insights={insights}
            playerId={open.playerId}
            view={open.view}
            onViewChange={(view) => {
              setOpen({ playerId: open.playerId, view })
            }}
            onClose={() => {
              setOpen(undefined)
            }}
          />
        )}
      </div>
    </PeekProvider>
  )
}

/**
 * The whole group's affinity, for organizers: a link in the header, its words
 * beside the icon from tablets up and in a tooltip on a phone.
 */
function AffinityLink({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const label = intl.formatMessage({ id: 'affinity.open' })
  return (
    <Tooltip label={intl.formatMessage({ id: 'affinity.open.hint' })}>
      <Link
        to="/app/grupo/$groupId/afinidade"
        params={{ groupId }}
        data-testid="roster-affinity"
        className={cn(
          buttonClass({ variant: 'secondary', size: 'sm' }),
          'max-md:size-11 max-md:px-0',
        )}
      >
        <HeartHandshake aria-hidden="true" className="size-4" />
        <span className="max-md:sr-only">{label}</span>
      </Link>
    </Tooltip>
  )
}

/** Names by section, as the roster always showed someone from outside the group. */
function OutsiderRoster({
  rows,
  ratings,
  search,
  onSearchChange,
}: {
  rows: readonly Row[]
  ratings: ReadonlyMap<Player['id'], Rating>
  search: string
  onSearchChange: (search: string) => void
}) {
  const intl = useIntl()
  const sections = useMemo(() => {
    const needles = needlesOf(search)
    const grouped = new Map<RosterSection, Row[]>()
    for (const row of rows) {
      const haystack = normalize(`${fullName(row.player)} ${row.player.nickname ?? ''}`)
      if (!needles.every((needle) => haystack.includes(needle))) continue
      const key = sectionOf(row.membership)
      grouped.set(key, [...(grouped.get(key) ?? []), row])
    }
    for (const list of grouped.values()) {
      list.sort((a, b) => displayName(a.player).localeCompare(displayName(b.player), 'pt-BR'))
    }
    return grouped
  }, [rows, search])
  const visible = [...sections.values()].reduce((total, list) => total + list.length, 0)

  return (
    <>
      {/* The compact line every list has: the count as a badge, the search on the right. */}
      <div className="@container flex items-center gap-2">
        <CountBadge
          shown={visible}
          total={rows.length}
          sentence={intl.formatMessage(
            { id: 'attribute.table.count' },
            { shown: visible, total: rows.length },
          )}
          testId="roster-count"
        />
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end">
          <ExpandingSearch
            query={search}
            onQueryChange={onSearchChange}
            testId="roster-search"
            className="@2xl:max-w-xs"
          />
        </div>
      </div>
      {visible === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'roster.empty' })} />
      ) : (
        rosterSections.map((key) => {
          const list = sections.get(key)
          if (!list || list.length === 0) return null
          return (
            <Section key={key} title={intl.formatMessage({ id: rosterSectionTitle[key] })}>
              <ul className="*:border-b *:border-border md:grid md:grid-cols-2 md:gap-x-8 xl:grid-cols-3">
                {list.map(({ membership, player }) => (
                  <PlayerRow
                    key={membership.id}
                    player={player}
                    detail={
                      <>
                        <FormattedMessage id={`position.${player.position ?? 'none'}`} />
                        {dot}
                        <FormattedMessage id={`billing.${membership.billing}`} />
                      </>
                    }
                    {...(ratings.has(player.id)
                      ? { trailing: <ScoreChip value={shownScore(ratings.get(player.id))} /> }
                      : {})}
                  />
                ))}
              </ul>
            </Section>
          )
        })
      )}
    </>
  )
}
