import { attributeKey, displayName, fullName, type AttributeRef, type PlayerId } from '@repo/domain'
import { UserPlus } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { lazySheet } from '@/components/ui/sheet'
import { useSplitView } from '@/components/ui/side-panel'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { dot } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
import { CountBadge } from '../data-table/count-badge'
import { ExpandingSearch } from '../data-table/expanding-search'
import { PlayerPanel, opened, type OpenPlayer } from '../player-panel'
import { PeekProvider, useCloseSide } from '../player-peek'
import { PlayerRow } from '../player-row'
import { rosterSectionTitle, rosterSections, sectionOf } from '../roster-section'
import { HeaderAction, Section } from '../screen'
import { AttributePanel } from '../skill/attribute-info'
import { AttributeTable } from '../skill/attribute-table/attribute-table'
import { inlineActions, PlayersFrame } from './frame'
import {
  type PeopleSection,
  type PlayersMember,
  type PlayersPlace,
  type PlayersRouting,
} from './scope'
import { type PlayersTab } from './search'
import { PhoneViewButton, rosterViews, useView, ViewSwitch } from './views'

/* Adding someone is a drawer with photo and country pickers: loaded as its button is neared. */
const addPerson = lazySheet(() =>
  import('../add-person-sheet').then((module) => module.AddPersonSheet),
)

/**
 * The people of the scope, the first view of Jogadores, under the same row
 * of tabs as the numbers: the group's, who comes to a pelada, who plays a
 * championship. For the group's people, as a list, one line each in order of
 * overall, or as the attribute table: both are the same table's rows, so
 * search, filters, order and an organizer's draft of scores carry across.
 * Without a choice in the address, a phone opens on the list and a wide
 * window on the table. Someone from outside reads names only, in blocks (the
 * group's sections, a championship's teams): attributes are the group's.
 */
export function Roster({
  place,
  routing,
  tab,
  items,
  onTabChange,
}: {
  place: PlayersPlace
  routing: PlayersRouting
  /** The view asked for, which may already be another while it is drawn. */
  tab: PlayersTab
  items: readonly TabItem<PlayersTab>[]
  onTabChange: (tab: PlayersTab) => void
}) {
  const intl = useIntl()
  const [search, setSearch] = useState('')
  const container = useRef<HTMLDivElement>(null)
  const { member } = place

  function tabs(panel: ReactNode): ReactNode {
    return (
      <Tabs
        label={intl.formatMessage({ id: 'roster.tabs' })}
        value={tab}
        onValueChange={onTabChange}
        items={items}
      >
        <TabPanel value="elenco" className="flex flex-col gap-4 pt-4">
          {panel}
        </TabPanel>
      </Tabs>
    )
  }

  if (member === undefined) {
    return (
      <PlayersFrame place={place} containerRef={container}>
        {tabs(
          place.people.length === 0 && place.noPeople !== undefined ? (
            place.noPeople
          ) : (
            <PeopleList place={place} search={search} onSearchChange={setSearch} />
          ),
        )}
      </PlayersFrame>
    )
  }
  return (
    <MemberRoster
      place={place}
      member={member}
      routing={routing}
      container={container}
      search={search}
      onSearchChange={setSearch}
      tabs={tabs}
    />
  )
}

function MemberRoster({
  place,
  member,
  routing,
  container,
  search,
  onSearchChange,
  tabs,
}: {
  place: PlayersPlace
  member: PlayersMember
  routing: PlayersRouting
  container: RefObject<HTMLDivElement | null>
  search: string
  onSearchChange: (search: string) => void
  tabs: (panel: ReactNode) => ReactNode
}) {
  const intl = useIntl()
  const { groupId, insights, can } = member
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<OpenPlayer>()
  /* One column beside the table at a time: an attribute asked about from a header replaces the player. */
  const [attribute, setAttribute] = useState<AttributeRef>()
  /* A championship's squads: the table narrowed to one team, or everyone. */
  const [team, setTeam] = useState<string>()
  const rows = useMemo(
    () => place.sections?.find((section) => section.key === team)?.people ?? place.people,
    [place.sections, place.people, team],
  )
  const split = useSplitView()
  const closeSide = useCloseSide()
  /* The screen and what opens beside it: a player opened does not turn the table into the list. */
  const view = useView(routing.search.vista, container)
  /* Adding to the group is the group's page; a pelada and a championship add from their own boards. */
  const adds = place.scope === 'group' && can('roster.edit')
  const inline = inlineActions(place)

  function onViewChange(next: 'lista' | 'tabela'): void {
    routing.onSearch({ vista: next })
  }
  function openFromPage(playerId: PlayerId): void {
    /* Inside a hub the shell's own column goes, so the two never stack. */
    if (place.scope !== 'group') closeSide?.()
    setAttribute(undefined)
    setOpen(opened(open, playerId))
  }

  const switchToOther = (
    <PhoneViewButton
      names={rosterViews}
      value={view}
      onValueChange={onViewChange}
      testId="roster-view-phone"
    />
  )
  const actions = adds ? (
    <>
      {switchToOther}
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
    switchToOther
  )

  const side = (
    <>
      {attribute === undefined ? null : (
        <AttributePanel
          key={attributeKey(attribute)}
          groupId={groupId}
          attribute={attribute}
          onClose={() => {
            setAttribute(undefined)
          }}
        />
      )}
      {open === undefined ? null : (
        <PlayerPanel
          key={open.playerId}
          groupId={groupId}
          insights={insights}
          playerId={open.playerId}
          view={open.view}
          onViewChange={(next) => {
            setOpen({ playerId: open.playerId, view: next })
          }}
          onClose={() => {
            setOpen(undefined)
          }}
        />
      )}
    </>
  )

  /* A player opened from anywhere on the page takes the column beside the table. */
  return (
    <PeekProvider peek={openFromPage}>
      <PlayersFrame
        place={place}
        containerRef={container}
        {...(inline ? {} : { actions })}
        side={side}
      >
        {tabs(
          place.people.length === 0 && place.noPeople !== undefined ? (
            place.noPeople
          ) : (
            <>
              {place.sections === undefined ? null : (
                <TeamChips sections={place.sections} value={team} onValueChange={setTeam} />
              )}
              <AttributeTable
                rows={rows}
                ratings={insights.ratings}
                changes={insights.overallChanges}
                diffs={insights.attributeDiffs}
                editable={can('ratings.edit')}
                caption={intl.formatMessage({ id: 'roster.title' })}
                {...(place.scope === 'group' ? { tableKey: 'roster' } : {})}
                removable={adds}
                affinity={
                  can('ties.edit')
                    ? {
                        insights,
                        ...(place.affinityFirst === undefined
                          ? {}
                          : { first: place.affinityFirst }),
                      }
                    : undefined
                }
                review={member.review}
                search={search}
                onSearchChange={onSearchChange}
                onOpenPlayer={openFromPage}
                openId={open?.playerId}
                onAttributeInfo={(next) => {
                  if (place.scope !== 'group') closeSide?.()
                  setOpen(undefined)
                  setAttribute(next)
                }}
                view={view ?? 'auto'}
                lead={
                  <>
                    <ViewSwitch
                      names={rosterViews}
                      value={view}
                      onValueChange={onViewChange}
                      testId="roster-view"
                    />
                    {/* Inside a hub the header has no room: the phone's switch is the toolbar's first tool. */}
                    {inline ? switchToOther : null}
                  </>
                }
              />
            </>
          ),
        )}
      </PlayersFrame>
    </PeekProvider>
  )
}

/**
 * A championship's squads over its table: one chip a team, sliding sideways
 * on a phone. The table, its search and its draft are the same whichever is
 * picked; outsiders read the same blocks as sections of the list.
 */
function TeamChips({
  sections,
  value,
  onValueChange,
}: {
  sections: readonly PeopleSection[]
  value: string | undefined
  onValueChange: (key: string | undefined) => void
}) {
  const intl = useIntl()
  const options: readonly { key: string | undefined; title: string }[] = [
    { key: undefined, title: intl.formatMessage({ id: 'roster.teams.all' }) },
    ...sections,
  ]
  return (
    <div
      role="group"
      aria-label={intl.formatMessage({ id: 'roster.teams' })}
      className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 @2xl/views:mx-0 @2xl/views:flex-wrap @2xl/views:px-0"
      data-testid="roster-teams"
    >
      {options.map((option) => (
        <Chip
          key={option.key ?? 'all'}
          active={value === option.key}
          className="shrink-0"
          onClick={() => {
            onValueChange(option.key)
          }}
        >
          {option.title}
        </Chip>
      ))}
    </div>
  )
}

/**
 * Who someone from outside sees: names by block, as the roster always showed
 * them. The group's people by where they stand in it, a championship's by
 * team, a pelada's in one list.
 */
function PeopleList({
  place,
  search,
  onSearchChange,
}: {
  place: PlayersPlace
  search: string
  onSearchChange: (search: string) => void
}) {
  const intl = useIntl()
  const blocks = useMemo((): readonly PeopleSection[] => {
    if (place.sections !== undefined) return place.sections
    if (place.scope === 'group') {
      return rosterSections.map((key) => ({
        key,
        title: intl.formatMessage({ id: rosterSectionTitle[key] }),
        people: place.people.filter(
          (person) => person.membership !== undefined && sectionOf(person.membership) === key,
        ),
      }))
    }
    return [
      { key: 'all', title: intl.formatMessage({ id: 'players.title' }), people: place.people },
    ]
  }, [place.sections, place.scope, place.people, intl])
  const shown = useMemo(() => {
    const needles = needlesOf(search)
    return blocks.map((block) => ({
      ...block,
      people: block.people
        .filter((person) => {
          const haystack = normalize(`${fullName(person.player)} ${person.player.nickname ?? ''}`)
          return needles.every((needle) => haystack.includes(needle))
        })
        .sort((a, b) => displayName(a.player).localeCompare(displayName(b.player), 'pt-BR')),
    }))
  }, [blocks, search])
  const total = place.people.length
  const visible = shown.reduce((sum, block) => sum + block.people.length, 0)

  return (
    <>
      {/* The compact line every list has: the count as a badge, the search on the right. */}
      <div className="@container flex items-center gap-2">
        <CountBadge
          shown={visible}
          total={total}
          sentence={intl.formatMessage({ id: 'attribute.table.count' }, { shown: visible, total })}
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
        shown.map((block) =>
          block.people.length === 0 ? null : (
            <Section key={block.key} title={block.title}>
              <ul className="*:border-b *:border-border md:grid md:grid-cols-2 md:gap-x-8 xl:grid-cols-3">
                {block.people.map(({ membership, player }) => (
                  <PlayerRow
                    key={player.id}
                    player={player}
                    detail={
                      <>
                        <FormattedMessage id={`position.${player.position ?? 'none'}`} />
                        {membership === undefined ? null : (
                          <>
                            {dot}
                            <FormattedMessage id={`billing.${membership.billing}`} />
                          </>
                        )}
                      </>
                    }
                  />
                ))}
              </ul>
            </Section>
          ),
        )
      )}
    </>
  )
}
