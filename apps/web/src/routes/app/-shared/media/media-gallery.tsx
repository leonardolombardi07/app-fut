import { can, type Media, type MediaKind, type PlayerId } from '@repo/domain'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ImagePlus, Upload } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { Segmented } from '@/components/ui/segmented'
import { coreSubject, cupSubject, daySubject, useNoteCounts, usePlayers } from '@/lib/data'
import { cn } from '@/lib/cn'
import { PlayerAvatar } from '../player-avatar'
import { GallerySearch } from './gallery-search'
import { MediaCard, useCardText } from './media-card'
import { MediaViewerHost, preloadMediaOnIntent, UploadSheet } from './on-demand'
import { type MediaScope } from './scope'
import { useMediaViewer } from './viewer-search'
import { StripArrows } from '@/components/ui/strip-arrows'

type KindFilter = 'all' | MediaKind
const allMatches = 'all'
const noMatch = 'none'

/** A row of chips that scrolls sideways, to the screen's edges on a phone. */
const strip =
  'scroll-strip -mx-4 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0 max-md:[&>*]:shrink-0'

function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') === true
}

export function MediaGallery({ scope, media }: { scope: MediaScope; media: readonly Media[] }) {
  const intl = useIntl()
  const viewer = useMediaViewer()
  const notes = useNoteCounts(scope.context)
  const textOf = useCardText(scope)
  const [kind, setKind] = useState<KindFilter>('all')
  const [match, setMatch] = useState<string>(allMatches)
  const players = usePlayers(
    scope.context.kind === 'session'
      ? [daySubject(scope.context.sessionId), coreSubject(scope.groupId)]
      : [cupSubject(scope.context.competitionId)],
  )
  const navigate = useNavigate()
  const asked = useSearch({ strict: false, select: (search) => search.pessoa })
  const parsedPerson = GallerySearch.safeParse({ pessoa: asked })
  const [adding, setAdding] = useState(false)
  const [files, setFiles] = useState<readonly File[]>([])
  const [dragging, setDragging] = useState(false)
  const canAdd = can(scope.standing, 'media.add')

  function addFiles(list: readonly File[]) {
    if (list.length === 0) return
    setFiles(list)
    setAdding(true)
  }

  /* Files dropped anywhere on the page, or pasted outside a field, open the sheet with them. */
  useEffect(() => {
    if (!canAdd || adding) return
    let depth = 0
    function enter(event: DragEvent) {
      if (!carriesFiles(event)) return
      depth += 1
      setDragging(true)
    }
    function leave(event: DragEvent) {
      if (!carriesFiles(event)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    function over(event: DragEvent) {
      if (carriesFiles(event)) event.preventDefault()
    }
    function drop(event: DragEvent) {
      if (!carriesFiles(event)) return
      event.preventDefault()
      depth = 0
      setDragging(false)
      addFiles([...(event.dataTransfer?.files ?? [])])
    }
    function paste(event: ClipboardEvent) {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      const pasted = [...(event.clipboardData?.files ?? [])]
      if (pasted.length === 0) return
      event.preventDefault()
      addFiles(pasted)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
      window.removeEventListener('paste', paste)
    }
  }, [canAdd, adding])

  /* Who is in anything here, the most seen first. */
  const people = useMemo(() => {
    const seen = new Map<PlayerId, number>()
    for (const row of media) {
      for (const id of row.players) {
        if (players.has(id)) seen.set(id, (seen.get(id) ?? 0) + 1)
      }
    }
    return [...seen]
      .sort(
        ([a, countA], [b, countB]) =>
          countB - countA || scope.nameOf(a).localeCompare(scope.nameOf(b)),
      )
      .map(([id]) => id)
  }, [media, players, scope])
  /* Someone no longer in any item reads as no filter. */
  const wanted = parsedPerson.success ? parsedPerson.data.pessoa : undefined
  const person = wanted !== undefined && people.includes(wanted) ? wanted : undefined

  function setPerson(next: PlayerId | undefined) {
    void navigate({
      to: '.',
      search: (previous) => ({ ...previous, pessoa: next }),
      replace: true,
    })
  }

  const filtered = useMemo(
    () =>
      media.filter(
        (row) =>
          (kind === 'all' || row.source.kind === kind) &&
          (person === undefined || row.players.includes(person)) &&
          (match === allMatches ||
            (match === noMatch
              ? !scope.matches.some((choice) => choice.id === row.match?.matchId)
              : row.match?.matchId === match)),
      ),
    [media, kind, person, match, scope.matches],
  )

  /* The viewer steps through them in this order. */
  const ordered = useMemo(() => {
    const byMatch = scope.matches.flatMap((choice) =>
      filtered.filter((row) => row.match?.matchId === choice.id),
    )
    const loose = filtered.filter(
      (row) => !scope.matches.some((choice) => choice.id === row.match?.matchId),
    )
    return [...byMatch, ...loose]
  }, [filtered, scope.matches])
  const hasLoose = media.some(
    (row) => !scope.matches.some((choice) => choice.id === row.match?.matchId),
  )
  const matchesWithMedia = scope.matches.filter((choice) =>
    media.some((row) => row.match?.matchId === choice.id),
  )
  const counts = {
    video: media.filter((row) => row.source.kind === 'video').length,
    image: media.filter((row) => row.source.kind === 'image').length,
  }

  const add = canAdd ? (
    <Button
      onClick={() => {
        setFiles([])
        setAdding(true)
      }}
      data-testid="media-add"
    >
      <Upload aria-hidden="true" className="size-4" />
      <FormattedMessage id="media.add" />
    </Button>
  ) : null

  return (
    <div className="flex flex-col gap-4" data-testid="media-gallery" {...preloadMediaOnIntent}>
      {media.length === 0 ? (
        <EmptyState
          title={intl.formatMessage({ id: 'media.empty.title' })}
          description={intl.formatMessage({
            id: canAdd ? 'media.empty.description' : 'media.empty.viewer',
          })}
          {...(canAdd
            ? {
                action: (
                  <Button
                    onClick={() => {
                      setFiles([])
                      setAdding(true)
                    }}
                    data-testid="media-add-first"
                  >
                    <ImagePlus aria-hidden="true" className="size-4" />
                    <FormattedMessage id="media.add" />
                  </Button>
                ),
              }
            : {})}
        />
      ) : (
        <>
          {/*
            Rows while the room is narrow; one bar once it is wide. The strips
            scroll sideways, bleeding to the edges on a phone.
          */}
          <div className="flex flex-col gap-3 @6xl/hub:flex-row @6xl/hub:items-center">
            <div className="flex items-center gap-3 @6xl/hub:contents">
              <div className="min-w-0 flex-1 @3xl/hub:w-80 @3xl/hub:flex-none @6xl/hub:shrink-0">
                <Segmented
                  label={intl.formatMessage({ id: 'media.filter.kind' })}
                  value={kind}
                  onValueChange={setKind}
                  options={[
                    {
                      value: 'all',
                      label: intl.formatMessage(
                        { id: 'media.filter.all' },
                        { count: media.length },
                      ),
                    },
                    {
                      value: 'video',
                      label: intl.formatMessage(
                        { id: 'media.filter.videos' },
                        { count: counts.video },
                      ),
                    },
                    {
                      value: 'image',
                      label: intl.formatMessage(
                        { id: 'media.filter.photos' },
                        { count: counts.image },
                      ),
                    },
                  ]}
                />
              </div>
              {add === null ? null : (
                <div className="ml-auto max-md:hidden @6xl/hub:order-last">{add}</div>
              )}
            </div>
            {matchesWithMedia.length > 0 ? (
              <div
                role="group"
                aria-label={intl.formatMessage({ id: 'media.filter.match' })}
                className={strip}
              >
                <Chip
                  active={match === allMatches}
                  onClick={() => {
                    setMatch(allMatches)
                  }}
                >
                  <FormattedMessage id="media.filter.allMatches" />
                </Chip>
                {matchesWithMedia.map((choice) => (
                  <Chip
                    key={choice.id}
                    active={match === choice.id}
                    onClick={() => {
                      setMatch(choice.id)
                    }}
                  >
                    {choice.name}
                  </Chip>
                ))}
                {hasLoose ? (
                  <Chip
                    active={match === noMatch}
                    onClick={() => {
                      setMatch(noMatch)
                    }}
                  >
                    <FormattedMessage
                      id="media.group.loose"
                      values={{ context: scope.context.kind }}
                    />
                  </Chip>
                ) : null}
                <StripArrows />
              </div>
            ) : null}
            {people.length > 0 ? (
              <div
                role="group"
                aria-label={intl.formatMessage({ id: 'media.filter.person' })}
                className={strip}
                data-testid="media-filter-people"
              >
                <Chip
                  active={person === undefined}
                  onClick={() => {
                    setPerson(undefined)
                  }}
                >
                  <FormattedMessage id="media.filter.everyone" />
                </Chip>
                {people.map((id) => {
                  const player = players.get(id)
                  return (
                    <Chip
                      key={id}
                      active={person === id}
                      className="pl-1"
                      onClick={() => {
                        setPerson(person === id ? undefined : id)
                      }}
                    >
                      {player === undefined ? null : (
                        <PlayerAvatar
                          player={player}
                          size="sm"
                          zoomable={false}
                          className="size-7"
                        />
                      )}
                      {scope.nameOf(id)}
                    </Chip>
                  )
                })}
                <StripArrows />
              </div>
            ) : null}
          </div>

          {ordered.length === 0 ? (
            <EmptyState title={intl.formatMessage({ id: 'media.filter.empty' })} />
          ) : (
            /* One grid: every card names its match, so a short group never strands a row. */
            <ul
              className="grid grid-cols-1 gap-3 @xl/hub:grid-cols-2 @4xl/hub:grid-cols-3 @7xl/hub:grid-cols-4"
              data-testid="media-grid"
            >
              {ordered.map((row) => {
                return (
                  <li key={row.id}>
                    <MediaCard media={row} content={textOf(row)} notes={notes.get(row.id) ?? 0} />
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      {/* A phone adds from under the thumb. */}
      {canAdd && media.length > 0 ? (
        <div className="bottom-over-nav fixed right-4 z-30 md:hidden">
          <Button
            onClick={() => {
              setFiles([])
              setAdding(true)
            }}
            className="shadow-lg"
            data-testid="media-add-phone"
          >
            <Upload aria-hidden="true" className="size-4" />
            <FormattedMessage id="media.add" />
          </Button>
        </div>
      ) : null}

      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-stage/70 p-6 transition-opacity',
          dragging ? 'opacity-100' : 'opacity-0',
        )}
      >
        <p className="rounded-3xl border-2 border-dashed border-on-stage px-8 py-10 text-center text-xl font-semibold text-on-stage">
          <FormattedMessage id="media.drop" />
        </p>
      </div>

      {canAdd ? (
        <UploadSheet
          open={adding}
          onOpenChange={setAdding}
          scope={scope}
          files={files}
          onPublished={(ids) => {
            const [first] = ids
            if (ids.length === 1 && first !== undefined) viewer.show(first)
          }}
        />
      ) : null}
      <MediaViewerHost
        open={viewer.open !== undefined}
        media={ordered.some((row) => row.id === viewer.open) ? ordered : media}
        scope={scope}
      />
    </div>
  )
}
