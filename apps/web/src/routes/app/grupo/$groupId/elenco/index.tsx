import {
  attributeKey,
  fullName,
  displayName,
  type AttributeRef,
  type Membership,
  type Player,
  type PlayerId,
  type Rating,
} from '@repo/domain'
import { createFileRoute } from '@tanstack/react-router'
import { UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { useSplitView } from '@/components/ui/side-panel'
import { TextField } from '@/components/ui/field'
import {
  useGroup,
  useGroupInsights,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { needlesOf, normalize } from '@/lib/search'
import { PlayerRow } from '../../../-shared/player-row'
import {
  rosterSectionTitle,
  rosterSections,
  sectionOf,
  type RosterSection,
} from '../../../-shared/roster-section'
import { Screen, Section } from '../../../-shared/screen'
import { AttributePanel } from '../../../-shared/skill/attribute-info'
import { AttributeTable } from '../../../-shared/skill/attribute-table/attribute-table'
import { ScoreChip, shownScore } from '../../../-shared/skill/score-chip'
import { AddPersonSheet } from '../../../-shared/add-person-sheet'
import { PlayerPanel, opened, type OpenPlayer } from '../../../-shared/player-panel'
import { PeekProvider } from '../../../-shared/player-peek'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/grupo/$groupId/elenco/')({
  head: () => pageHead({ title: 'meta.group.roster.title' }),
  component: RosterScreen,
})

type Row = { membership: Membership; player: Player }

/**
 * The group's people, as the attribute table: search, filters, sorting and,
 * for organizers, scores typed in place. Someone from outside keeps the
 * plain list it always had.
 */
function RosterScreen() {
  const intl = useIntl()
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const insights = useGroupInsights(groupId)
  const { can, standing } = useStanding(groupId, viewer.playerId)
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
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

  const actions = can('roster.edit') ? (
    <>
      <Button
        size="sm"
        data-testid="roster-add"
        onClick={() => {
          setAdding(true)
        }}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        <FormattedMessage id="roster.add.title" />
      </Button>
      <AddPersonSheet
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
  ) : undefined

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
      <p className="text-sm text-text-muted">
        <FormattedMessage id="roster.count" values={{ count: rows.length }} />
      </p>
      <div className="md:w-80">
        <TextField
          label={intl.formatMessage({ id: 'roster.search' })}
          placeholder={intl.formatMessage({ id: 'roster.searchPlaceholder' })}
          type="search"
          value={search}
          onChange={(event) => {
            onSearchChange(event.target.value)
          }}
          data-testid="roster-search"
        />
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
                        <FormattedMessage id={`position.${player.position}`} />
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
