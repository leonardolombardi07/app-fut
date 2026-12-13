import { type Media, type MediaId, type Player, type PlayerId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Image as ImageIcon, MessageSquare, Play } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { cupSubject, daySubject, mediaUrl, thumbnailOf, usePlayers } from '@/lib/data'
import { cn } from '@/lib/cn'
import { dot, minuteText } from '@/lib/punctuation'
import { Faces } from '../stats/faces'
import { clockOf, type MediaScope } from './scope'
import { openSearch } from './viewer-search'

/** Without a title of its own: the line it shows, else its match. */
export function useMediaTitle(scope: Pick<MediaScope, 'matches'>) {
  const intl = useIntl()
  return function titleOf(media: Media): string {
    if (media.title !== undefined) return media.title
    const match = scope.matches.find((row) => row.id === media.match?.matchId)
    const firstLine = media.match?.lines[0]
    const line = match?.lines.find((row) => row.id === firstLine?.eventId)
    if (line) return line.label
    if (match) return match.name
    return intl.formatMessage({ id: 'media.untitled' }, { kind: media.source.kind })
  }
}

/** The whole card is the link, and it opens over this page. */
export function MediaCard({
  media,
  content,
  notes,
  className,
}: {
  media: Media
  content: CardContent
  notes: number
  className?: string
}) {
  const intl = useIntl()
  const { title, subtitle, faces, people } = content
  const extra = faces.ids.length - facesShown
  const video = media.source.kind === 'video'
  return (
    <Link
      to="."
      search={openSearch(media.id)}
      state={(previous) => ({ ...previous, mediaViewer: true })}
      data-testid="media-card"
      className={cn(
        'group relative isolate block aspect-video overflow-hidden rounded-2xl bg-stage text-on-stage',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action',
        className,
      )}
    >
      <img
        src={mediaUrl(thumbnailOf(media.source))}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-t from-stage via-stage/30 to-transparent"
      />
      {notes > 0 ? (
        <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-stage/80 px-2 py-0.5 text-xs font-semibold">
          <MessageSquare aria-hidden="true" className="size-3.5" />
          {notes}
          <span className="sr-only">
            <FormattedMessage id="media.notes.count" values={{ count: notes }} />
          </span>
        </span>
      ) : null}
      {video ? (
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 flex size-12 -translate-1/2 items-center justify-center rounded-full bg-stage/50 ring-1 ring-on-stage/40 backdrop-blur-sm transition-transform group-hover:scale-110 motion-reduce:transition-none"
        >
          <Play className="size-5 translate-x-px fill-current" />
        </span>
      ) : (
        <ImageIcon aria-hidden="true" className="absolute top-2 left-2 size-4 opacity-80" />
      )}
      <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-0.5 p-3">
        <span className="mb-1 flex w-full items-center gap-2">
          {faces.ids.length === 0 ? null : (
            <span className="flex items-center gap-1" data-testid="media-card-faces">
              <Faces ids={faces.ids.slice(0, facesShown)} players={faces.players} />
              {extra > 0 ? (
                <span aria-hidden="true" className="text-xs font-semibold tabular-nums">
                  {intl.formatMessage({ id: 'media.card.more' }, { count: extra })}
                </span>
              ) : null}
            </span>
          )}
          {media.source.kind === 'video' ? (
            <span className="ml-auto rounded-md bg-stage/85 px-1.5 py-0.5 text-xs font-semibold tabular-nums">
              {clockOf(media.source.durationMs)}
            </span>
          ) : null}
        </span>
        <span className="w-full truncate font-semibold">{title}</span>
        <span className="w-full truncate text-sm text-on-stage-muted">{subtitle}</span>
        <span className="sr-only">
          {people === undefined ? null : (
            <>
              {dot}
              {people}
            </>
          )}
          {dot}
          {intl.formatMessage({ id: 'media.open' }, { kind: media.source.kind })}
        </span>
      </span>
    </Link>
  )
}

/** Most faces on a card; the rest are a count. */
const facesShown = 4

/** Read once per list: what each card shows of what is in it. */
export function useCardText(scope: Pick<MediaScope, 'matches' | 'nameOf' | 'context'>) {
  const intl = useIntl()
  const titleOf = useMediaTitle(scope)
  const players = usePlayers([
    scope.context.kind === 'session'
      ? daySubject(scope.context.sessionId)
      : cupSubject(scope.context.competitionId),
  ])
  return function textOf(media: Media): CardContent {
    const title = titleOf(media)
    const match = scope.matches.find((row) => row.id === media.match?.matchId)
    const firstLine = media.match?.lines[0]
    const line = match?.lines.find((row) => row.id === firstLine?.eventId)
    const minute = media.match?.minute === undefined ? line?.minute : minuteText(media.match.minute)
    /* The match by name, unless the title already is it: then its score. */
    const subtitle =
      match === undefined
        ? intl.formatMessage({ id: 'media.group.loose' }, { context: scope.context.kind })
        : [title === match.name ? match.summary : match.name, minute]
            .filter((part) => part !== undefined)
            .join(dot)
    const tagged = media.players.filter((id) => players.has(id))
    return {
      title,
      subtitle,
      faces: { ids: tagged, players },
      people:
        tagged.length === 0
          ? undefined
          : intl.formatMessage(
              { id: 'media.card.people' },
              { names: intl.formatList(tagged.map(scope.nameOf)) },
            ),
    }
  }
}

export type CardContent = {
  title: string
  subtitle: string
  /** Who is in it. */
  faces: { ids: readonly PlayerId[]; players: ReadonlyMap<PlayerId, Player> }
  /** Their names, for a screen reader. */
  people: string | undefined
}

export type CardText = ReturnType<typeof useCardText>

export type NoteCounts = ReadonlyMap<MediaId, number>
