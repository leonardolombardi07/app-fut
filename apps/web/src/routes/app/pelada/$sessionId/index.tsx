import { type Attendance, type Player, type PlayerId, type Session } from '@repo/domain'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button, buttonClass } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import {
  addPlayers,
  answerSession,
  createInvite,
  finishSession,
  now,
  useGroup,
  useInvites,
  useMemberships,
  usePlayers,
  useSession,
  useVenues,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { NotFound } from '../../-shared/not-found'
import { PlayerRow } from '../../-shared/player-row'
import { Section } from '../../-shared/screen'
import { AnswerPanel, SessionSummary, sessionWhen } from '../../-shared/session-panel'
import { DaySummaryCard } from './-shared/day-summary'
import { DayTableCard } from './-shared/day-table'
import { KeeperCard } from './-shared/keeper-card'
import { SessionHub } from './-shared/session-hub'
import { useSessionAccess } from './-shared/use-session-access'
import { useSessionDay } from './-shared/use-session-day'
import { SessionEditor, Unanswered } from './-index/session-admin'

export const Route = createFileRoute('/app/pelada/$sessionId/')({
  component: SessionScreen,
})

function AddGuestSheet({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (guest: { firstName: string; lastName: string; goalkeeper: boolean }) => void
}) {
  const intl = useIntl()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [goalkeeper, setGoalkeeper] = useState(false)
  const [showError, setShowError] = useState(false)
  const valid = firstName.trim().length >= 1

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'session.addGuest.title' })}
      description={intl.formatMessage({ id: 'session.addGuest.description' })}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) {
            setShowError(true)
            return
          }
          onAdd({ firstName: firstName.trim(), lastName: lastName.trim(), goalkeeper })
          setFirstName('')
          setLastName('')
          setGoalkeeper(false)
          setShowError(false)
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label={intl.formatMessage({ id: 'person.firstName' })}
            value={firstName}
            maxLength={40}
            onChange={(event) => {
              setFirstName(event.target.value)
            }}
            autoComplete="off"
            data-testid="guest-name"
            {...(showError && !valid
              ? { error: intl.formatMessage({ id: 'person.firstName.error' }) }
              : {})}
          />
          <TextField
            label={intl.formatMessage({ id: 'person.lastName' })}
            hint={intl.formatMessage({ id: 'person.lastName.hint' })}
            value={lastName}
            maxLength={40}
            onChange={(event) => {
              setLastName(event.target.value)
            }}
            autoComplete="off"
            data-testid="guest-last-name"
          />
        </div>
        <Switch
          label={intl.formatMessage({ id: 'session.addGuest.goalkeeper' })}
          checked={goalkeeper}
          onCheckedChange={setGoalkeeper}
        />
        <Button type="submit" fullWidth data-testid="guest-submit">
          <FormattedMessage id="session.addGuest.submit" />
        </Button>
      </form>
    </Sheet>
  )
}

function RosterList({
  title,
  attendances,
  players,
  guests,
  numbered,
}: {
  title: string
  attendances: Attendance[]
  players: Map<PlayerId, Player>
  guests: Set<PlayerId>
  numbered: boolean
}) {
  const intl = useIntl()
  if (attendances.length === 0) return null
  return (
    <Section
      title={intl.formatMessage(
        { id: 'session.roster.titleCount' },
        { title, count: attendances.length },
      )}
    >
      <ol className="divide-y divide-border">
        {attendances.map((attendance, index) => {
          const player = players.get(attendance.playerId)
          if (!player) return null
          return (
            <PlayerRow
              key={attendance.id}
              player={player}
              detail={<FormattedMessage id={`position.${player.position}`} />}
              {...(numbered
                ? {
                    leading: (
                      <span className="w-5 text-center text-sm text-text-muted">{index + 1}</span>
                    ),
                  }
                : {})}
              {...(guests.has(player.id)
                ? {
                    trailing: (
                      <Badge>
                        <FormattedMessage id="role.guest" />
                      </Badge>
                    ),
                  }
                : {})}
            />
          )
        })}
      </ol>
    </Section>
  )
}

function SessionScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <SessionDetail session={session} />
}

function SessionDetail({ session }: { session: Session }) {
  const { id: sessionId, groupId } = session
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(groupId)
  const { viewer, can, roster, insights, play, squad } = useSessionDay(session)
  const access = useSessionAccess(session)
  const players = usePlayers()
  const venues = useVenues()
  const memberships = useMemberships(groupId)
  const invites = useInvites(groupId)
  const [guestOpen, setGuestOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  if (!group) return <NotFound />

  const guests = new Set(
    memberships.filter((membership) => membership.role === 'guest').map((m) => m.playerId),
  )
  const when = sessionWhen(intl, format, session)

  async function share() {
    if (!group) return
    const inviteId =
      invites.find((invite) => invite.sessionId === session.id)?.id ??
      (await createInvite({ groupId: group.id, sessionId: session.id, requires: 'nothing' }))
    if (inviteId === undefined) return
    const url = absoluteUrl(`/i/${inviteId}`)
    const outcome = await shareOrCopy({
      url,
      text: intl.formatMessage({ id: 'session.share.message' }, { group: group.name, when, url }),
    })
    if (outcome === 'copied') {
      setCopied(true)
      window.setTimeout(() => {
        setCopied(false)
      }, 2500)
    }
  }

  const empty = roster.confirmed.length + roster.waitlist.length + roster.out.length === 0
  const sessionInvite = invites.find((invite) => invite.sessionId === session.id)
  const manages = can('session.manage') && session.status !== 'cancelled'
  /* A day that has started may be written up and closed without ever opening the board. */
  const closable = manages && session.status !== 'finished' && session.startsAt <= now()
  const playing = play.matches.some((match) => match.status === 'live')

  return (
    <SessionHub
      session={session}
      tab="overview"
      actions={
        <IconButton
          label={intl.formatMessage({ id: 'session.share.copy' })}
          data-testid="session-share"
          onClick={() => {
            void share()
          }}
        >
          <Share2 aria-hidden="true" />
        </IconButton>
      }
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
              {group.name}
            </p>
            <SessionSummary
              session={session}
              roster={roster}
              venue={venues.find((venue) => venue.id === session.venueId)}
            />
            <AnswerPanel
              session={session}
              group={group}
              roster={roster}
              viewerId={viewer.playerId}
              insights={insights}
            />
          </Card>

          <p role="status" className={copied ? 'text-center text-sm font-semibold' : 'sr-only'}>
            {copied ? <FormattedMessage id="common.copied" /> : null}
          </p>

          {access === 'visitor' || play.day.detail === 'none' ? null : (
            <DaySummaryCard day={play.day} leaders={play.leaders} squad={squad} />
          )}
          {access === 'visitor' ? null : <DayTableCard table={play.table} />}
          <KeeperCard session={session} manages={manages} viewerId={viewer.playerId} />

          {closable ? (
            <Card className="flex flex-col gap-2" data-testid="how-was-it">
              <p className="font-semibold">
                <FormattedMessage id="session.howWasIt" />
              </p>
              <p className="text-sm text-text-muted">
                <FormattedMessage id="session.howWasIt.hint" />
              </p>
              <Link
                to="/app/pelada/$sessionId/partidas"
                params={{ sessionId }}
                data-testid="record-day"
                className={buttonClass({ fullWidth: true })}
              >
                <FormattedMessage id="session.howWasIt.record" />
              </Link>
              <Button
                variant="secondary"
                disabled={playing}
                data-testid="session-finish"
                onClick={() => {
                  void finishSession({ sessionId })
                }}
              >
                <FormattedMessage id="session.howWasIt.finish" />
              </Button>
            </Card>
          ) : null}

          {session.status === 'finished' ? (
            <Link
              to="/app/pelada/$sessionId/resenha"
              params={{ sessionId }}
              className={buttonClass({ fullWidth: true })}
            >
              <FormattedMessage id="session.recap.open" />
            </Link>
          ) : null}

          {manages && session.status !== 'finished' ? (
            <Section title={intl.formatMessage({ id: 'session.manage.title' })}>
              <Link
                to="/app/pelada/$sessionId/campo"
                params={{ sessionId }}
                data-testid="open-board"
                className={buttonClass({ fullWidth: true, size: 'court' })}
              >
                <FormattedMessage id="session.manage.board" />
              </Link>
              <p className="text-center text-sm text-text-muted">
                <FormattedMessage id="session.manage.boardHint" />
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  data-testid="add-guest"
                  onClick={() => {
                    setGuestOpen(true)
                  }}
                >
                  <FormattedMessage id="session.manage.addGuest" />
                </Button>
                <Link
                  to="/app/descobrir"
                  search={{ aba: 'reforcos' }}
                  className={buttonClass({ variant: 'secondary' })}
                >
                  <FormattedMessage id="session.manage.call" />
                </Link>
              </div>
              {session.status === 'scheduled' ? <SessionEditor session={session} /> : null}
              {sessionInvite ? (
                <Link
                  to="/i/$inviteId"
                  params={{ inviteId: sessionInvite.id }}
                  className={buttonClass({ variant: 'ghost', size: 'sm' })}
                >
                  <FormattedMessage id="session.share.preview" />
                </Link>
              ) : null}
            </Section>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {can('session.manage') && session.status === 'scheduled' ? (
            <Unanswered
              session={session}
              roster={roster}
              memberships={memberships}
              players={players}
            />
          ) : null}

          {empty ? (
            <EmptyState
              title={intl.formatMessage({ id: 'session.roster.empty' })}
              description={intl.formatMessage({ id: 'session.roster.emptyHint' })}
            />
          ) : (
            <>
              <RosterList
                title={intl.formatMessage({ id: 'session.roster.confirmed' })}
                attendances={roster.confirmed}
                players={players}
                guests={guests}
                numbered
              />
              <RosterList
                title={intl.formatMessage({ id: 'session.roster.waitlist' })}
                attendances={roster.waitlist}
                players={players}
                guests={guests}
                numbered
              />
              <RosterList
                title={intl.formatMessage({ id: 'session.roster.out' })}
                attendances={roster.out}
                players={players}
                guests={guests}
                numbered={false}
              />
            </>
          )}
        </div>
      </div>

      <AddGuestSheet
        open={guestOpen}
        onOpenChange={setGuestOpen}
        onAdd={(guest) => {
          /* Add the guest, then confirm them: two commands, the second only if the first held. */
          void addPlayers(
            {
              groupId,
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
            void answerSession({ sessionId, playerId, answer: 'in' })
          })
        }}
      />
    </SessionHub>
  )
}
