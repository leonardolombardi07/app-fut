import {
  displayName,
  formationText,
  spotsOf,
  type CompetitionId,
  type PlayerId,
  type SessionId,
  type TeamId,
} from '@repo/domain'
import { useIntl } from 'react-intl'
import { useCompetition, useGroup, usePlayers, useSession } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { absoluteUrl } from '@/lib/share'
import { dot } from '@/lib/punctuation'
import { sessionWhen } from '../session-panel'
import { type BoardPlace } from '../team-board/board-place'
import { lineupText, type SharedTeam } from './lineup-text'
import { type ShareCard } from './share-image'
import { plain } from './send'
import { ShareSheet, type ShareChoices } from './share-sheet'
import { type LineupSource } from './share-lineups'
import { useTeamName } from '@/lib/team-label'

type SheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  source: LineupSource
}

/** Where a source belongs: a pelada day or a championship. */
function placeOf(source: LineupSource): BoardPlace {
  if (source.kind !== 'match') return source.place
  const { context } = source.match
  return context.kind === 'session'
    ? { kind: 'session', sessionId: context.sessionId }
    : { kind: 'championship', competitionId: context.competitionId }
}

/** The page the message links back to, under its place's own address. */
function pathOf(source: LineupSource, base: string, kind: BoardPlace['kind']): string {
  switch (source.kind) {
    case 'board':
      return `${base}/times`
    case 'team':
      return `${base}/times/${source.team.id}`
    case 'match':
      return `${base}/${kind === 'session' ? 'partidas' : 'jogos'}/${source.match.id}`
  }
}

/** Lineups shared as text: the sheet is the same for every source, its heading is its place's. */
export function LineupShareSheet(props: SheetProps) {
  const place = placeOf(props.source)
  return place.kind === 'session' ? (
    <SessionLineups {...props} sessionId={place.sessionId} />
  ) : (
    <ChampionshipLineups {...props} competitionId={place.competitionId} />
  )
}

function SessionLineups({ sessionId, ...props }: SheetProps & { sessionId: SessionId }) {
  const session = useSession(sessionId)
  if (!session) return null
  return <DayLineups {...props} session={session} />
}

function DayLineups({
  session,
  ...props
}: SheetProps & { session: NonNullable<ReturnType<typeof useSession>> }) {
  const intl = useIntl()
  const format = useFormat()
  const group = useGroup(session.groupId)
  const when = sessionWhen(intl, format, session)
  const heading = session.name ?? group?.name
  return (
    <Lineups
      {...props}
      heading={heading === undefined ? when : `${heading}${dot}${when}`}
      name={heading ?? when}
      when={heading === undefined ? undefined : when}
      path={pathOf(props.source, `/app/pelada/${session.id}`, 'session')}
    />
  )
}

function ChampionshipLineups({
  competitionId,
  ...props
}: SheetProps & { competitionId: CompetitionId }) {
  const competition = useCompetition(competitionId)
  if (!competition) return null
  return (
    <Lineups
      {...props}
      heading={competition.name}
      name={competition.name}
      when={undefined}
      path={pathOf(props.source, `/app/campeonatos/${competition.id}`, 'championship')}
    />
  )
}

function teamsOf(source: LineupSource): readonly SharedTeam[] {
  switch (source.kind) {
    case 'board':
      return source.teams
    case 'team':
      return [source.team]
    case 'match':
      return [source.home, source.away]
  }
}

function Lineups({
  open,
  onOpenChange,
  source,
  heading,
  name,
  when,
  path,
}: SheetProps & {
  heading: string
  /** The card's title and the line under it: the place, then when it is. */
  name: string
  when: string | undefined
  path: string
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const players = usePlayers()
  const teams = teamsOf(source)
  function nameOf(playerId: PlayerId): string {
    const player = players.get(playerId)
    return player === undefined ? '' : displayName(player)
  }
  /* A board's teams are picked; a team or a match shares exactly what it is. */
  const choices: ShareChoices<TeamId> | undefined =
    source.kind === 'board' && teams.length > 1
      ? {
          label: intl.formatMessage({ id: 'share.teams' }),
          options: teams.map((team) => ({ id: team.id, label: teamName(team) })),
          initial: teams.map((team) => team.id),
        }
      : undefined

  function text(chosen: ReadonlySet<TeamId>, url: string): string {
    const shown = choices === undefined ? teams : teams.filter((team) => chosen.has(team.id))
    const blocks = [
      intl.formatMessage({ id: 'share.text.lineups.head' }, { title: plain(heading) }),
      ...shown.map((team) => lineupText(intl, team, teamName(team), nameOf).join('\n')),
      intl.formatMessage({ id: 'share.text.link' }, { url }),
    ]
    return blocks.join('\n\n')
  }

  /* The pitch as the app draws it: each starter where they stand. */
  function card(chosen: ReadonlySet<TeamId>, url: string): ShareCard {
    const shown = choices === undefined ? teams : teams.filter((team) => chosen.has(team.id))
    return {
      kind: 'lineups',
      title: name,
      subtitle: when ?? intl.formatMessage({ id: 'share.image.lineups' }),
      teams: shown.map((team) => {
        const spots = spotsOf(team.lineup)
        return {
          name: teamName(team),
          colour: team.colours?.[0],
          formation: formationText(team.lineup.formation),
          places: team.lineup.slots.flatMap((playerId, slot) => {
            const spot = spots[slot]
            return playerId === null || spot === undefined
              ? []
              : [{ x: spot.x, y: spot.y, name: nameOf(playerId) }]
          }),
          bench:
            team.lineup.bench.length === 0
              ? undefined
              : intl.formatMessage(
                  { id: 'share.image.bench' },
                  { names: intl.formatList(team.lineup.bench.map(nameOf)) },
                ),
        }
      }),
      footer: url,
    }
  }

  return (
    <ShareSheet
      open={open}
      onOpenChange={onOpenChange}
      card={card}
      fileName="escalacoes.png"
      title={intl.formatMessage({
        id: teams.length === 1 ? 'share.lineup.title' : 'share.lineups.title',
      })}
      kicker={heading}
      choices={choices}
      text={text}
      url={absoluteUrl(path)}
      testId="share-lineups-sheet"
    />
  )
}
