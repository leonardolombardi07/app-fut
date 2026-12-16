import {
  displayName,
  fillOf,
  type Attendance,
  type Player,
  type PlayerId,
  type Session,
  type SessionId,
} from '@repo/domain'
import { Search, UserPlus } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import {
  answerSession,
  coreSubject,
  daySubject,
  useMemberships,
  usePlayers,
  useRoster,
  useSession,
  useInGroup,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useOpenSide } from '../../../../-shared/player-peek'
import {
  PlayerSearch,
  type Candidate,
  type CandidateGroup,
} from '../../../../-shared/player-add/player-search'
import { AddToGroupButton } from '../../../../-shared/participants/add-to-group'
import { ListToggle } from '../../../../-shared/participants/list-toggle'
import { NameFilter, filterWords, nameMatches } from '../../../../-shared/participants/name-filter'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'
import { SideView } from '../../../../-shared/side-view'
import { AddGuestSheet } from './add-guest-sheet'
import { FillCount } from './fill'
import { MoreSpots } from './more-spots'

/*
 * One panel under one key, so opening it again from elsewhere draws the same
 * view fresh. It reads the day itself: what it opens with is kept while it is
 * open, so nothing it shows may come from the opener.
 */

/** Opens the participants panel, or `undefined` outside the signed-in shell. */
export function useOpenParticipants(sessionId: SessionId): (() => void) | undefined {
  const openSide = useOpenSide()
  if (openSide === undefined) return undefined
  return function open() {
    openSide(`participants:${sessionId}`, (close) => (
      <ParticipantsSide sessionId={sessionId} onClose={close} />
    ))
  }
}

export function ParticipantsSide({
  sessionId,
  onClose,
}: {
  sessionId: SessionId
  onClose: () => void
}) {
  const session = useSession(sessionId)
  if (session === undefined) return null
  return <Participants session={session} onClose={onClose} />
}

type Row = { player: Player; attendance: Attendance | undefined }

/**
 * Ticking is an answer for them (`answerSession`, not presence), so it is
 * confirmed by the API before it shows (architecture.md 9).
 */
function Participants({ session, onClose }: { session: Session; onClose: () => void }) {
  const intl = useIntl()
  const viewer = useViewer()
  const { can } = useStanding(session.groupId, viewer.playerId)
  /* From outside the group a position not on someone's own card is not known, never "none". */
  const inGroup = useInGroup(session.groupId)
  const roster = useRoster(session.id, session.capacity)
  const players = usePlayers([daySubject(session.id), coreSubject(session.groupId)])
  const memberships = useMemberships(session.groupId)
  /* Only an organizer answers for someone, also to put a live or finished day's list right. */
  const answers = can('session.manage') && session.status !== 'cancelled'
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState('')
  const [adding, setAdding] = useState('')
  /* The full add sheet, with the name typed in the search when it came from there. */
  const [guest, setGuest] = useState<{ open: boolean; name: string }>({ open: false, name: '' })
  /* Answers on their way: the box waits for the API instead of guessing. */
  const [pending, setPending] = useState<ReadonlySet<PlayerId>>(() => new Set())
  /* Taking off a place booked through a call reopens the call: it asks first (C30.16). */
  const [releasing, setReleasing] = useState<PlayerId | null>(null)

  const fill = fillOf(roster)
  /* A booked place is on top of the capacity: only the others fill it. */
  const full = session.capacity !== undefined && fill.taken >= session.capacity
  /* Who may be put on the list: a visitor came through a call, and comes back only through it. */
  const members = useMemo(() => new Set(memberships.map((row) => row.playerId)), [memberships])
  const guests = useMemo(
    () => new Set(memberships.filter((row) => row.role === 'guest').map((row) => row.playerId)),
    [memberships],
  )

  const lists = useMemo(() => {
    const collator = new Intl.Collator(intl.locale)
    function rows(attendances: readonly Attendance[]): Row[] {
      return attendances.flatMap((attendance) => {
        const player = players.get(attendance.playerId)
        return player ? [{ player, attendance }] : []
      })
    }
    const answered = new Set(
      [...roster.confirmed, ...roster.waitlist, ...roster.out].map((row) => row.playerId),
    )
    const unanswered = memberships
      .filter((membership) => !answered.has(membership.playerId))
      .flatMap((membership): Row[] => {
        const player = players.get(membership.playerId)
        return player ? [{ player, attendance: undefined }] : []
      })
      .sort((a, b) => collator.compare(displayName(a.player), displayName(b.player)))
    return {
      confirmed: rows(roster.confirmed),
      waitlist: rows(roster.waitlist),
      out: rows(roster.out),
      unanswered,
    }
  }, [intl.locale, roster, memberships, players])

  const candidates = useMemo((): readonly CandidateGroup[] => {
    if (!answers) return []
    const collator = new Intl.Collator(intl.locale)
    const waiting = new Set(roster.waitlist.map((row) => row.playerId))
    const out = new Set(roster.out.map((row) => row.playerId))
    const confirmed = new Set(roster.confirmed.map((row) => row.playerId))
    const people = memberships
      .flatMap((membership): Candidate[] => {
        if (confirmed.has(membership.playerId)) return []
        const player = players.get(membership.playerId)
        if (!player) return []
        const onList = waiting.has(player.id)
        return [
          {
            player,
            name: displayName(player),
            detail: intl.formatMessage({
              id: onList
                ? 'participants.add.waitlist'
                : out.has(player.id)
                  ? 'participants.add.out'
                  : 'participants.add.unanswered',
            }),
            /* An "in" again changes nothing for who already waits. */
            disabled: onList,
          },
        ]
      })
      .sort((a, b) => collator.compare(a.name, b.name))
    return [
      {
        key: 'others',
        label: intl.formatMessage({
          id: full ? 'participants.add.full' : 'participants.add.others',
        }),
        people,
      },
    ]
  }, [answers, full, intl, roster, memberships, players])

  const words = filterWords(filter)
  function shown(rows: readonly Row[]): Row[] {
    return rows.filter((row) => nameMatches(row.player, words))
  }

  function answer(playerId: PlayerId, going: boolean): void {
    setPending((current) => new Set(current).add(playerId))
    void answerSession({
      sessionId: session.id,
      playerId,
      answer: going ? 'in' : 'out',
    }).then(() => {
      setReleasing(null)
      setPending((current) => {
        const next = new Set(current)
        next.delete(playerId)
        return next
      })
    })
  }

  const confirmed = shown(lists.confirmed)
  const waitlist = shown(lists.waitlist)
  const out = shown(lists.out)
  const unanswered = answers ? shown(lists.unanswered) : []
  const others = waitlist.length + out.length + unanswered.length > 0
  const two = others && (confirmed.length > 0 || words.length === 0)
  const nobody = lists.confirmed.length + lists.waitlist.length + lists.out.length === 0 && !answers
  const typed = adding.trim()

  function list(
    key: 'confirmed' | 'waitlist' | 'out' | 'unanswered',
    title: string,
    rows: readonly Row[],
  ) {
    const numbered = key === 'confirmed' || key === 'waitlist'
    const items = (
      <ol className="divide-y divide-border" data-testid={`participants-${key}`}>
        {rows.map(({ player, attendance }) => {
          /* Positions are the list's, not the filter's. */
          const place =
            key === 'confirmed'
              ? lists.confirmed.findIndex((row) => row.player.id === player.id)
              : lists.waitlist.findIndex((row) => row.player.id === player.id)
          const going = attendance?.answer === 'in'
          const booked = going && attendance.booked !== undefined
          const name = displayName(player)
          const toggles = going || members.has(player.id)
          return (
            <Fragment key={player.id}>
              <PlayerRow
                player={player}
                {...(inGroup || player.position !== undefined
                  ? { detail: <FormattedMessage id={`position.${player.position ?? 'none'}`} /> }
                  : {})}
                {...(numbered
                  ? {
                      leading: (
                        <span className="w-5 shrink-0 text-center text-sm text-text-muted tabular-nums">
                          {place + 1}
                        </span>
                      ),
                    }
                  : {})}
                trailing={
                  <>
                    {guests.has(player.id) ? (
                      <Badge>
                        <FormattedMessage id="role.guest" />
                      </Badge>
                    ) : null}
                    {answers && toggles ? (
                      <ListToggle
                        label={intl.formatMessage(
                          { id: going ? 'participants.remove' : 'participants.put' },
                          { name },
                        )}
                        going={going}
                        busy={pending.has(player.id)}
                        testId={`participants-${going ? 'remove' : 'add'}-${player.id}`}
                        onToggle={() => {
                          if (booked) setReleasing(player.id)
                          else answer(player.id, !going)
                        }}
                      />
                    ) : null}
                  </>
                }
              />
              {releasing === player.id ? (
                <li
                  className="flex flex-col gap-2 rounded-xl border border-border p-3 @md:flex-row @md:items-center"
                  data-testid={`participants-release-${player.id}`}
                >
                  <p className="flex-1 text-sm">
                    <FormattedMessage id="participants.booked.sure" values={{ name }} />
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setReleasing(null)
                      }}
                    >
                      <FormattedMessage id="hire.mine.keep" />
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      pending={pending.has(player.id)}
                      data-testid={`participants-release-confirm-${player.id}`}
                      onClick={() => {
                        answer(player.id, false)
                      }}
                    >
                      <FormattedMessage id="participants.booked.release" />
                    </Button>
                  </div>
                </li>
              ) : null}
            </Fragment>
          )
        })}
      </ol>
    )
    /* Who is in leads, under the count that says how full the day is: always there, even at 0. */
    if (key === 'confirmed') {
      return words.length > 0 && rows.length === 0 ? null : (
        <section className="flex flex-col gap-2">
          <h2 className="flex items-baseline">
            <FillCount
              confirmed={fill.taken}
              booked={fill.booked}
              capacity={session.capacity}
              className="tracking-wide uppercase"
            />
          </h2>
          {rows.length === 0 ? null : items}
        </section>
      )
    }
    if (rows.length === 0) return null
    return (
      <Section
        title={intl.formatMessage(
          { id: 'session.roster.titleCount' },
          { title, count: rows.length },
        )}
      >
        {/* Waiting means the list is full: the way to make room sits with those who wait. */}
        {key === 'waitlist' && answers && session.capacity !== undefined ? (
          <MoreSpots
            session={session}
            capacity={session.capacity}
            waiting={lists.waitlist.length}
          />
        ) : null}
        {items}
      </Section>
    )
  }

  return (
    <SideView
      title={intl.formatMessage({ id: 'board.participants' })}
      onClose={onClose}
      testId="participants-side"
      column
      actions={
        <>
          <IconButton
            label={intl.formatMessage({
              id: searching ? 'participants.search.close' : 'participants.search',
            })}
            aria-pressed={searching}
            data-testid="participants-search-toggle"
            onClick={() => {
              setSearching(!searching)
              setFilter('')
            }}
          >
            <Search aria-hidden="true" className="size-5" />
          </IconButton>
          {answers ? (
            <AddToGroupButton
              testId="participants-new"
              onClick={() => {
                setGuest({ open: true, name: '' })
              }}
            />
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {searching ? (
          <NameFilter
            value={filter}
            onChange={setFilter}
            onClose={() => {
              setSearching(false)
            }}
            label={intl.formatMessage({ id: 'participants.search' })}
            placeholder={intl.formatMessage({ id: 'participants.search.placeholder' })}
            testId="participants-search"
          />
        ) : answers ? (
          <div className="flex flex-col gap-2" data-testid="participants-add">
            <PlayerSearch
              label={intl.formatMessage({ id: 'participants.add' })}
              placeholder={intl.formatMessage({ id: 'participants.add.placeholder' })}
              emptyText={intl.formatMessage({ id: 'participants.add.none' })}
              groups={candidates}
              query={adding}
              onQueryChange={setAdding}
              onPick={(playerId) => {
                answer(playerId, true)
              }}
              testId="participants-add"
            />
            <Button
              variant="secondary"
              size="sm"
              className="self-start max-md:min-h-11"
              data-testid="participants-add-new"
              onClick={() => {
                setGuest({ open: true, name: typed })
              }}
            >
              <UserPlus aria-hidden="true" className="size-4" />
              <FormattedMessage id="participants.addToGroup" />
            </Button>
            {full ? (
              <p className="text-xs text-text-muted">
                <FormattedMessage id="participants.full" />
              </p>
            ) : null}
          </div>
        ) : null}

        {nobody ? (
          <EmptyState
            title={intl.formatMessage({ id: 'session.roster.empty' })}
            description={intl.formatMessage({ id: 'session.roster.emptyHint' })}
          />
        ) : null}
        {words.length > 0 && confirmed.length === 0 && !others ? (
          <p className="text-sm text-text-muted" role="status">
            <FormattedMessage id="participants.search.empty" />
          </p>
        ) : null}

        {/* Two columns once the panel is wide (opened to the whole screen, or widened). */}
        <div className={cn('grid grid-cols-1 items-start gap-6', two && '@2xl:grid-cols-2')}>
          {list('confirmed', intl.formatMessage({ id: 'session.roster.confirmed' }), confirmed)}
          {others ? (
            <div className="flex min-w-0 flex-col gap-6">
              {list('waitlist', intl.formatMessage({ id: 'session.roster.waitlist' }), waitlist)}
              {list('unanswered', intl.formatMessage({ id: 'session.unanswered' }), unanswered)}
              {list('out', intl.formatMessage({ id: 'session.roster.out' }), out)}
            </div>
          ) : null}
        </div>
      </div>
      <AddGuestSheet
        groupId={session.groupId}
        open={guest.open}
        onOpenChange={(open) => {
          setGuest({ ...guest, open })
        }}
        initialName={guest.name}
        onAdded={(playerId) => {
          setAdding('')
          void answerSession({ sessionId: session.id, playerId, answer: 'in' })
        }}
      />
    </SideView>
  )
}
