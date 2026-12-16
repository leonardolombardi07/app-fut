import {
  type GroupId,
  Instant,
  Markdown,
  MediaFileId,
  MediaId,
  MediaNoteId,
  isPlayEvent,
  type Match,
  type MatchEvent,
  type Media,
  type MediaFile,
  type MediaNote,
  PlayerId,
  type Session,
  type Competition,
  PersonId,
} from '@repo/domain'

/*
 * Photos of the invented group's last pelada and of its championship. Their
 * bytes are drawn scenes that ship as static files (`apps/web/public/seed-media`),
 * read by the browser's file store for a seeded id (`seedMediaPath`). Nothing here is real footage.
 */

const prefix = 'media-seed-'

/** Where the bytes of a seeded media file are served from. `undefined` for any other file. */
export function seedMediaPath(fileId: string): string | undefined {
  return fileId.startsWith(prefix) ? `/seed-media/${fileId}.jpg` : undefined
}

/** Each drawn scene's size in pixels and in bytes. */
const scenes = {
  1: { width: 1600, height: 900, size: 81_562 },
  2: { width: 1600, height: 900, size: 78_165 },
  3: { width: 1080, height: 1350, size: 87_156 },
  4: { width: 1600, height: 900, size: 80_787 },
  5: { width: 1600, height: 1200, size: 93_836 },
  6: { width: 1600, height: 900, size: 79_278 },
} as const
type Scene = keyof typeof scenes

type Rows = { mediaFiles: MediaFile[]; media: Media[]; mediaNotes: MediaNote[] }

const minute = 60_000

function at(time: number): Instant {
  return Instant.parse(new Date(time).toISOString())
}

export function createMediaSeed(input: {
  session: Session | undefined
  competition: Competition | undefined
  matches: readonly Match[]
  events: readonly MatchEvent[]
  /** Who posts them: an organizer and a player of the group. */
  organizer: PlayerId
  player: PlayerId
}): Rows {
  const rows: Rows = { mediaFiles: [], media: [], mediaNotes: [] }
  const { session, competition, organizer, player } = input

  function add(
    scene: Scene,
    groupId: GroupId,
    added: number,
    media: Omit<Media, 'id' | 'groupId' | 'source' | 'addedAt' | 'removedAt'>,
    notes: readonly Pick<MediaNote, 'x' | 'y' | 'text' | 'author'>[] = [],
  ): void {
    const { width, height, size } = scenes[scene]
    const fileId = MediaFileId.parse(`${prefix}${String(scene)}`)
    const id = MediaId.parse(`media-${String(scene)}`)
    rows.mediaFiles.push({
      id: fileId,
      owner: { kind: 'group', groupId },
      contentType: 'image/jpeg',
      size,
      uploadedBy: PlayerId.parse(media.addedBy),
      at: at(added),
    })
    rows.media.push({
      ...media,
      id,
      groupId,
      source: { kind: 'image', fileId, width, height },
      addedAt: at(added),
    })
    notes.forEach((note, index) => {
      rows.mediaNotes.push({
        ...note,
        id: MediaNoteId.parse(`${id}-note-${String(index + 1)}`),
        mediaId: id,
        at: at(added + (index + 1) * minute),
      })
    })
  }

  /** The first lines of play of a match that a photo could show: goals first. */
  function goalsOf(match: Match): MatchEvent[] {
    return input.events.filter(
      (event) => event.matchId === match.id && isPlayEvent(event) && event.type === 'goal',
    )
  }

  if (session !== undefined) {
    const played = input.matches.filter(
      (match) =>
        match.context.kind === 'session' &&
        match.context.sessionId === session.id &&
        match.status === 'finished',
    )
    const end = Date.parse(session.startsAt) + 3 * 60 * minute
    const context = { kind: 'session', sessionId: session.id } as const
    played.slice(0, 3).forEach((match, index) => {
      const goal = goalsOf(match)[0]
      const scorer = goal?.type === 'goal' ? goal.scorerId : undefined
      const scene = ([1, 2, 4] as const)[index] ?? 1
      add(
        scene,
        session.groupId,
        end + index * 10 * minute,
        {
          context,
          title: (['Golaço de fora da área', 'Defesa no reflexo', 'A virada'] as const)[index],
          match: {
            matchId: match.id,
            lines: goal === undefined ? [] : [{ eventId: goal.id }],
          },
          players: scorer === undefined ? [] : [scorer],
          addedBy: PersonId.parse(index === 1 ? player : organizer),
        },
        index === 0
          ? [
              { x: 0.62, y: 0.42, text: 'Olha onde a bola entrou', author: organizer },
              { x: 0.86, y: 0.3, text: 'Goleiro nem viu', author: player },
            ]
          : [],
      )
    })
    add(
      3,
      session.groupId,
      end + 40 * minute,
      {
        context,
        title: 'Resenha depois do jogo',
        description: Markdown.parse(
          'Todo mundo junto no fim da noite. **Quinta que vem tem mais.**',
        ),
        players: [organizer, player],
        addedBy: PersonId.parse(organizer),
      },
      [{ x: 0.5, y: 0.25, text: 'Time da vitória', author: organizer }],
    )
  }

  if (competition?.groupId !== undefined) {
    const groupId = competition.groupId
    const played = input.matches.filter(
      (match) =>
        match.context.kind === 'competition' &&
        match.context.competitionId === competition.id &&
        match.status === 'finished',
    )
    const context = { kind: 'competition', competitionId: competition.id } as const
    played.slice(-2).forEach((match, index) => {
      const goal = goalsOf(match)[0]
      const scene = ([5, 6] as const)[index] ?? 5
      const when = match.endedAt ?? match.startedAt ?? match.scheduledAt
      if (when === undefined) return
      add(scene, groupId, Date.parse(when) + 30 * minute, {
        context,
        title: (['Lance da rodada', 'Pênalti decisivo'] as const)[index],
        match: { matchId: match.id, lines: goal === undefined ? [] : [{ eventId: goal.id }] },
        players: [],
        addedBy: PersonId.parse(organizer),
      })
    })
  }
  return rows
}
