import { type Session, type TeamDraftId } from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { FormattedMessage } from 'react-intl'
import { useSession, useTeamDrafts } from '@/lib/data'
import { NotFound } from '../../../-shared/not-found'
import { SessionHub } from '../-shared/session-hub'
import { TeamEditor } from '../-shared/team-editor/team-editor'
import { useSessionAccess } from '../-shared/use-session-access'
import { useSessionDay, type SessionDay } from '../-shared/use-session-day'
import { ByMatch, LiveByMatch } from './-index/by-match/by-match'
import { DraftEditor } from '../../../-shared/team-editor/drafts/draft-editor'
import { DraftsButton } from '../../../-shared/team-editor/drafts/drafts-button'
import { DraftsSheet } from '../../../-shared/team-editor/drafts/drafts-sheet'
import { useSessionDrafts } from './-index/session-drafts'
import { TeamLists } from './-index/team-lists'
import { TeamsSearch, type TeamsView } from './-index/view'
import { ViewSwitch } from './-index/view-switch'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/pelada/$sessionId/times/')({
  validateSearch: TeamsSearch,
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

/**
 * Which of the tab's two views shows, and the switch between them (design/
 * day-teams.md 1.3). Before the day's first match there is only the board and
 * no switch; once the day is over the tab opens on the matches, which are the
 * past it has become.
 */
function useTeamsView(day: SessionDay): { view: TeamsView; lead: ReactNode } {
  const { ver } = Route.useSearch()
  const navigate = useNavigate()
  const { session, play } = day
  const started = play.matches.some(
    (match) => match.status === 'live' || match.status === 'finished',
  )
  const finished = session.status === 'finished'
  const view: TeamsView = started ? (ver ?? (finished ? 'partidas' : 'agora')) : 'agora'
  const lead = started ? (
    <ViewSwitch
      value={view}
      finished={finished}
      onValueChange={(next) => {
        void navigate({
          to: '/app/pelada/$sessionId/times',
          params: { sessionId: session.id },
          search: { ver: next },
          replace: true,
        })
      }}
    />
  ) : undefined
  return { view, lead }
}

function OutsiderTeams({ session }: { session: Session }) {
  const day = useSessionDay(session)
  const { play, squad } = day
  const { view, lead } = useTeamsView(day)
  return (
    <SessionHub session={session} tab="teams" squad={squad}>
      <h2 className="sr-only">
        <FormattedMessage id="hub.teams" />
      </h2>
      {view === 'partidas' ? (
        <ByMatch day={day} lead={lead} operates={false} />
      ) : (
        <div className="flex flex-col gap-3">
          {lead === undefined ? null : <div className="flex">{lead}</div>}
          <TeamLists teams={play.teams} squad={squad} />
        </div>
      )}
    </SessionHub>
  )
}

function Teams({ session }: { session: Session }) {
  const day = useSessionDay(session)
  const navigate = useNavigate()
  const { view, lead: viewSwitch } = useTeamsView(day)
  const operates = day.can('board.operate') && session.status !== 'cancelled'
  /*
   * Drafts of the teams (design/day-teams.md section 7), for who may edit
   * them: one open draft takes the board's place, named in the address so it
   * can be reopened and left with Back.
   */
  const { rascunho } = Route.useSearch()
  const drafts = useTeamDrafts({ kind: 'session', sessionId: session.id })
  const sketch = useSessionDrafts(day)
  const [listing, setListing] = useState(false)
  const draft = operates ? drafts.find((row) => row.id === rascunho) : undefined

  function openDraft(draftId: TeamDraftId): void {
    setListing(false)
    void navigate({
      to: '/app/pelada/$sessionId/times',
      params: { sessionId: session.id },
      search: { rascunho: draftId },
    })
  }
  function closeDraft(): void {
    void navigate({
      to: '/app/pelada/$sessionId/times',
      params: { sessionId: session.id },
      search: { ver: 'agora' },
    })
  }

  const draftsEntry = operates ? (
    <DraftsButton
      count={drafts.length}
      active={draft !== undefined}
      onOpen={() => {
        setListing(true)
      }}
    />
  ) : undefined
  /* The switch is about the teams that exist: it is not drawn over a draft. */
  const lead =
    draft !== undefined || viewSwitch === undefined ? (
      draftsEntry
    ) : (
      <>
        {viewSwitch}
        {draftsEntry}
      </>
    )
  const board = draft !== undefined || view === 'agora'
  return (
    <SessionHub session={session} tab="teams" squad={day.squad} fill={board}>
      <h2 className="sr-only">
        <FormattedMessage id="hub.teams" />
      </h2>
      {operates ? (
        <DraftsSheet
          open={listing}
          onOpenChange={setListing}
          context={sketch.board.context}
          drafts={drafts}
          dayTeams={day.play.teams}
          blockedBy={sketch.use.blockedBy}
          squad={day.squad}
          openId={draft?.id}
          onOpen={openDraft}
        />
      ) : null}
      {draft !== undefined ? (
        <DraftEditor
          /* Another draft is another board: nothing of the last one's state carries over. */
          key={draft.id}
          board={sketch.board}
          use={sketch.use}
          draft={draft}
          count={drafts.length}
          lead={draftsEntry}
          onClose={closeDraft}
          onOpen={openDraft}
        />
      ) : board ? (
        <TeamEditor
          day={day}
          fill
          editable={operates}
          lead={lead}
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
      ) : session.status === 'live' ? (
        <LiveByMatch day={day} lead={lead} operates={operates} />
      ) : (
        <ByMatch day={day} lead={lead} operates={operates} />
      )}
    </SessionHub>
  )
}
