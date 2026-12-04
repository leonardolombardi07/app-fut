import { Camera, Crop as CropIcon, ImageUp, Trash2 } from 'lucide-react'
import { useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { type Crop } from '@/components/ui/image-cropper'
import { cn } from '@/lib/cn'
import { decodePicture, pictureIn, type DecodeProblem } from './decode'
import { PhotoEditor, type EditedPhoto, type EditorStart } from './photo-editor'

/** The photo shown now, and, when it was framed here, what it was cut from. */
export type PhotoValue = {
  src: string
  /** Absent for a stored photo: adjusting it starts from the stored square. */
  source?: { picture: ImageBitmap; crop: Crop }
}

type Props = {
  /** Shown while there is no photo, so the field previews the avatar as it will be. */
  initials: string
  /** Shown instead of the initials while there is no photo, such as a team's colours. */
  fallback?: ReactNode
  /** The field's name. Default: a person's photo. `false`: none, when what holds the field says it. */
  label?: ReactNode
  value: PhotoValue | undefined
  onChange: (photo: EditedPhoto) => void
  onRemove: () => void
  /** The photo is being saved. */
  pending?: boolean
  testId?: string
}

/** A phone or tablet: its own camera app is better than a live view in the page. */
function touchFirst(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}

/** The stored square fetched back, or `undefined` when it cannot be. */
async function storedPicture(src: string): Promise<Blob | undefined> {
  try {
    const response = await fetch(src)
    return await response.blob()
  } catch {
    return undefined
  }
}

/**
 * A person's photo: take one, choose one, drop or paste one, then frame it.
 * Whatever the source, the result is the same standard square.
 *
 * On a phone, "take a photo" opens the phone's camera and "choose" its
 * gallery. On a computer, "take a photo" opens the webcam in the page, and a
 * picture can also be dragged onto the avatar or pasted.
 */
export function PhotoField({
  initials,
  fallback,
  label,
  value,
  onChange,
  onRemove,
  pending = false,
  testId,
}: Props) {
  const intl = useIntl()
  const gallery = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const [start, setStart] = useState<EditorStart>()
  const [problem, setProblem] = useState<DecodeProblem | 'stored'>()
  const [dragging, setDragging] = useState(false)
  const [opening, setOpening] = useState(false)

  async function open(file: Blob | undefined): Promise<void> {
    if (file === undefined) return
    setProblem(undefined)
    setOpening(true)
    const picture = await decodePicture(file)
    setOpening(false)
    if ('problem' in picture) {
      setProblem(picture.problem)
      return
    }
    setStart({ kind: 'picture', picture })
  }

  /** Frame again: from what it was cut from when known, else from the stored square. */
  async function adjust(): Promise<void> {
    if (value === undefined) return
    if (value.source !== undefined) {
      setStart({ kind: 'picture', ...value.source })
      return
    }
    setOpening(true)
    const stored = await storedPicture(value.src)
    if (stored === undefined) {
      setOpening(false)
      setProblem('stored')
      return
    }
    await open(stored)
  }

  function onDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setDragging(false)
    void open(pictureIn(event.dataTransfer))
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>): void {
    const file = pictureIn(event.clipboardData)
    if (file === undefined) return
    event.preventDefault()
    void open(file)
  }

  const busy = pending || opening
  return (
    <div
      className="flex flex-col gap-2"
      data-testid={testId}
      onPaste={onPaste}
      onDragOver={(event) => {
        if (![...event.dataTransfer.types].includes('Files')) return
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        const into = event.relatedTarget
        if (!(into instanceof Node && event.currentTarget.contains(into))) setDragging(false)
      }}
      onDrop={onDrop}
    >
      {label === false ? null : (
        <span className="font-semibold">
          {label ?? <FormattedMessage id="photo.field.label" />}
        </span>
      )}
      <div className="flex flex-wrap items-center gap-4">
        {/* The avatar is also the drop target, and choosing a picture by tapping it. */}
        <button
          type="button"
          disabled={busy}
          className={cn(
            'relative size-28 shrink-0 rounded-full outline-offset-4 transition-transform active:scale-95',
            dragging && 'outline-2 outline-action outline-dashed',
            busy && 'animate-pulse',
          )}
          data-testid="photo-avatar"
          onClick={() => {
            if (value === undefined) gallery.current?.click()
            else void adjust()
          }}
        >
          {value === undefined && fallback !== undefined ? (
            fallback
          ) : (
            <Avatar initials={initials} src={value?.src} size="xl" className="size-full" />
          )}
          <span className="sr-only">
            <FormattedMessage
              id={value === undefined ? 'photo.field.choose' : 'photo.field.adjust'}
            />
          </span>
          <span
            aria-hidden="true"
            className="absolute right-0 bottom-0 inline-flex size-9 items-center justify-center rounded-full border-2 border-surface bg-action text-on-action"
          >
            {value === undefined ? <Camera className="size-4" /> : <CropIcon className="size-4" />}
          </span>
        </button>
        <div className="flex min-w-48 flex-1 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="pointer-coarse:min-h-11"
              disabled={busy}
              data-testid="photo-take"
              onClick={() => {
                if (touchFirst()) camera.current?.click()
                else setStart({ kind: 'camera' })
              }}
            >
              <Camera aria-hidden="true" className="size-4" />
              <FormattedMessage id="photo.field.take" />
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="pointer-coarse:min-h-11"
              disabled={busy}
              data-testid="photo-choose"
              onClick={() => {
                gallery.current?.click()
              }}
            >
              <ImageUp aria-hidden="true" className="size-4" />
              <FormattedMessage id="photo.field.choose" />
            </Button>
            {value === undefined ? null : (
              <Button
                size="sm"
                variant="ghost"
                className="pointer-coarse:min-h-11"
                disabled={busy}
                data-testid="photo-remove"
                onClick={onRemove}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                <FormattedMessage id="photo.field.remove" />
              </Button>
            )}
          </div>
          {problem === undefined ? (
            <p className="text-sm text-text-muted pointer-coarse:hidden">
              <FormattedMessage id="photo.field.dropHint" />
            </p>
          ) : (
            <p role="alert" className="text-sm text-danger">
              <FormattedMessage id={`photo.problem.${problem}`} />
            </p>
          )}
        </div>
      </div>
      {/* Hidden pickers: the gallery or files, and the phone's own camera. */}
      <input
        ref={gallery}
        type="file"
        accept="image/*"
        hidden
        data-testid="photo-file"
        onChange={(event) => {
          void open(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="user"
        hidden
        onChange={(event) => {
          void open(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      <PhotoEditor
        start={start}
        onClose={() => {
          setStart(undefined)
        }}
        onDone={(photo) => {
          setStart(undefined)
          onChange(photo)
        }}
      />
      <span className="sr-only" aria-live="polite">
        {busy ? intl.formatMessage({ id: 'photo.field.working' }) : ''}
      </span>
    </div>
  )
}
