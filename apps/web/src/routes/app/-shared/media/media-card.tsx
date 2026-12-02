import { type Media, type MediaId } from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { Image as ImageIcon, MessageSquare, Play } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { mediaUrl, thumbnailOf } from '@/lib/data'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { clockOf, type MediaScope } from './scope'
import { openSearch } from './viewer-search'

/** What a media item is called where it has no title of its own: the line it shows, else its match. */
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

/** The line under a media item's title: its match, else who added it. */
export function useMediaSubtitle(scope: Pick<MediaScope, 'matches' | 'nameOf'>) {
  const intl = useIntl()
  return function subtitleOf(media: Media): string {
    const match = scope.matches.find((row) => row.id === media.match?.matchId)
    if (match) return `${match.name}${dot}${match.summary}`
    return intl.formatMessage({ id: 'media.addedBy' }, { name: scope.nameOf(media.addedBy) })
  }
}

/**
 * One photo or video as a thumbnail to open: the picture fills it, and its
 * title, length and match sit on a shade at its foot, as a video site shows
 * a highlight. The whole card is the link, and it opens over this page.
 */
export function MediaCard({
  media,
  title,
  subtitle,
  notes,
  className,
}: {
  media: Media
  title: string
  subtitle: string
  /** How many notes it has, shown when there are any. */
  notes: number
  className?: string
}) {
  const intl = useIntl()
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
        {media.source.kind === 'video' ? (
          <span className="mb-1 rounded-md bg-stage/85 px-1.5 py-0.5 text-xs font-semibold tabular-nums">
            {clockOf(media.source.durationMs)}
          </span>
        ) : null}
        <span className="w-full truncate font-semibold">{title}</span>
        <span className="w-full truncate text-sm text-on-stage-muted">{subtitle}</span>
        <span className="sr-only">
          {intl.formatMessage({ id: 'media.open' }, { kind: media.source.kind })}
        </span>
      </span>
    </Link>
  )
}

/** The cards' words for one scope, computed once per list. */
export function useCardText(scope: Pick<MediaScope, 'matches' | 'nameOf'>) {
  const titleOf = useMediaTitle(scope)
  const subtitleOf = useMediaSubtitle(scope)
  return function textOf(media: Media): { title: string; subtitle: string } {
    return { title: titleOf(media), subtitle: subtitleOf(media) }
  }
}

export type CardText = ReturnType<typeof useCardText>

/** The notes count of each item, for the badges. */
export type NoteCounts = ReadonlyMap<MediaId, number>
