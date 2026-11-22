import { type Attendance, type Player, type PlayerId, type SessionId } from '@repo/domain'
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
  useGroup,
  useGroupInsights,
  useInvites,
  useMemberships,
  usePlayers,
  useRoster,
  useSession,
  useStanding,
  useVenues,
  useViewer,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { absoluteUrl, shareOrCopy } from '@/lib/share'
import { NotFound } from '../../-shared/not-found'
import { PlayerRow } from '../../-shared/player-row'
import { Screen, Section } from '../../-shared/screen'
import { AnswerPanel, SessionSummary, sessionWhen } from '../../-shared/session-panel'
import { SessionEditor, Unanswered } from './-index/session-admin'

export const Route = createFileRoute('/app/jogo/$sessionId/')({
  component: SessionScreen,
})

function AddGuestSheet({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (guest: { name: string; goalkeeper: boolean }) => void
}) {
  const intl = useIntl()
  const [name, setName] = useState('')
  const [goalkeeper, setGoalkeeper] = useState(false)
  const [showError, setShowError] = useState(false)
  const valid = name.trim().length >= 2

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
          onAdd({ name, goalkeeper })
          setName('')
          setGoalkeeper(false)
          setShowError(false)
        }}
      >
        <TextField
          label={intl.formatMessage({ id: 'session.addGuest.name' })}
          placeholder={intl.formatMessage({ id: 'session.addGuest.namePlaceholder' })}
          value={name}
          onChange={(event) => {
            setName(event.target.value)
          }}
          autoComplete="off"
          data-testid="guest-name"
          {...(showError && !valid
            ? { error: intl.formatMessage({ id: 'session.addGuest.error' }) }
            : {})}
        />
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
  return <SessionDetail sessionId={sessionId} groupId={session.groupId} />
}

function SessionDetail({
  sessionId,
  groupId,
}: {
  sessionId: SessionId
  groupId: NonNullable<ReturnType<typeof useSession>>['groupId']
}) {
  const intl = useIntl()
  const format = useFormat()
  const viewer = useViewer()
  const session = useSession(sessionId)
  const group = useGroup(groupId)
  const roster = useRoster(sessionId, session?.capacity ?? 0)
  const players = usePlayers()
  const venues = useVenues()
  const memberships = useMemberships(groupId)
  const invites = useInvites(groupId)
  const insights = useGroupInsights(groupId)
  const { can } = useStanding(groupId, viewer.playerId)
  const [guestOpen, setGuestOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  if (!session || !group) return <NotFound />

  const guests = new Set(
    memberships.filter((membership) => membership.role === 'guest').map((m) => m.playerId),
  )
  const when = sessionWhen(intl, format, session)

  async function share() {
    if (!session || !group) return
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

  return (
    <Screen
      kicker={group.name}
      title={intl.formatMessage({ id: 'session.title' })}
      back={{ to: '/app' }}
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
      <Card className="flex flex-col gap-4">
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

      {session.status === 'finished' ? (
        <Link
          to="/app/jogo/$sessionId/resenha"
          params={{ sessionId }}
          className={buttonClass({ fullWidth: true })}
        >
          <FormattedMessage id="session.recap.open" />
        </Link>
      ) : null}

      {can('session.manage') && session.status !== 'finished' ? (
        <Section title={intl.formatMessage({ id: 'session.manage.title' })}>
          <Link
            to="/app/jogo/$sessionId/quadra"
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
            <Link to="/app/descobrir" className={buttonClass({ variant: 'secondary' })}>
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

      {can('session.manage') && session.status === 'scheduled' ? (
        <Unanswered session={session} roster={roster} memberships={memberships} players={players} />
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

      <AddGuestSheet
        open={guestOpen}
        onOpenChange={setGuestOpen}
        onAdd={(guest) => {
          /* Add the guest, then confirm them: two commands, the second only if the first held. */
          void addPlayers({
            groupId,
            players: [
              {
                name: guest.name,
                ...(guest.goalkeeper ? { position: 'goalkeeper' as const } : {}),
              },
            ],
          }).then((added) => {
            const playerId = added?.[0]
            if (playerId === undefined) return
            setGuestOpen(false)
            void answerSession({ sessionId, playerId, answer: 'in' })
          })
        }}
      />
    </Screen>
  )
}
