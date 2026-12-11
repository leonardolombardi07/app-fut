import {
  VenueMediaCaption,
  shownVenueMedia,
  type CourtId,
  type Venue,
  type VenueMedia,
  type VenueMediaId,
} from '@repo/domain'
import { ImagePlus, Play } from 'lucide-react'
import { useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { TextField } from '@/components/ui/field'
import { Sheet } from '@/components/ui/sheet'
import {
  editVenueMedia,
  mediaAccept,
  mediaUrl,
  prepareMedia,
  publishVenueMedia,
  removeVenueMedia,
  thumbnailOf,
  useUploadBatch,
  useVenueMedia,
  type MediaProblem,
  type PickedMedia,
} from '@/lib/data'
import { StripArrows } from '@/components/ui/strip-arrows'
import {
  UploadActions,
  UploadOverview,
  UploadTiles,
} from '../../../../-shared/uploads/upload-tiles'

type Filter = 'all' | 'place' | CourtId

/**
 * Each file is prepared on the device, then handed to the upload queue; it
 * shows in the gallery once it is stored and put on the venue.
 */
export function Gallery({ venue, editable }: { venue: Venue; editable: boolean }) {
  const intl = useIntl()
  const media = shownVenueMedia(useVenueMedia(venue.id))
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<VenueMediaId>()
  const [preparing, setPreparing] = useState(false)
  const [batchId, setBatchId] = useState<string>()
  const sent = useUploadBatch(batchId)
  const [problem, setProblem] = useState<MediaProblem>()
  const picker = useRef<HTMLInputElement>(null)
  const shown = media.filter(
    (item) =>
      filter === 'all' ||
      (filter === 'place' ? item.courtId === undefined : item.courtId === filter),
  )
  const open = media.find((item) => item.id === openId)
  const court = venue.courts.find((row) => row.id === filter)

  /** Read one after the other on the device; the queue then sends them at the pace the API allows. */
  async function add(files: readonly File[]): Promise<void> {
    setProblem(undefined)
    setPreparing(true)
    const picked: PickedMedia[] = []
    for (const file of files) {
      const prepared = await prepareMedia(file)
      if (typeof prepared === 'string') {
        setProblem(prepared)
        continue
      }
      const preview = URL.createObjectURL(
        prepared.kind === 'video' ? prepared.poster : prepared.bytes,
      )
      picked.push({ name: file.name, preview, prepared })
    }
    setPreparing(false)
    if (picked.length === 0) return
    setBatchId(
      publishVenueMedia({
        venueId: venue.id,
        /* Added while looking at a court: it is of that court. */
        ...(court === undefined ? {} : { courtId: court.id }),
        files: picked,
      }),
    )
  }

  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: intl.formatMessage({ id: 'venue.media.all' }) },
    { value: 'place', label: intl.formatMessage({ id: 'venue.media.place' }) },
    ...venue.courts.map((row) => ({ value: row.id, label: row.name })),
  ]

  return (
    <div className="flex flex-col gap-4" data-testid="venue-gallery">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label={intl.formatMessage({ id: 'venue.media.filter' })}
          className="scroll-strip flex min-w-0 flex-1 gap-1.5 overflow-x-auto"
        >
          {filters.map((option) => (
            <Chip
              key={option.value}
              active={filter === option.value}
              aria-pressed={filter === option.value}
              className="shrink-0"
              onClick={() => {
                setFilter(option.value)
              }}
            >
              {option.label}
            </Chip>
          ))}
          <StripArrows />
        </div>
        {editable ? (
          <>
            <input
              ref={picker}
              type="file"
              multiple
              accept={mediaAccept}
              className="sr-only"
              tabIndex={-1}
              data-testid="venue-media-input"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])]
                event.target.value = ''
                if (files.length > 0) void add(files)
              }}
            />
            <Button
              size="sm"
              disabled={preparing}
              data-testid="venue-media-add"
              onClick={() => {
                picker.current?.click()
              }}
            >
              <ImagePlus aria-hidden="true" className="size-4" />
              <FormattedMessage id={preparing ? 'media.upload.reading' : 'media.add'} />
            </Button>
          </>
        ) : null}
      </div>
      {sent.items.length === 0 ? null : (
        <section
          className="flex flex-col gap-3 rounded-xl border border-border p-3"
          data-testid="venue-media-uploads"
        >
          <UploadTiles items={sent.items} />
          <UploadOverview items={sent.items} />
          <UploadActions
            items={sent.items}
            {...(batchId === undefined ? {} : { batchId })}
            onKeepGoing={() => {
              setBatchId(undefined)
            }}
          />
        </section>
      )}
      {problem === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          <FormattedMessage id="media.problem" values={{ problem }} />
        </p>
      )}
      {shown.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'venue.media.empty' })}
          {...(editable
            ? { description: intl.formatMessage({ id: 'venue.media.empty.hint' }) }
            : {})}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3 xl:grid-cols-4 2xl:grid-cols-5">
          {shown.map((item) => {
            const where = venue.courts.find((row) => row.id === item.courtId)?.name
            const name = item.caption ?? intl.formatMessage({ id: 'venue.media.untitled' })
            return (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  className="group relative block w-full overflow-hidden rounded-xl bg-surface-muted text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
                  data-testid={`venue-media-${item.id}`}
                  onClick={() => {
                    setOpenId(item.id)
                  }}
                >
                  <img
                    src={mediaUrl(thumbnailOf(item.source))}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="aspect-video w-full object-cover"
                  />
                  {item.source.kind === 'video' ? (
                    <Play
                      aria-hidden="true"
                      className="absolute top-2 right-2 size-6 rounded-full bg-stage p-1 text-on-stage"
                    />
                  ) : null}
                  <span className="flex min-h-11 flex-col justify-center px-2 py-1">
                    <span className="truncate text-sm font-semibold">{name}</span>
                    {where === undefined ? null : (
                      <span className="truncate text-xs text-text-muted">{where}</span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {open ? (
        <Viewer
          venue={venue}
          media={open}
          editable={editable}
          onClose={() => {
            setOpenId(undefined)
          }}
        />
      ) : null}
    </div>
  )
}

/** Its caption and court are edited live. */
function Viewer({
  venue,
  media,
  editable,
  onClose,
}: {
  venue: Venue
  media: VenueMedia
  editable: boolean
  onClose: () => void
}) {
  const intl = useIntl()
  const court = venue.courts.find((row) => row.id === media.courtId)
  const title = media.caption ?? intl.formatMessage({ id: 'venue.media.untitled' })
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open
      size="wide"
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={title}
      {...(court === undefined ? {} : { description: court.name })}
      testId="venue-media-viewer"
      footer={
        editable ? (
          <div className="flex justify-start">
            <Button
              variant="danger"
              data-testid="venue-media-remove"
              onClick={() => {
                void removeVenueMedia({ mediaId: media.id }).then((applied) => {
                  if (applied) onClose()
                })
              }}
            >
              <FormattedMessage id="venue.media.remove" />
            </Button>
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        {media.source.kind === 'video' ? (
          <video
            src={mediaUrl(media.source.fileId)}
            poster={mediaUrl(media.source.posterId)}
            controls
            playsInline
            className="max-h-pane w-full rounded-xl bg-stage"
          />
        ) : (
          <img
            src={mediaUrl(media.source.fileId)}
            alt={title}
            className="max-h-pane w-full rounded-xl bg-surface-muted object-contain"
          />
        )}
        {editable ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <TextField
              key={media.caption ?? ''}
              label={intl.formatMessage({ id: 'venue.media.caption' })}
              defaultValue={media.caption ?? ''}
              maxLength={120}
              data-testid="venue-media-caption"
              onBlur={(event) => {
                const text = event.target.value.trim()
                if (text === (media.caption ?? '')) return
                const caption = VenueMediaCaption.safeParse(text)
                void editVenueMedia({
                  mediaId: media.id,
                  caption: caption.success ? caption.data : null,
                })
              }}
            />
            <Combobox<CourtId | 'place'>
              label={intl.formatMessage({ id: 'venue.media.shows' })}
              value={media.courtId ?? 'place'}
              options={[
                { value: 'place', label: intl.formatMessage({ id: 'venue.media.place' }) },
                ...venue.courts.map((row) => ({ value: row.id, label: row.name })),
              ]}
              onValueChange={(value) => {
                void editVenueMedia({
                  mediaId: media.id,
                  courtId: value === 'place' ? null : value,
                })
              }}
            />
          </div>
        ) : null}
      </div>
    </Sheet>
  )
}
