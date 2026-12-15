import {
  defaultLedgerSettings,
  displayName,
  isGuest,
  isMinorOn,
  ledgerAccess,
  overallOf,
  type AttributeRef,
  type GroupId,
  type Player,
  type PlayerStats,
} from '@repo/domain'
import {
  BarChart3,
  Gamepad2,
  HeartHandshake,
  List,
  MessagesSquare,
  SlidersHorizontal,
  Users,
  Wallet,
} from 'lucide-react'
import { type MessageKey } from '@repo/i18n'
import { FormattedMessage, useIntl } from 'react-intl'
import { useRef } from 'react'
import { type ProfileTab } from './profile-tab'
import { useTabsInView } from './tabs-in-view'
import { ClaimLink } from './claim-link'
import { Badge } from '@/components/ui/badge'
import { TabPanel, Tabs, type TabItem } from '@/components/ui/tabs'
import {
  useGroup,
  useGroupForm,
  useIdErased,
  useStanding,
  useToday,
  useViewer,
  type GroupForm,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { prototypeEnabled } from '@/lib/data/prototype'
import { useFormat } from '@/lib/format'
import { DebtBadge } from '../ledger/debt'
import { useOpenSide } from '../player-peek'
import { RetrospectiveLink } from '../retrospective-link'
import { sectionOf } from '../roster-section'
import { type MatchFilter } from '../stats/match-history'
import { allSources } from '../stats/scope'
import { useStats } from '../stats/use-stats'
import { ScopedLedger } from '../ledger/scoped-ledger'
import { OverallTooltip } from '../skill/overall-tooltip'
import { ScoreChange } from '../skill/score-change'
import { shownScore } from '../skill/score-chip'
import { AffinityTab } from './affinity-tab'
import { AttributesTab } from './attributes-tab'
import { ReviewsTab } from '../reviews/reviews-tab'
import { OverviewTab, useAskOverviewAhead } from './overview-tab'
import { PlayerCard } from './player-card'
import { PlayerGamesSide, wholeHistory } from './player-games'
import { PlaystylesTab } from './playstyles-tab'
import { SimilarTab } from './similar-tab'
import { StatsTab } from './stats-tab'

const counts = [
  { id: 'games', label: 'profile.stats.games', filter: 'all' },
  { id: 'wins', label: 'profile.stats.wins', filter: 'won' },
  { id: 'goals', label: 'profile.stats.goals', filter: 'scored' },
  { id: 'assists', label: 'profile.stats.assists', filter: 'assisted' },
] as const satisfies readonly { id: string; label: MessageKey; filter: MatchFilter }[]

function countOf(record: PlayerStats | undefined, id: (typeof counts)[number]['id']): number {
  if (record === undefined) return 0
  switch (id) {
    case 'games':
      return record.games
    case 'wins':
      return record.won
    case 'goals':
      return record.goals
    case 'assists':
      return record.assists
  }
}

/** The numbers read the same projection as the games they open, so they agree. */
function Heading({
  player,
  groupId,
  insights,
  record,
  onOpenGames,
}: {
  player: Player
  groupId: GroupId
  insights: GroupForm
  record: PlayerStats | undefined
  onOpenGames: ((filter: MatchFilter) => void) | undefined
}) {
  const intl = useIntl()
  const format = useFormat()
  const { membership } = useStanding(groupId, player.id)
  const viewerId = useViewer().playerId
  const { can: viewerCan, standing: viewerStanding } = useStanding(groupId, viewerId)
  const overall = membership ? overallOf(membership.attributes, player.position) : null
  const today = useToday()
  const idErased = useIdErased(groupId, player.id)
  return (
    <div className="flex w-full min-w-0 flex-1 flex-col gap-3 @xl:gap-4">
      <div className="flex min-w-0 flex-col gap-1.5 @xl:gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            className="min-w-0 truncate text-2xl font-semibold @xl:text-3xl"
            data-testid="profile-name"
          >
            {displayName(player)}
          </h2>
          <span className="shrink-0 rounded-full bg-position px-2 text-sm leading-6 font-bold text-on-position">
            <FormattedMessage id={`position.${player.position ?? 'none'}`} />
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {membership ? (
            <Badge>
              <FormattedMessage id={`profile.standing.${sectionOf(membership)}`} />
            </Badge>
          ) : null}
          <DebtBadge groupId={groupId} playerId={player.id} />
          {/*
           * Only for someone in this group, and only a Player nobody stands
           * behind: a card that withholds who they are is never a guest's
           * (`isGuest`).
           */}
          {membership !== undefined && isGuest(player) ? (
            <Badge>
              <FormattedMessage id="profile.guest" />
            </Badge>
          ) : null}
          {/*
           * Real API only: someone added by hand gets a link to take this
           * profile; never one an erased person had (the group offers it).
           */}
          {!prototypeEnabled &&
          membership !== undefined &&
          isGuest(player) &&
          !idErased &&
          !isMinorOn(player, today) &&
          viewerCan('roster.edit') ? (
            <ClaimLink player={player} />
          ) : null}
          {overall === null || membership === undefined ? null : (
            <OverallTooltip attributes={membership.attributes} position={player.position}>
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
            </OverallTooltip>
          )}
        </div>
      </div>
      <ul className="grid max-w-md grid-cols-4 gap-2" data-testid="profile-stats">
        {counts.map((count) => {
          const value = intl.formatNumber(countOf(record, count.id))
          const label = <FormattedMessage id={count.label} />
          const body = (
            <>
              <span className="font-display text-3xl leading-none @xl:text-4xl">{value}</span>
              <span className="mt-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
                {label}
              </span>
            </>
          )
          const card =
            'flex w-full flex-col items-center rounded-2xl border border-border p-2 @xl:p-3'
          return (
            <li key={count.id} className="flex min-w-0">
              {onOpenGames === undefined ? (
                <span className={card}>{body}</span>
              ) : (
                <button
                  type="button"
                  data-testid={`profile-stats-${count.id}`}
                  className={cn(card, 'min-h-11 transition-colors hover:bg-surface-muted')}
                  onClick={() => {
                    onOpenGames(count.filter)
                  }}
                >
                  {body}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {record === undefined || viewerStanding === 'outsider' ? null : (
        <RetrospectiveLink groupId={groupId} playerId={player.id} className="self-start" />
      )}
    </div>
  )
}

/**
 * The same view is the profile page, the side panel beside the roster and its
 * full screen; it lays itself out by the room it gets, not by the window.
 */
export function PlayerView({
  player,
  groupId,
  tab,
  onTabChange,
  onAttributeInfo,
  onAttributeHistory,
  onOpenGames,
}: {
  player: Player
  groupId: GroupId
  tab: ProfileTab
  onTabChange: (tab: ProfileTab) => void
  /** Beside the page, or stacked in the panel. */
  onAttributeInfo?: ((attribute: AttributeRef) => void) | undefined
  /** Beside the page, or stacked in the panel. */
  onAttributeHistory?: (() => void) | undefined
  /** Opens the player's games stacked in the panel; left out, beside the screen. */
  onOpenGames?: ((filter: MatchFilter) => void) | undefined
}) {
  const intl = useIntl()
  const viewer = useViewer()
  useAskOverviewAhead(groupId, player.id, tab === 'geral')
  /* The served form (`groupForm`), read once here and passed down: every tab reads the same. */
  const insights = useGroupForm(groupId)
  /* The whole history, read once: the heading's counts, their games and the statistics tab unfiltered. */
  const whole = useStats(groupId, wholeHistory, allSources, 'players', player.id)
  const record = whole.stats.players.get(player.id)
  const openSide = useOpenSide()
  const openGames =
    onOpenGames ??
    (openSide === undefined
      ? undefined
      : (filter: MatchFilter) => {
          openSide(`player-games:${player.id}:${filter}`, (close) => (
            <PlayerGamesSide
              groupId={groupId}
              playerId={player.id}
              filter={filter}
              onClose={close}
            />
          ))
        })
  const viewerStanding = useStanding(groupId, viewer.playerId)
  const { membership } = useStanding(groupId, player.id)
  const rating = insights.ratings.get(player.id)
  /* Someone's money shows to them, to organizers, and to all where the group shows everything. */
  const group = useGroup(groupId)
  const access = ledgerAccess(viewerStanding.standing, group?.ledger ?? defaultLedgerSettings)
  const seesMoney =
    access.sees !== 'none' &&
    (player.id === viewer.playerId || access.manage || access.sees === 'everything')
  /* Who to keep together or apart is the organizers' alone. */
  const seesTies = viewerStanding.can('ties.view') && membership !== undefined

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
    {
      value: 'avaliacoes',
      label: intl.formatMessage({ id: 'profile.tab.reviews' }),
      icon: <MessagesSquare />,
      testId: 'profile-tab-reviews',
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
    ...(seesTies
      ? [
          {
            value: 'afinidade' as const,
            label: intl.formatMessage({ id: 'profile.tab.affinity' }),
            icon: <HeartHandshake />,
            testId: 'profile-tab-affinity',
          },
        ]
      : []),
  ]
  /* A tab the viewer may not see (a link, a tab kept from another player) shows the overview. */
  const shownTab = items.some((item) => item.value === tab) ? tab : 'geral'
  const tabsTop = useRef<HTMLDivElement>(null)
  useTabsInView(tabsTop, shownTab)

  return (
    <div className="@container flex flex-col gap-6" data-testid="player-view">
      {/*
       * The card is smaller where it stands above the heading, so the numbers
       * come up sooner. There it keeps the room the host leaves above it (a
       * screen's or a panel's 1rem) below it too, so it sits centred.
       */}
      <header className="flex flex-col items-center gap-4 @xl:flex-row @xl:items-start @xl:gap-6">
        <div className="zoom-75 @xl:zoom-100">
          <PlayerCard
            player={player}
            score={shownScore(rating)}
            attributes={membership?.attributes ?? {}}
          />
        </div>
        <Heading
          player={player}
          groupId={groupId}
          insights={insights}
          record={record}
          onOpenGames={openGames}
        />
      </header>

      {/*
       * At least a screen tall on a phone, so the tabs can always come to the
       * top (`useTabsInView`). The route itself keeps the scroll: its tab
       * changes navigate with `resetScroll: false`.
       */}
      <div ref={tabsTop} className="flex min-w-0 flex-col max-md:min-h-dvh">
        <Tabs
          label={intl.formatMessage({ id: 'profile.tabs' })}
          value={shownTab}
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
            <StatsTab playerId={player.id} groupId={groupId} />
          </TabPanel>
          <TabPanel value="avaliacoes">
            <ReviewsTab player={player} groupId={groupId} />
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
          {seesTies ? (
            <TabPanel value="afinidade">
              <AffinityTab
                groupId={groupId}
                playerId={player.id}
                editable={viewerStanding.can('ties.edit')}
              />
            </TabPanel>
          ) : null}
        </Tabs>
      </div>
    </div>
  )
}
