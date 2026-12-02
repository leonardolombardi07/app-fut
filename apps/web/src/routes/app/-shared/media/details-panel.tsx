import {
  Markdown,
  MediaTitle,
  VideoTime,
  maxMarkdownLength,
  type Media,
  type MediaLine,
  type MediaMatch,
  type PlayerId,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Crosshair, Download, Play, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { MarkdownEditor } from '@/components/ui/markdown-editor'
import { MarkdownText } from '@/components/ui/markdown'
import { editMedia, mediaUrl, removeMedia } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { useSettled } from '../use-settled'
import { LinePicker, MinuteField, PeoplePicker } from './pickers'
import { clockOf, type MatchChoice, type MediaScope } from './scope'

const noMatch = 'none'

/**
 * What a photo or video is about, beside it: its title and text, the match
 * and lines it shows, who is in it. Who may edit it changes it right here,
 * live, with undo, as everything managed in the app.
 */
export function DetailsPanel({
  media,
  scope,
  editable,
  ms,
  onSeek,
  onRemoved,
}: {
  media: Media
  scope: MediaScope
  editable: boolean
  /** Where the video is, to mark a line's moment. */
  ms: number
  onSeek: (ms: number) => void
  onRemoved: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  const match = scope.matches.find((row) => row.id === media.match?.matchId)
  const video = media.source.kind === 'video'

  function setMatch(next: MediaMatch | null) {
    void editMedia(media.id, { match: next })
  }

  return (
    <div className="flex flex-col gap-6" data-testid="media-details">
      {editable ? (
        <EditableText key={media.id} media={media} />
      ) : (
        <div className="flex flex-col gap-2">
          {media.title === undefined ? null : (
            <h2 className="text-xl font-semibold break-words">{media.title}</h2>
          )}
          {media.description === undefined ? null : <MarkdownText source={media.description} />}
        </div>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="media-match-heading">
        <h3
          id="media-match-heading"
          className="text-sm font-semibold tracking-wide text-text-muted uppercase"
        >
          <FormattedMessage id="media.details.match" />
        </h3>
        {match === undefined ? null : <MatchCard match={match} />}
        {editable ? (
          <Combobox
            label={intl.formatMessage({ id: 'media.field.match' })}
            value={media.match?.matchId ?? noMatch}
            onValueChange={(value) => {
              const next = scope.matches.find((row) => row.id === value)
              setMatch(next === undefined ? null : { matchId: next.id, lines: [] })
            }}
            options={[
              { value: noMatch, label: intl.formatMessage({ id: 'media.field.match.none' }) },
              ...scope.matches.map((row) => ({
                value: row.id,
                label: row.name,
                detail: row.summary,
              })),
            ]}
            data-testid="media-edit-match"
          />
        ) : match === undefined ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="media.details.noMatch" />
          </p>
        ) : null}

        {editable && media.match !== undefined ? (
          <MinuteField
            value={media.match.minute}
            onChange={(minute) => {
              if (!media.match) return
              const next: MediaMatch = { ...media.match }
              if (minute === undefined) delete next.minute
              else next.minute = minute
              setMatch(next)
            }}
          />
        ) : null}
        {match !== undefined && media.match !== undefined ? (
          <Lines
            media={media}
            link={media.match}
            match={match}
            video={video}
            editable={editable}
            ms={ms}
            onSeek={onSeek}
            onChange={(lines) => {
              if (media.match) setMatch({ ...media.match, lines })
            }}
          />
        ) : null}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="media-people-heading">
        <h3
          id="media-people-heading"
          className="text-sm font-semibold tracking-wide text-text-muted uppercase"
        >
          <FormattedMessage id="media.field.people" />
        </h3>
        {editable ? (
          <PeoplePicker
            people={
              match === undefined
                ? scope.people
                : [
                    ...new Set([
                      ...match.players.filter((id) => scope.people.includes(id)),
                      ...media.players,
                    ]),
                  ]
            }
            nameOf={scope.nameOf}
            chosen={media.players}
            onChange={(players: PlayerId[]) => {
              void editMedia(media.id, { players })
            }}
          />
        ) : media.players.length === 0 ? (
          <p className="text-sm text-text-muted">
            <FormattedMessage id="media.details.nobody" />
          </p>
        ) : (
          <p>{intl.formatList(media.players.map(scope.nameOf))}</p>
        )}
      </section>

      <footer className="flex flex-col gap-3 border-t border-border pt-4 text-sm text-text-muted">
        <p>
          <FormattedMessage
            id="media.details.added"
            values={{ name: scope.nameOf(media.addedBy), date: format.date(media.addedAt) }}
          />
          {dot}
          {media.source.kind === 'video'
            ? clockOf(media.source.durationMs)
            : intl.formatMessage(
                { id: 'media.details.size' },
                { width: media.source.width, height: media.source.height },
              )}
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={mediaUrl(media.source.fileId)}
            download
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 font-semibold text-text hover:bg-surface-muted md:min-h-9"
            data-testid="media-download"
          >
            <Download aria-hidden="true" className="size-4" />
            <FormattedMessage id="media.details.download" />
          </a>
          {editable ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                void removeMedia(media.id).then((removed) => {
                  if (removed) onRemoved()
                })
              }}
              data-testid="media-remove"
            >
              <Trash2 aria-hidden="true" className="size-4" />
              <FormattedMessage id="media.details.remove" />
            </Button>
          ) : null}
        </div>
      </footer>
    </div>
  )
}

/** The title and the text, saved as they are written: one step of undo per pause. */
function EditableText({ media }: { media: Media }) {
  const intl = useIntl()
  const [title, setTitle] = useState(media.title ?? '')
  const [description, setDescription] = useState<string>(media.description ?? '')
  const titleField = useRef<HTMLDivElement>(null)
  const descriptionField = useRef<HTMLDivElement>(null)
  /* An undo, or someone else, changed it: shown unless it is being written here. */
  useEffect(() => {
    if (!titleField.current?.contains(document.activeElement)) setTitle(media.title ?? '')
  }, [media.title])
  useEffect(() => {
    if (!descriptionField.current?.contains(document.activeElement)) {
      setDescription(media.description ?? '')
    }
  }, [media.description])
  const saveDescription = useSettled((value: string) => {
    const parsed = Markdown.safeParse(value)
    const next = parsed.success ? parsed.data : null
    if (next === (media.description ?? null)) return
    void editMedia(media.id, { description: next })
  })

  function saveTitle() {
    const parsed = MediaTitle.safeParse(title)
    const next = parsed.success ? parsed.data : null
    if (next === (media.title ?? null)) return
    void editMedia(media.id, { title: next })
  }

  return (
    <div className="flex flex-col gap-4">
      <div ref={titleField}>
        <TextField
          label={intl.formatMessage({ id: 'media.field.title' })}
          value={title}
          maxLength={80}
          onChange={(event) => {
            setTitle(event.target.value)
          }}
          onBlur={saveTitle}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
          }}
          data-testid="media-edit-title"
        />
      </div>
      <div ref={descriptionField}>
        <MarkdownEditor
          label={intl.formatMessage({ id: 'media.field.description' })}
          value={description}
          onValueChange={(value) => {
            setDescription(value)
            saveDescription(value)
          }}
          maxLength={maxMarkdownLength}
          rows={3}
          testId="media-edit-description"
        />
      </div>
    </div>
  )
}

/** The match a media item is from, and the way to its page. */
function MatchCard({ match }: { match: MatchChoice }) {
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{match.name}</span>
        <span className="truncate text-sm text-text-muted">{match.summary}</span>
      </span>
      {match.link === undefined ? null : (
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
      )}
    </>
  )
  const className = 'flex min-h-14 items-center gap-3 rounded-2xl border border-border px-4 py-2'
  return match.link === undefined ? (
    <div className={className}>{body}</div>
  ) : (
    <Link
      {...match.link}
      className={`${className} hover:bg-surface-muted`}
      data-testid="media-match-link"
    >
      {body}
    </Link>
  )
}

/** The lines of play it shows; on a video, where each happens in it. */
function Lines({
  media,
  link,
  match,
  video,
  editable,
  ms,
  onSeek,
  onChange,
}: {
  media: Media
  link: MediaMatch
  match: MatchChoice
  video: boolean
  editable: boolean
  ms: number
  onSeek: (ms: number) => void
  onChange: (lines: MediaLine[]) => void
}) {
  const intl = useIntl()
  const shown = link.lines.flatMap((line) => {
    const choice = match.lines.find((row) => row.id === line.eventId)
    return choice === undefined ? [] : [{ line, choice }]
  })
  return (
    <div className="flex flex-col gap-3">
      {shown.length === 0 ? null : (
        <ul
          className="flex flex-col divide-y divide-border rounded-2xl border border-border"
          data-testid="media-lines-shown"
        >
          {shown.map(({ line, choice }) => (
            <li key={line.eventId} className="flex min-h-12 items-center gap-2 px-3 py-1.5">
              <span className="w-9 shrink-0 text-sm font-semibold tabular-nums">
                {choice.minute}
              </span>
              <span className="min-w-0 flex-1 truncate">{choice.label}</span>
              {video && line.atMs !== undefined ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (line.atMs !== undefined) onSeek(line.atMs)
                  }}
                >
                  <Play aria-hidden="true" className="size-3.5 fill-current" />
                  {clockOf(line.atMs)}
                </Button>
              ) : null}
              {video && editable ? (
                <IconButton
                  label={intl.formatMessage({ id: 'media.details.lineHere' }, { at: clockOf(ms) })}
                  className="pointer-fine:size-8"
                  onClick={() => {
                    onChange(
                      link.lines.map((row) =>
                        row.eventId === line.eventId
                          ? { ...row, atMs: VideoTime.parse(Math.round(ms)) }
                          : row,
                      ),
                    )
                  }}
                >
                  <Crosshair aria-hidden="true" className="size-4" />
                </IconButton>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {editable && match.lines.length > 0 ? (
        <LinePicker
          lines={match.lines}
          chosen={link.lines.map((line) => line.eventId)}
          onChange={(chosen) => {
            onChange(
              match.lines
                .filter((row) => chosen.includes(row.id))
                .map(
                  (row) =>
                    link.lines.find((line) => line.eventId === row.id) ?? { eventId: row.id },
                ),
            )
          }}
        />
      ) : null}
      {media.match?.minute === undefined ? null : (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="media.details.minute" values={{ minute: media.match.minute }} />
        </p>
      )}
    </div>
  )
}
