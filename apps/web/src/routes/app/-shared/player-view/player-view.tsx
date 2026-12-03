import {
  defaultLedgerSettings,
  displayName,
  ledgerAccess,
  overallOf,
  type AttributeRef,
  type GroupId,
  type Player,
} from '@repo/domain'
import { BarChart3, Gamepad2, List, SlidersHorizontal, Users, Wallet } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { type ProfileTab } from './profile-tab'
import { Badge } from '@/components/ui/badge'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import { useGroup, useGroupInsights, useStanding, useViewer, type GroupInsights } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { DebtBadge } from '../ledger/debt'
import { ScopedLedger } from '../ledger/scoped-ledger'
import { ScoreChange } from '../skill/score-change'
import { shownScore } from '../skill/score-chip'
import { AttributesTab } from './attributes-tab'
import { OverviewTab } from './overview-tab'
import { PlayerCard } from './player-card'
import { PlaystylesTab } from './playstyles-tab'
import { SimilarTab } from './similar-tab'
import { StatsTab } from './stats-tab'

/** Name, how they are known here, and the four numbers people ask about first. */
function Heading({
  player,
  groupId,
  insights,
}: {
  player: Player
  groupId: GroupId
  insights: GroupInsights
}) {
  const intl = useIntl()
  const format = useFormat()
  const { membership } = useStanding(groupId, player.id)
  const record = insights.records.get(player.id)
  /* The organizers' overall, with how it moved the last time they changed it. */
  const overall = membership ? overallOf(membership.attributes, player.position) : null
  const stats = [
    { id: 'games', label: 'profile.stats.games', value: record?.games ?? 0 },
    { id: 'wins', label: 'profile.stats.wins', value: record?.won ?? 0 },
    { id: 'goals', label: 'profile.stats.goals', value: record?.goals ?? 0 },
    { id: 'assists', label: 'profile.stats.assists', value: record?.assists ?? 0 },
  ] as const
  return (
    <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <h2 className="truncate text-3xl font-semibold" data-testid="profile-name">
          {displayName(player)}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-position px-2 text-sm leading-6 font-bold text-on-position">
            <FormattedMessage id={`position.${player.position}`} />
          </span>
          {membership ? (
            <Badge>
              <FormattedMessage id={`member.role.${membership.role}`} />
            </Badge>
          ) : null}
          <DebtBadge groupId={groupId} playerId={player.id} />
          {player.account.kind === 'guest' ? (
            <Badge>
              <FormattedMessage id="profile.guest" />
            </Badge>
          ) : null}
          {overall === null ? null : (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 text-sm leading-6"
              data-testid="profile-overall"
            >
              <span className="text-text-muted">
                <FormattedMessage id="attribute.table.general" />
              </span>
              <span className="font-semibold tabular-nums">{format.score(overall)}</span>
              <ScoreChange change={insights.overallChanges.get(player.id)} />
            </span>
          )}
        </div>
      </div>
      <dl className="grid max-w-md grid-cols-4 gap-2" data-testid="profile-stats">
        {stats.map((stat) => (
          <div
            key={stat.id}
            className="flex flex-col-reverse rounded-2xl border border-border p-3 text-center"
          >
            <dt className="mt-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
              <FormattedMessage id={stat.label} />
            </dt>
            <dd className="font-display text-4xl leading-none">{intl.formatNumber(stat.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/**
 * A player as the group sees them: card, heading and tabs. The same view is
 * the profile page, the side panel beside the roster and its full screen; it
 * lays itself out by the room it gets, not by the window, so a narrow panel
 * stacks what a wide page puts side by side.
 */
export function PlayerView({
  player,
  groupId,
  tab,
  onTabChange,
  onAttributeInfo,
  onAttributeHistory,
}: {
  player: Player
  groupId: GroupId
  tab: ProfileTab
  onTabChange: (tab: ProfileTab) => void
  /** Opens everything about an attribute: beside the page, or stacked in the panel. */
  onAttributeInfo?: ((attribute: AttributeRef) => void) | undefined
  /** Opens every save of the attributes: beside the page, or stacked in the panel. */
  onAttributeHistory?: (() => void) | undefined
}) {
  const intl = useIntl()
  const viewer = useViewer()
  /* Computed once here and passed down: every tab reads the same history. */
  const insights = useGroupInsights(groupId)
  const viewerStanding = useStanding(groupId, viewer.playerId)
  const { membership } = useStanding(groupId, player.id)
  const rating = insights.ratings.get(player.id)
  /* Someone's money shows to them, to organizers, and to all where the group shows everything. */
  const group = useGroup(groupId)
  const access = ledgerAccess(viewerStanding.standing, group?.ledger ?? defaultLedgerSettings)
  const seesMoney =
    access.sees !== 'none' &&
    (player.id === viewer.playerId || access.manage || access.sees === 'everything')

  const items: readonly TabItem<ProfileTab>[] = [
    {
      value: 'geral',
      label: intl.formatMessage({ id: 'profile.tab.overview' }),
      icon: <List />,
      testId: 'profile-tab-overview',
    },
    {
      value: 'habilidades',
      label: intl.formatMessage({ id: 'profile.tab.playstyles' }),
      icon: <Gamepad2 />,
      testId: 'profile-tab-playstyles',
    },
    {
      value: 'atributos',
      label: intl.formatMessage({ id: 'profile.tab.attributes' }),
      icon: <SlidersHorizontal />,
      testId: 'profile-tab-attributes',
    },
    {
      value: 'estatisticas',
      label: intl.formatMessage({ id: 'profile.tab.stats' }),
      icon: <BarChart3 />,
      testId: 'profile-tab-stats',
    },
    ...(seesMoney
      ? [
          {
            value: 'caixa' as const,
            label: intl.formatMessage({ id: 'embedded.ledger' }),
            icon: <Wallet />,
            testId: 'profile-tab-ledger',
          },
        ]
      : []),
    {
      value: 'parecidos',
      label: intl.formatMessage({ id: 'profile.tab.similar' }),
      icon: <Users />,
      testId: 'profile-tab-similar',
    },
  ]

  return (
    <div className="@container flex flex-col gap-6" data-testid="player-view">
      <header className="flex flex-col items-center gap-6 @xl:flex-row @xl:items-start">
        <PlayerCard
          player={player}
          score={shownScore(rating)}
          attributes={membership?.attributes ?? {}}
        />
        <Heading player={player} groupId={groupId} insights={insights} />
      </header>

      <Tabs
        label={intl.formatMessage({ id: 'profile.tabs' })}
        value={tab}
        onValueChange={onTabChange}
        items={items}
      >
        <TabPanel value="geral">
          <OverviewTab player={player} groupId={groupId} insights={insights} />
        </TabPanel>
        <TabPanel value="habilidades">
          <PlaystylesTab
            membership={membership}
            player={player}
            canEdit={viewerStanding.can('ratings.edit')}
          />
        </TabPanel>
        <TabPanel value="atributos">
          <AttributesTab
            membership={membership}
            player={player}
            canEdit={viewerStanding.can('ratings.edit')}
            onAttributeInfo={onAttributeInfo}
            onHistory={onAttributeHistory}
            diff={insights.attributeDiffs.get(player.id)}
          />
        </TabPanel>
        <TabPanel value="estatisticas">
          <StatsTab playerId={player.id} groupId={groupId} insights={insights} />
        </TabPanel>
        {seesMoney ? (
          <TabPanel value="caixa">
            <ScopedLedger groupId={groupId} subject={{ kind: 'player', playerId: player.id }} />
          </TabPanel>
        ) : null}
        <TabPanel value="parecidos">
          <SimilarTab
            player={player}
            membership={membership}
            groupId={groupId}
            insights={insights}
          />
        </TabPanel>
      </Tabs>
    </div>
  )
}
