import { type Session } from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { FormattedMessage } from 'react-intl'
import { useSession } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { SessionHub } from '../-shared/session-hub'
import { TeamEditor } from '../-shared/team-editor/team-editor'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionDay } from '../-shared/use-session-day'
import { TeamLists } from './-index/team-lists'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/times/')({
  head: () => pageHead({ title: 'meta.session.teams.title' }),
  component: TeamsScreen,
})

function TeamsScreen() {
  const { sessionId } = Route.useParams()
  const session = useSession(sessionId)
  if (!session) return <NotFound />
  return <GuardedTeams session={session} />
}

function GuardedTeams({ session }: { session: Session }) {
  const access = useSessionAccess(session)
  if (access === 'visitor') return <NotFound />
  return access === 'member' ? <Teams session={session} /> : <OutsiderTeams session={session} />
}

function OutsiderTeams({ session }: { session: Session }) {
  const { play, squad } = useSessionDay(session)
  return (
    <SessionHub session={session} tab="teams" squad={squad}>
      <h2 className="sr-only">
        <FormattedMessage id="hub.teams" />
      </h2>
      <TeamLists teams={play.teams} squad={squad} />
    </SessionHub>
  )
}

function Teams({ session }: { session: Session }) {
  const day = useSessionDay(session)
  const navigate = useNavigate()
  const operates = day.can('board.operate') && session.status !== 'cancelled'
  return (
    <SessionHub session={session} tab="teams" squad={day.squad} fill>
      <h2 className="sr-only">
        <FormattedMessage id="hub.teams" />
      </h2>
      <TeamEditor
        day={day}
        fill
        editable={operates}
        /* The match is played in Dia do jogo, which only who runs the board opens. */
        onPlay={
          operates
            ? () => {
                void navigate({
                  to: '/app/pelada/$sessionId/campo',
                  params: { sessionId: session.id },
                })
              }
            : undefined
        }
      />
    </SessionHub>
  )
}
