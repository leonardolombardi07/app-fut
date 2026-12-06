import { sessionPlaces, type Session } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { Link } from '@tanstack/react-router'
import {
  CircleDollarSign,
  CornerUpLeft,
  Images,
  LayoutDashboard,
  ListOrdered,
  PartyPopper,
  Settings,
  Shield,
} from 'lucide-react'
import { Suspense, useState, type ComponentType, type ReactNode } from 'react'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { chipClass } from '@/components/ui/chip'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import { useGroup, useStanding, useVenues, useViewer } from '@/lib/data'
import { cn } from '@/lib/cn'
import { GroupMark, GroupPaint } from '../../../-shared/group-mark'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { BackLink } from '../../../-shared/back-link'
import { SessionLedgerBadge } from '../../../-shared/ledger/session-badge'
import { HubBar, chipIconClass, hubIconClass } from '../../../-shared/hub-bar'
import { PlacesButton } from '../../../-shared/places/places-button'
import { PlacesSummary } from '../../../-shared/places/places-summary'
import { ScrollTop } from '../../../-shared/scroll-top'
import { type Squad } from '../../../-shared/use-squad'
import { MoreTools } from './more-tools'
import { ParticipantsButton } from './presence/participants-button'
import { SessionReview } from './review/session-review'
import { SessionLevel } from './session-level'
import { TimesTrigger } from './session-times/times-trigger'
import { type SettingsSection } from './settings/settings-section'
import { ShareSession } from './session-share'
import { useSessionAccess, type SessionAccess } from './use-session-access'
import { StripArrows } from '@/components/ui/strip-arrows'
import { SessionTeamNames } from './session-team-names'

/* One sheet for every setting of the day, opened at the part the header's date, pin or cog names. */
const settingsSheet = lazySheet(() =>
  import('./settings/settings-sheet').then((module) => module.SettingsSheet),
)

/** The area open now is brought into view in the row of chips, never cut off. */
function revealInStrip(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/** The header's icons: a finger's 44px on a phone, one smaller size from there up. */
const tool = 'sm:size-9 [&>svg]:size-4.5'

export type HubTab = 'overview' | 'matches' | 'teams' | 'players' | 'recap' | 'media' | 'ledger'

/*
 * In the order of the phone's bar, whose first four are the day itself: the
 * resenha, the media and the caixa come after, under "Mais" there.
 */
const tabs = [
  {
    tab: 'overview',
    label: 'hub.overview',
    to: '/app/pelada/$sessionId',
    Icon: LayoutDashboard,
  },
  {
    tab: 'matches',
    label: 'hub.matches',
    to: '/app/pelada/$sessionId/partidas',
    Icon: ListOrdered,
  },
  { tab: 'teams', label: 'hub.teams', to: '/app/pelada/$sessionId/times', Icon: Shield },
  {
    tab: 'players',
    label: 'hub.players',
    to: '/app/pelada/$sessionId/jogadores',
    Icon: SlideTackle,
  },
  { tab: 'recap', label: 'hub.recap', to: '/app/pelada/$sessionId/resenha', Icon: PartyPopper },
  { tab: 'media', label: 'media.area', to: '/app/pelada/$sessionId/midia', Icon: Images },
  {
    tab: 'ledger',
    label: 'embedded.ledger',
    to: '/app/pelada/$sessionId/caixa',
    Icon: CircleDollarSign,
  },
] as const satisfies readonly {
  tab: HubTab
  label: MessageKey
  to: string
  Icon: ComponentType<{ className?: string; 'aria-hidden'?: 'true' }>
}[]

/*
 * The day's numbers are about what everyone on the pitch did, so whoever
 * played sees them under Jogadores (without the group's attribute table);
 * the caixa is the group's money, for its people only. The resenha is the
 * finished day's, for anyone who opens it.
 */
const areasSeen: Record<SessionAccess, readonly HubTab[]> = {
  member: ['overview', 'matches', 'teams', 'players', 'recap', 'media', 'ledger'],
  participant: ['overview', 'matches', 'teams', 'players', 'recap', 'media'],
  visitor: ['overview', 'recap'],
}

/** Whether a tab has anything to show on this day, whoever looks. */
function opens(tab: HubTab, session: Session, access: SessionAccess): boolean {
  switch (tab) {
    case 'recap':
      return session.status === 'finished'
    /* A called-off day has no numbers: someone from outside would find nothing here. */
    case 'players':
      return access === 'member' || session.status !== 'cancelled'
    case 'overview':
    case 'matches':
    case 'teams':
    case 'media':
    case 'ledger':
      return true
  }
}

/**
 * The frame of one session (a pelada): when, where and how it is played, and
 * its four areas as chips at the side, wrapping under the title where there is
 * no room. Each area is its own URL, so it can be shared and reloaded.
 */
export function SessionHub({
  session,
  tab,
  actions,
  squad,
  fill = false,
  children,
}: {
  session: Session
  /** `null` for a page reached from the overview, such as hiring a goalkeeper: no chip is current. */
  tab: HubTab | null
  /** Links of the area, at the far end of the header. */
  actions?: ReactNode
  /**
   * The screen's squad (`useSessionDay`, or `useSessionSquad` where a screen
   * needs nothing else of the day): the header shows the confirmed players'
   * average level from it, so the group's insights are read once per screen.
   */
  squad?: Squad | undefined
  /** The area takes exactly the screen's height on wide screens, as a board does. */
  fill?: boolean
  children: ReactNode
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const venues = useVenues()
  const group = useGroup(session.groupId)
  const { can } = useStanding(session.groupId, viewer.playerId)
  const [settings, setSettings] = useState<{ open: boolean; section: SettingsSection }>({
    open: false,
    section: 'general',
  })
  const access = useSessionAccess(session)
  const organizer = can('session.manage')
  const manages = organizer && session.status !== 'cancelled'
  const shownTabs = tabs.filter(
    (item) => areasSeen[access].includes(item.tab) && opens(item.tab, session, access),
  )
  const ledgerBadge = (
    /* Its own boundary: waiting for the caixa never holds up the header. */
    <Suspense fallback={null}>
      <SessionLedgerBadge session={session} />
    </Suspense>
  )

  function openSettings(section: SettingsSection): void {
    setSettings({ open: true, section })
  }
  const when = (
    <FormattedMessage
      id="hub.title"
      values={{ date: format.date(session.startsAt), time: format.time(session.startsAt) }}
    />
  )
  const until =
    session.endsAt === undefined ? null : (
      /* The end gives way on a narrow hub: the line must leave the icons their room. */
      <span className="@max-lg/hub:hidden">
        {dot}
        <FormattedMessage id="hub.until" values={{ time: format.time(session.endsAt) }} />
      </span>
    )

  return (
    <div className={cn('@container/hub', fill && 'md:flex md:h-dvh md:flex-col')}>
      {/* On a phone it scrolls away: with its chips it is too tall to keep. */}
      <GroupPaint
        colour={group?.colour}
        className="z-20 shrink-0 border-b border-border bg-surface"
      >
        <header>
          <div className="flex w-full flex-col md:gap-1 md:pb-2 @6xl/hub:flex-row @6xl/hub:items-center @6xl/hub:gap-6 @6xl/hub:py-2 @6xl/hub:pr-8">
            {/*
              One row on a phone (C12.24): the title over its facts, and at
              the end only sharing and "...", which holds the rest. From
              `@lg/hub` the day's tools sit right beside the title and the
              facts run under them all (`hub-title`). How it is played (team
              size, match length) lives in the settings.
            */}
            <div className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-4 py-1 @lg/hub:min-h-16 @2xl/hub:px-8">
              {/* A page reached from an area (hiring a goalkeeper) goes back to it; an area leaves the pelada. */}
              {tab === null ? (
                <BackLink to="/app/pelada/$sessionId" params={{ sessionId: session.id }} />
              ) : (
                <BackLink
                  leave={`/app/pelada/${session.id}`}
                  {...(access === 'member'
                    ? {
                        to: '/app/grupo/$groupId/peladas' as const,
                        params: { groupId: session.groupId },
                      }
                    : { to: '/app' as const })}
                />
              )}
              {/* A phone keeps the room for the title: the colour already says whose it is. */}
              {group ? <GroupMark group={group} onHeader className="@max-lg/hub:hidden" /> : null}
              <div className="hub-title min-w-0 flex-1">
                <h1
                  className={cn(
                    'col-start-1 row-start-1 min-w-0 font-display text-xl leading-tight uppercase @lg/hub:text-2xl',
                    /* The date as a trigger truncates inside, so its hit area is not clipped. */
                    (session.name !== undefined || !manages) && 'truncate',
                  )}
                  data-testid="hub-title"
                >
                  {/* An unnamed day is named by its date; its hours go under it, so a phone shows it whole. */}
                  {session.name ??
                    (manages ? (
                      <TimesTrigger
                        onOpen={() => {
                          openSettings('times')
                        }}
                        onIntent={settingsSheet.preload}
                      >
                        {format.date(session.startsAt)}
                      </TimesTrigger>
                    ) : (
                      format.date(session.startsAt)
                    ))}
                </h1>
                {/*
                  The day's tools: sharing, its settings (where deleting it is
                  too), the data assistant, who comes, where, how strong. On a
                  narrow hub all but sharing fold into "..." and sit at the
                  row's end, touching, so they read as one group.
                */}
                <div
                  className="col-start-3 row-span-2 row-start-1 flex shrink-0 items-center @lg/hub:col-start-2 @lg/hub:row-span-1 @lg/hub:gap-0.5"
                  data-testid="hub-tools"
                >
                  <ShareSession session={session} />
                  {/* A called-off day keeps its cog: deleting it is in there. */}
                  {organizer ? (
                    <IconButton
                      label={intl.formatMessage({ id: 'rules.title' })}
                      data-testid="session-rules"
                      className={cn(tool, '@max-lg/hub:hidden')}
                      {...settingsSheet.intent}
                      onClick={() => {
                        openSettings('general')
                      }}
                    >
                      <Settings aria-hidden="true" />
                    </IconButton>
                  ) : null}
                  {/* Someone from outside keeps who comes in sight: they have nothing else to fold. */}
                  <div
                    className={cn(
                      'flex items-center gap-0.5',
                      (organizer || access === 'member') && '@max-lg/hub:hidden',
                    )}
                  >
                    {organizer ? <SessionReview session={session} className={tool} /> : null}
                    <ParticipantsButton session={session} />
                    {manages ? (
                      <PlacesButton
                        target={{ kind: 'session', session }}
                        open={{
                          onOpen: () => {
                            openSettings('places')
                          },
                          onIntent: settingsSheet.preload,
                        }}
                      />
                    ) : null}
                    {squad !== undefined && access === 'member' ? (
                      <SessionLevel squad={squad} />
                    ) : null}
                  </div>
                  {organizer || access === 'member' ? (
                    <MoreTools
                      session={session}
                      organizer={organizer}
                      manages={manages}
                      squad={squad}
                      member={access === 'member'}
                      className="@lg/hub:hidden"
                      onSettings={() => {
                        openSettings('general')
                      }}
                      onPlaces={() => {
                        openSettings('places')
                      }}
                    />
                  ) : null}
                </div>
                {/*
                  An area's actions (the goleiro page's way to Geral) need a
                  wider row: on a phone the back arrow already goes there.
                */}
                {actions === undefined ? null : (
                  <div className="col-start-3 row-start-1 hidden shrink-0 items-center justify-self-end @lg/hub:flex">
                    {actions}
                  </div>
                )}
                {/* One line: where it does not fit, the places give way (their full list is a tap away). */}
                <div
                  className="col-start-1 row-start-2 flex min-h-5 min-w-0 items-center text-xs text-text-muted @lg/hub:col-span-3"
                  data-testid="hub-facts"
                >
                  {/* Once the day started, where it stands leads: the overview no longer repeats it. */}
                  {session.status === 'scheduled' ? null : (
                    <Badge
                      tone={
                        session.status === 'live'
                          ? 'positive'
                          : session.status === 'cancelled'
                            ? 'warning'
                            : 'neutral'
                      }
                      className="mr-2 shrink-0"
                    >
                      <span data-testid="hub-status">
                        <FormattedMessage id={`session.status.${session.status}`} />
                      </span>
                    </Badge>
                  )}
                  {/* A named day still says when it is; its date is then the way to change it. */}
                  {session.name === undefined ? (
                    <span className="shrink-0">
                      {session.endsAt === undefined ? (
                        <FormattedMessage
                          id="hub.at"
                          values={{ time: format.time(session.startsAt) }}
                        />
                      ) : (
                        <FormattedMessage
                          id="hub.span"
                          values={{
                            start: format.time(session.startsAt),
                            end: format.time(session.endsAt),
                          }}
                        />
                      )}
                    </span>
                  ) : manages ? (
                    <TimesTrigger
                      onOpen={() => {
                        openSettings('times')
                      }}
                      onIntent={settingsSheet.preload}
                      className="@lg/hub:shrink-0"
                    >
                      {when}
                      {until}
                    </TimesTrigger>
                  ) : (
                    <span className="min-w-0 truncate @lg/hub:shrink-0">
                      {when}
                      {until}
                    </span>
                  )}
                  {/* Apart from the date, so "+1" is never cut off with it. */}
                  {venues.some((row) => row.id === session.venueId) ? (
                    <>
                      <span className="whitespace-pre">{dot}</span>
                      <PlacesSummary
                        places={sessionPlaces(session)}
                        venues={venues}
                        main="default"
                      />
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            {/*
              On a phone the areas are the bottom bar instead (`HubBar`). One
              row that scrolls, with arrows, so the header never grows a row.
            */}
            <nav
              aria-label={intl.formatMessage({ id: 'hub.areas' })}
              className="scroll-strip hidden gap-1.5 overflow-x-auto px-4 md:flex @2xl/hub:px-8 @6xl/hub:px-0"
            >
              {shownTabs.map((item) => (
                <Link
                  key={item.tab}
                  to={item.to}
                  params={{ sessionId: session.id }}
                  /* A move between areas is not a step back: the header's arrow and the browser's leave the hub. */
                  replace
                  /* The router would call Geral current under every area: the hub says which is. */
                  activeOptions={{ exact: true }}
                  aria-current={item.tab === tab ? 'page' : undefined}
                  ref={item.tab === tab ? revealInStrip : undefined}
                  data-testid={`tab-${item.tab}`}
                  className={chipClass(item.tab === tab)}
                >
                  <item.Icon aria-hidden="true" className={chipIconClass} />
                  <FormattedMessage id={item.label} />
                  {item.tab === 'ledger' ? ledgerBadge : null}
                </Link>
              ))}
              <StripArrows />
            </nav>
          </div>
        </header>
      </GroupPaint>
      <main
        data-hub-main=""
        className={cn(
          'pb-nav flex w-full flex-col gap-4 px-4 pt-4 @2xl/hub:px-8 md:pb-10',
          fill && 'md:min-h-0 md:flex-1 md:overflow-y-auto md:pb-3',
        )}
      >
        <SessionTeamNames sessionId={session.id}>{children}</SessionTeamNames>
      </main>
      {fill ? null : <ScrollTop />}
      <HubBar
        label={intl.formatMessage({ id: 'hub.areas' })}
        items={shownTabs.map((item) => ({
          id: item.tab,
          label: intl.formatMessage({ id: item.label }),
          icon: <item.Icon aria-hidden="true" className={hubIconClass} />,
          link: { to: item.to, params: { sessionId: session.id } },
          current: item.tab === tab,
          ...(item.tab === 'ledger' ? { badge: ledgerBadge } : {}),
        }))}
        leave={
          access === 'member'
            ? {
                label: intl.formatMessage({ id: 'hub.group.back' }),
                icon: <CornerUpLeft aria-hidden="true" className={hubIconClass} />,
                link: { to: '/app/grupo/$groupId', params: { groupId: session.groupId } },
              }
            : undefined
        }
      />
      <settingsSheet.Sheet
        open={settings.open}
        onOpenChange={(open) => {
          setSettings({ ...settings, open })
        }}
        session={session}
        section={settings.section}
        onSectionChange={(section) => {
          setSettings({ ...settings, section })
        }}
      />
    </div>
  )
}
