import { can, type Media, type MatchId } from '@repo/domain'
import { Link, type LinkProps } from '@tanstack/react-router'
import { ChevronRight, ImagePlus } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { useNoteCounts } from '@/lib/data'
import { useCardText } from './media-card'
import { MediaRail } from './media-rail'
import { MediaViewerHost, preloadMediaOnIntent, UploadSheet } from './on-demand'
import { type MediaScope } from './scope'
import { useMediaViewer } from './viewer-search'

/** How many a summary shows before "see all". */
const shownInSummary = 12

/**
 * A row of the newest photos and videos, as a video site lists highlights,
 * with the way to the whole gallery and to add more. Opens them over the
 * page it is on. With nothing to show it offers to add, to whoever can.
 */
export function MediaHighlights({
  scope,
  media,
  title,
  all,
  matchId,
  offerWhenEmpty = true,
}: {
  scope: MediaScope
  media: readonly Media[]
  title: string
  /** The gallery, for "see all". */
  all?: LinkProps
  /** Adding from a match starts with it chosen. */
  matchId?: MatchId
  /** Whether an empty row still shows, to offer adding. */
  offerWhenEmpty?: boolean
}) {
  const viewer = useMediaViewer()
  const notes = useNoteCounts()
  const textOf = useCardText(scope)
  const [adding, setAdding] = useState(false)
  const canAdd = can(scope.standing, 'media.add')
  if (media.length === 0 && !(canAdd && offerWhenEmpty)) return null
  const shown = media.slice(0, shownInSummary)

  function open() {
    setAdding(true)
  }

  return (
    <section
      className="flex min-w-0 flex-col gap-3"
      aria-labelledby="media-highlights-heading"
      data-testid="media-highlights"
      {...preloadMediaOnIntent}
    >
      <div className="flex items-center gap-2">
        <h2
          id="media-highlights-heading"
          className="min-w-0 flex-1 text-sm font-semibold tracking-wide text-text-muted uppercase"
        >
          {title}
        </h2>
        {all !== undefined && media.length > 0 ? (
          <Link
            {...all}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm font-semibold hover:bg-surface-muted md:min-h-9"
            data-testid="media-see-all"
          >
            <FormattedMessage id="media.rail.all" />
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        ) : null}
      </div>
      {media.length === 0 ? (
        <button
          type="button"
          onClick={open}
          className="flex min-h-24 items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border px-4 py-5 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
          data-testid="media-highlights-add"
        >
          <ImagePlus aria-hidden="true" className="size-7 shrink-0 text-text-muted" />
          <span className="flex flex-col">
            <span className="font-semibold">
              <FormattedMessage id="media.empty.title" />
            </span>
            <span className="text-sm text-text-muted">
              <FormattedMessage id="media.empty.description" />
            </span>
          </span>
        </button>
      ) : (
        <MediaRail
          media={shown}
          textOf={textOf}
          notes={notes}
          label={title}
          {...(canAdd
            ? {
                after: (
                  <Button
                    variant="secondary"
                    onClick={open}
                    className="aspect-video h-auto w-full flex-col rounded-2xl"
                  >
                    <ImagePlus aria-hidden="true" className="size-6" />
                    <FormattedMessage id="media.add" />
                  </Button>
                ),
              }
            : {})}
        />
      )}
      {canAdd ? (
        <UploadSheet
          open={adding}
          onOpenChange={setAdding}
          scope={scope}
          files={[]}
          matchId={matchId}
          onPublished={(ids) => {
            const [first] = ids
            if (ids.length === 1 && first !== undefined) viewer.show(first)
          }}
        />
      ) : null}
      <MediaViewerHost open={viewer.open !== undefined} media={media} scope={scope} />
    </section>
  )
}
