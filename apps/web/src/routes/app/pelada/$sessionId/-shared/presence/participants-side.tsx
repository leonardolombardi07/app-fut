import {
  displayName,
  type Attendance,
  type Player,
  type PlayerId,
  type Session,
  type SessionId,
} from '@repo/domain'
import { Plus, Search, UserMinus, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/cn'
import {
  addPlayers,
  answerSession,
  useMemberships,
  usePlayers,
  useRoster,
  useSession,
  useStanding,
  useViewer,
} from '@/lib/data'
import { useOpenSide } from '../../../../-shared/player-peek'
import {
  PlayerSearch,
  type Candidate,
  type CandidateGroup,
} from '../../../../-shared/player-add/player-search'
import { PlayerRow } from '../../../../-shared/player-row'
import { Section } from '../../../../-shared/screen'
import { SideView } from '../../../../-shared/side-view'
import { AddGuestSheet } from './add-guest-sheet'
import { FillCount } from './fill'

/*
 * The list of who is going, beside the screen, from wherever a pelada shows
 * it: the header's count, the overview, the board (Quadro and Campo), the data
 * assistant. One panel under one key, so opening it again from elsewhere
 * draws the same view fresh. It reads the day itself: what it opens with is
 * kept while it is open, so nothing it shows may come from the opener.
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

/** Accents and case do not matter when looking for a name. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

type Row = { player: Player; attendance: Attendance | undefined }

/**
 * Built for filling a pelada: the count and how full it is, a search that
 * puts anyone of the group on the list (or someone new), and a box to tick
 * or untick per person. Ticking is an answer for them, so it is confirmed
 * by the API before it shows and is not undone (architecture.md section 19).
 * Whoever does not run the day sees the same lists without the boxes.
 */
function Participants({ session, onClose }: { session: Session; onClose: () => void }) {
  const intl = useIntl()
  const viewer = useViewer()
  const { can } = useStanding(session.groupId, viewer.playerId)
  const roster = useRoster(session.id, session.capacity)
  const players = usePlayers()
  const memberships = useMemberships(session.groupId)
  /*
   * Only an organizer answers for someone: while answers are open, and later
   * to put a live or finished day's list right.
   */
  const answers = can('session.manage') && session.status !== 'cancelled'
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState('')
  const [adding, setAdding] = useState('')
  const [creating, setCreating] = useState(false)
  const [guestOpen, setGuestOpen] = useState(false)
  /* Answers on their way: the box waits for the API instead of guessing. */
  const [pending, setPending] = useState<ReadonlySet<PlayerId>>(() => new Set())

  const full = session.capacity !== undefined && roster.confirmed.length >= session.capacity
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

  const words = plain(filter)
    .split(/\s+/)
    .filter((word) => word !== '')
  function shown(rows: readonly Row[]): Row[] {
    if (words.length === 0) return [...rows]
    return rows.filter((row) => {
      const name = plain(displayName(row.player))
      return words.every((word) => name.includes(word))
    })
  }

  function answer(playerId: PlayerId, going: boolean): void {
    setPending((current) => new Set(current).add(playerId))
    void answerSession({
      sessionId: session.id,
      playerId,
      answer: going ? 'in' : 'out',
    }).then(() => {
      setPending((current) => {
        const next = new Set(current)
        next.delete(playerId)
        return next
      })
    })
  }

  /* Someone the group does not have yet, named as typed, then on the list: two writes. */
  async function create(name: string): Promise<boolean> {
    const [firstName = name, ...rest] = name.split(/\s+/)
    const lastName = rest.join(' ')
    const added = await addPlayers(
      {
        groupId: session.groupId,
        players: [{ firstName, ...(lastName === '' ? {} : { lastName }) }],
      },
      /* Their answer follows, and undoing the first of the two would leave half. */
      { undoable: false },
    )
    const playerId = added?.[0]
    if (playerId === undefined) return false
    return answerSession({ sessionId: session.id, playerId, answer: 'in' })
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
          const name = displayName(player)
          return (
            <PlayerRow
              key={player.id}
              player={player}
              detail={<FormattedMessage id={`position.${player.position}`} />}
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
                  {answers ? (
                    <ListToggle
                      name={name}
                      going={going}
                      busy={pending.has(player.id)}
                      testId={`participants-${going ? 'remove' : 'add'}-${player.id}`}
                      onToggle={() => {
                        answer(player.id, !going)
                      }}
                    />
                  ) : null}
                </>
              }
            />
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
              confirmed={roster.confirmed.length}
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
            <IconButton
              label={intl.formatMessage({ id: 'participants.new' })}
              data-testid="participants-new"
              onClick={() => {
                setGuestOpen(true)
              }}
            >
              <Plus aria-hidden="true" className="size-5" />
            </IconButton>
          ) : null}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {searching ? (
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              autoFocus
              value={filter}
              aria-label={intl.formatMessage({ id: 'participants.search' })}
              placeholder={intl.formatMessage({ id: 'participants.search.placeholder' })}
              data-testid="participants-search"
              onChange={(event) => {
                setFilter(event.target.value)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || filter !== '') return
                setSearching(false)
              }}
              className="min-h-11 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-base text-text outline-none placeholder:text-text-muted focus:border-action md:min-h-10 md:text-sm"
            />
          </div>
        ) : answers ? (
          <div className="flex flex-col gap-2" data-testid="participants-add">
            <PlayerSearch
              label={intl.formatMessage({ id: 'participants.add' })}
              placeholder={intl.formatMessage({ id: 'participants.add.placeholder' })}
              emptyText={intl.formatMessage({ id: 'playerAdd.empty.create' })}
              groups={candidates}
              query={adding}
              onQueryChange={setAdding}
              onPick={(playerId) => {
                answer(playerId, true)
              }}
              testId="participants-add"
            />
            {typed === '' ? null : (
              <Button
                variant="secondary"
                size="sm"
                className="self-start"
                pending={creating}
                data-testid="participants-add-new"
                onClick={() => {
                  setCreating(true)
                  void create(typed).then((added) => {
                    setCreating(false)
                    if (added) setAdding('')
                  })
                }}
              >
                <UserPlus aria-hidden="true" className="size-4" />
                <FormattedMessage id="playerAdd.new" />
              </Button>
            )}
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
        open={guestOpen}
        onOpenChange={setGuestOpen}
        onAdd={(guest) => {
          void addPlayers(
            {
              groupId: session.groupId,
              players: [
                {
                  firstName: guest.firstName,
                  ...(guest.lastName === '' ? {} : { lastName: guest.lastName }),
                  ...(guest.goalkeeper ? { position: 'goalkeeper' as const } : {}),
                },
              ],
            },
            /* Their answer follows, and undoing the first of the two would leave half. */
            { undoable: false },
          ).then((added) => {
            const playerId = added?.[0]
            if (playerId === undefined) return
            setGuestOpen(false)
            void answerSession({ sessionId: session.id, playerId, answer: 'in' })
          })
        }}
      />
    </SideView>
  )
}

/**
 * Takes someone off the list, or puts them on it, in one tap as big as a
 * thumb: what it does is its icon and its name, never a box to read.
 */
function ListToggle({
  name,
  going,
  busy,
  testId,
  onToggle,
}: {
  name: string
  going: boolean
  busy: boolean
  testId: string
  onToggle: () => void
}) {
  const intl = useIntl()
  const label = intl.formatMessage(
    { id: going ? 'participants.remove' : 'participants.put' },
    { name },
  )
  return (
    <IconButton
      label={label}
      disabled={busy}
      aria-busy={busy}
      data-testid={testId}
      className={cn(
        '-my-1 -mr-2 text-text-muted',
        going ? 'hover:text-danger' : 'hover:text-positive',
      )}
      onClick={onToggle}
    >
      {going ? (
        <UserMinus aria-hidden="true" className="size-5" />
      ) : (
        <UserPlus aria-hidden="true" className="size-5" />
      )}
    </IconButton>
  )
}
