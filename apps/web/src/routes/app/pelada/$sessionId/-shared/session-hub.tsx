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
import { Suspense, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { SlideTackle } from '@/components/icons/slide-tackle'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { chipClass } from '@/components/ui/chip'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import {
  coreSubject,
  daySubject,
  useAskDayLedger,
  useGroup,
  useNamedVenues,
  useStanding,
  useViewer,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { GroupMark } from '../../../-shared/group-mark'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { BackLink } from '../../../-shared/back-link'
import { SessionLedgerBadge } from '../../../-shared/ledger/session-badge'
import { HubBar, chipIconClass, hubIconClass } from '../../../-shared/hub-bar'
import { foldAttribute, hubMoreUntil, hubShownFrom, hubTool } from '../../../-shared/hub-fold'
import { HubLevel } from '../../../-shared/hub-level'
import { NotFound } from '../../../-shared/not-found'
import { HubTitle } from '../../../-shared/hub-title'
import { PlacesButton } from '../../../-shared/places/places-button'
import { PlacesSummary } from '../../../-shared/places/places-summary'
import { ScrollTop } from '../../../-shared/scroll-top'
import { type Squad } from '../../../-shared/use-squad'
import { KeptDayButton } from '../../../-shared/queue/kept-day'
import { MoreTools } from './more-tools'
import { ParticipantsButton } from './presence/participants-button'
import { SessionReview } from './review/session-review'
import { TimesTrigger } from './session-times/times-trigger'
import { type SettingsSection } from './settings/settings-section'
import { ShareSession } from './session-share'
import { useSessionAccess, type SessionAccess } from './use-session-access'
import { StripArrows } from '@/components/ui/strip-arrows'
import { SessionTeamNames } from './session-team-names'

const settingsSheet = lazySheet(() =>
  import('./settings/settings-sheet').then((module) => module.SettingsSheet),
)

function revealInStrip(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/* The tools fold by the room the title block gets (the `title` container, `hubShownFrom`). */
const tool = hubTool
const shownFrom = hubShownFrom
const titleClass =
  'col-start-1 row-start-1 min-w-0 font-display text-xl leading-tight uppercase @lg/hub:text-2xl'

export type HubTab = 'overview' | 'matches' | 'teams' | 'players' | 'recap' | 'media' | 'ledger'

/** In the order of the phone's bar, whose first four are the day itself. */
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

/**
 * The day's numbers are about what everyone on the pitch did, so whoever
 * played sees them under Jogadores (without the group's attribute table);
 * the caixa is the group's money, for its people only. Someone hired from
 * outside sees what the read rules open to them: the day's own rows, not its
 * polls or media.
 */
const areasSeen: Record<SessionAccess, readonly HubTab[]> = {
  member: ['overview', 'matches', 'teams', 'players', 'recap', 'media', 'ledger'],
  keeper: ['overview', 'matches', 'teams', 'players', 'recap'],
  hired: [],
  participant: ['overview', 'matches', 'teams', 'players', 'recap'],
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

/** Each area is its own URL, so it can be shared and reloaded. */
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
  actions?: ReactNode
  /** The screen's squad, so the group's insights are read once per screen. */
  squad?: Squad | undefined
  /** The area takes exactly the screen's height on wide screens, as a board does. */
  fill?: boolean
  children: ReactNode
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const venues = useNamedVenues([daySubject(session.id), coreSubject(session.groupId)])
  const group = useGroup(session.groupId)
  const { can } = useStanding(session.groupId, viewer.playerId)
  /* Every area of the day may ask for its money (the badge, deleting it): one question, asked early. */
  useAskDayLedger(session.groupId, session.id, viewer.playerId)
  const [settings, setSettings] = useState<{ open: boolean; section: SettingsSection }>({
    open: false,
    section: 'general',
  })
  const access = useSessionAccess(session)
  const toolsRef = useRef<HTMLDivElement>(null)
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
  /* A day is a start and a duration: its end is never shown (architecture.md 18). */
  const lasts =
    session.durationMinutes === undefined ? null : (
      /* The duration gives way on a narrow title block: the line must leave the place its room. */
      <span className="@max-md/title:hidden">
        {dot}
        <FormattedMessage
          id="hub.lasts"
          values={{ duration: format.duration(session.durationMinutes) }}
        />
      </span>
    )

  /* The job is all the group opened to them: it lives on the keeper page, outside the hub. */
  if (access === 'hired') return <NotFound />

  return (
    <div className={cn('@container/hub', fill && 'md:flex md:h-dvh md:flex-col')}>
      {/* On a phone it scrolls away: with its chips it is too tall to keep. */}
      {/* The same plain header in every group: the group's colour is on its mark. */}
      <div className="z-20 shrink-0 border-b border-border bg-surface">
        <header>
          {/* Three rows at every width, as a championship's: the title and its tools, the facts, the areas. */}
          <div className="flex w-full flex-col md:gap-1 md:pb-2">
            <div className="flex min-h-14 min-w-0 flex-1 items-center gap-2 px-4 @lg/hub:min-h-16 @lg/hub:py-1 @2xl/hub:px-8">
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
              {/* A phone keeps the room for the title. */}
              {group ? <GroupMark group={group} className="@max-lg/hub:hidden" /> : null}
              <div className="hub-title @container/title min-w-0 flex-1">
                {/*
                  An unnamed day is named by its date; its hours go under it, so a
                  phone shows it whole. To an organizer that date is the way to
                  change it, a control already: it is not one that opens too.
                */}
                {session.name === undefined && manages ? (
                  <h1 className={titleClass} data-testid="hub-title">
                    <TimesTrigger
                      onOpen={() => {
                        openSettings('times')
                      }}
                      onIntent={settingsSheet.preload}
                    >
                      {format.date(session.startsAt)}
                    </TimesTrigger>
                  </h1>
                ) : (
                  <HubTitle
                    text={session.name ?? format.date(session.startsAt)}
                    cut="line"
                    className={titleClass}
                    testId="hub-title"
                  />
                )}
                {/*
                  The tools sit at the row's end, touching, so they read as one
                  group; what has no room folds into "..." (`shownFrom`).
                */}
                <div
                  ref={toolsRef}
                  className="col-start-3 row-start-1 flex shrink-0 items-center @lg/hub:col-start-2 @lg/hub:gap-0.5"
                  data-testid="hub-tools"
                >
                  <ShareSession session={session} />
                  {/* Someone from outside has no "..." to fold it into. */}
                  <span
                    {...foldAttribute('kept')}
                    className={organizer || access === 'member' ? shownFrom.kept : 'flex'}
                  >
                    <KeptDayButton sessionId={session.id} className={tool} />
                  </span>
                  {/* A called-off day keeps its cog: deleting it is in there. */}
                  {organizer ? (
                    <span {...foldAttribute('settings')} className={shownFrom.settings}>
                      <IconButton
                        label={intl.formatMessage({ id: 'rules.title' })}
                        data-testid="session-rules"
                        className={tool}
                        {...settingsSheet.intent}
                        onClick={() => {
                          openSettings('general')
                        }}
                      >
                        <Settings aria-hidden="true" />
                      </IconButton>
                    </span>
                  ) : null}
                  {organizer ? (
                    <span {...foldAttribute('review')} className={shownFrom.review}>
                      <SessionReview session={session} className={tool} />
                    </span>
                  ) : null}
                  {/* Someone from outside keeps who comes in sight: they have nothing else to fold. */}
                  <span
                    {...foldAttribute('participants')}
                    className={organizer || access === 'member' ? shownFrom.participants : 'flex'}
                  >
                    <ParticipantsButton session={session} />
                  </span>
                  {manages ? (
                    <span {...foldAttribute('places')} className={shownFrom.places}>
                      <PlacesButton
                        target={{ kind: 'session', session }}
                        open={{
                          onOpen: () => {
                            openSettings('places')
                          },
                          onIntent: settingsSheet.preload,
                        }}
                      />
                    </span>
                  ) : null}
                  {squad !== undefined && access === 'member' ? (
                    <span {...foldAttribute('level')} className={shownFrom.level}>
                      <HubLevel squad={squad} of="session" />
                    </span>
                  ) : null}
                  {organizer || access === 'member' ? (
                    <MoreTools
                      session={session}
                      organizer={organizer}
                      manages={manages}
                      squad={squad}
                      member={access === 'member'}
                      tools={toolsRef}
                      className={hubMoreUntil(
                        organizer,
                        squad !== undefined && access === 'member',
                        true,
                      )}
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
                {/*
                  One line under the title and the tools, the whole width: where
                  it does not fit, the places give way (their full list is a tap away).
                */}
                <div
                  className="col-span-3 col-start-1 row-start-2 flex min-h-5 min-w-0 items-center text-xs text-text-muted"
                  data-testid="hub-facts"
                >
                  {/* Once the day started, where it stands leads: the overview does not repeat it. */}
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
                  {/* A named day still says when it is, whole; its date is then the way to change it. */}
                  {session.name === undefined ? (
                    <span className="shrink-0">
                      {session.durationMinutes === undefined ? (
                        <FormattedMessage
                          id="hub.at"
                          values={{ time: format.time(session.startsAt) }}
                        />
                      ) : (
                        <FormattedMessage
                          id="hub.span"
                          values={{
                            start: format.time(session.startsAt),
                            duration: format.duration(session.durationMinutes),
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
                      className="shrink-0"
                    >
                      {when}
                      {lasts}
                    </TimesTrigger>
                  ) : (
                    <span className="shrink-0">
                      {when}
                      {lasts}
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
              className="scroll-strip hidden gap-1.5 overflow-x-auto px-4 md:flex @2xl/hub:px-8"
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
      </div>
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
