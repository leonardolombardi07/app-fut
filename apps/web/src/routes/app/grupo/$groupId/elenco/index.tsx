import { displayName, type Membership, type Player } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { TextField } from '@/components/ui/field'
import {
  useGroup,
  useGroupInsights,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { PlayerRow } from '../../../-shared/player-row'
import { Screen, Section } from '../../../-shared/screen'
import { AddPersonSheet } from './-index/add-person-sheet'
import { dot } from '@/lib/punctuation'

export const Route = createFileRoute('/app/grupo/$groupId/elenco/')({
  component: RosterScreen,
})

type Row = { membership: Membership; player: Player }
type SectionKey = 'admins' | 'members' | 'hired' | 'guests'

const sectionOrder: readonly SectionKey[] = ['admins', 'members', 'hired', 'guests']
const sectionTitle: Record<SectionKey, MessageKey> = {
  admins: 'roster.section.admins',
  members: 'roster.section.members',
  hired: 'roster.section.hired',
  guests: 'roster.section.guests',
}

function sectionOf(membership: Membership): SectionKey {
  if (membership.role === 'admin') return 'admins'
  if (membership.role === 'guest') return 'guests'
  return membership.billing === 'hired' ? 'hired' : 'members'
}

function RosterScreen() {
  const intl = useIntl()
  const format = useFormat()
  const { groupId } = Route.useParams()
  const viewer = useViewer()
  const group = useGroup(groupId)
  const memberships = useMemberships(groupId)
  const players = usePlayers()
  const insights = useGroupInsights(groupId)
  const { can } = useStanding(groupId, viewer.playerId)
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)

  const sections = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const grouped = new Map<SectionKey, Row[]>()
    for (const membership of memberships) {
      const player = players.get(membership.playerId)
      if (!player) continue
      const haystack = `${player.name} ${player.nickname ?? ''}`.toLowerCase()
      if (needle !== '' && !haystack.includes(needle)) continue
      const key = sectionOf(membership)
      grouped.set(key, [...(grouped.get(key) ?? []), { membership, player }])
    }
    for (const rows of grouped.values()) {
      rows.sort((a, b) => displayName(a.player).localeCompare(displayName(b.player), 'pt-BR'))
    }
    return grouped
  }, [memberships, players, search])

  const visible = [...sections.values()].reduce((sum, rows) => sum + rows.length, 0)

  return (
    <Screen kicker={group?.name ?? ''} title={intl.formatMessage({ id: 'roster.title' })}>
      <p className="text-sm text-text-muted">
        <FormattedMessage id="roster.count" values={{ count: memberships.length }} />
      </p>
      {can('roster.edit') ? (
        <Link
          to="/app/grupo/$groupId/importar"
          params={{ groupId }}
          data-testid="roster-import"
          className={buttonClass({ fullWidth: true })}
        >
          <FormattedMessage id="roster.import" />
        </Link>
      ) : null}
      {can('roster.edit') ? (
        <Button
          variant="secondary"
          data-testid="roster-add"
          onClick={() => {
            setAdding(true)
          }}
        >
          <FormattedMessage id="roster.add" />
        </Button>
      ) : null}
      <AddPersonSheet groupId={groupId} open={adding} onOpenChange={setAdding} />
      <TextField
        label={intl.formatMessage({ id: 'roster.search' })}
        placeholder={intl.formatMessage({ id: 'roster.searchPlaceholder' })}
        type="search"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value)
        }}
        data-testid="roster-search"
      />
      {visible === 0 ? (
        <EmptyState title={intl.formatMessage({ id: 'roster.empty' })} />
      ) : (
        sectionOrder.map((key) => {
          const rows = sections.get(key)
          if (!rows || rows.length === 0) return null
          return (
            <Section key={key} title={intl.formatMessage({ id: sectionTitle[key] })}>
              <ul className="divide-y divide-border">
                {rows.map(({ membership, player }) => {
                  const rating = insights.ratings.get(player.id)
                  return (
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
                      {...(rating
                        ? {
                            trailing: (
                              <span
                                className="font-display text-2xl"
                                aria-label={intl.formatMessage(
                                  { id: 'roster.rating' },
                                  { value: format.rating(rating.value) },
                                )}
                              >
                                {format.rating(rating.value)}
                              </span>
                            ),
                          }
                        : {})}
                    />
                  )
                })}
              </ul>
            </Section>
          )
        })
      )}
    </Screen>
  )
}
