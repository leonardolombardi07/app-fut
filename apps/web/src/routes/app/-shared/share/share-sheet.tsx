import { Copy, Download, MessageCircle, Share2 } from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass, Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import { type ShareCard } from './share-image'
import { useCardFile } from './use-card-file'
import {
  copyText,
  download,
  shareFile,
  sharesFile,
  openWhatsAppWhenReady,
  shareText,
  sharesText,
  whatsAppHref,
  type SendOutcome,
} from './send'

/** One part of a message someone may leave out: a section of the day, a team. */
export type ShareChoice<Id extends string> = { id: Id; label: string }

export type ShareChoices<Id extends string> = {
  /** What the choices are, as a heading over them. */
  label: string
  options: readonly ShareChoice<Id>[]
  /** On when the sheet opens. */
  initial: readonly Id[]
}

/**
 * Sharing outside the app: what goes in the message (each part on or off), a
 * live preview as WhatsApp will show it, and in a footer that stays in view,
 * WhatsApp, the phone's own share sheet and copying. The message is built as
 * the choices change, so sending needs nothing awaited first.
 */
export function ShareSheet<Id extends string>({
  open,
  onOpenChange,
  title,
  kicker,
  choices,
  text,
  url,
  makeUrl,
  card,
  fileName = 'share.png',
  testId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  kicker?: string | undefined
  /** Absent: the message has no parts to choose. */
  choices?: ShareChoices<Id> | undefined
  /** The message for what is chosen, linking to `url`. */
  text: (chosen: ReadonlySet<Id>, url: string) => string
  /** The link back, as the preview shows it. */
  url: string
  /** Makes the link on sending (an invite nobody made yet); the preview shows `url` until then. */
  makeUrl?: (() => Promise<string>) | undefined
  /** The same content as a picture to share, drawn only while the picture is chosen. */
  card?: ((chosen: ReadonlySet<Id>, url: string) => ShareCard | undefined) | undefined
  fileName?: string
  testId: string
}) {
  const intl = useIntl()
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(() => new Set(choices?.initial ?? []))
  const [copied, setCopied] = useState(false)
  const [outcome, setOutcome] = useState<SendOutcome>()
  const message = text(chosen, url)
  const nothing = choices !== undefined && chosen.size === 0
  const native = sharesText()
  const [format, setFormat] = useState<'text' | 'image'>('text')
  const picture = card !== undefined && format === 'image'
  const drawn = useCardFile(picture && !nothing ? card(chosen, url) : undefined, fileName)

  /** The message with its final link, made now if it has to be. */
  async function final(): Promise<string> {
    return makeUrl === undefined ? message : text(chosen, await makeUrl())
  }

  function toggle(id: Id, on: boolean) {
    const next = new Set(chosen)
    if (on) next.add(id)
    else next.delete(id)
    setChosen(next)
  }

  async function copy() {
    const done = await copyText(await final())
    setOutcome(done ? undefined : 'failed')
    if (!done) return
    setCopied(true)
    window.setTimeout(() => {
      setCopied(false)
    }, 2500)
  }

  async function sendPicture(file: File) {
    if (!sharesFile(file)) {
      download(file)
      return
    }
    const result = await shareFile(file, message)
    setOutcome(result === 'failed' ? 'failed' : undefined)
  }

  async function sendNative() {
    const result = await shareText(await final())
    setOutcome(result === 'failed' ? 'failed' : undefined)
  }

  const footer = (
    <>
      <div className="grid grid-cols-2 gap-2">
        {picture ? (
          <Button
            fullWidth
            className="col-span-2"
            disabled={drawn === undefined}
            pending={drawn === undefined && !nothing}
            data-testid="share-image"
            onClick={() => {
              if (drawn) void sendPicture(drawn.file)
            }}
          >
            {drawn !== undefined && sharesFile(drawn.file) ? (
              <>
                <Share2 aria-hidden="true" className="size-5" />
                <FormattedMessage id="share.send" />
              </>
            ) : (
              <>
                <Download aria-hidden="true" className="size-5" />
                <FormattedMessage id="share.download" />
              </>
            )}
          </Button>
        ) : (
          <a
            href={whatsAppHref(message)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="share-whatsapp"
            aria-disabled={nothing || undefined}
            className={cn(
              buttonClass({ fullWidth: true }),
              'col-span-2',
              nothing && 'pointer-events-none opacity-50',
            )}
            onClick={(event) => {
              if (makeUrl === undefined) return
              /* The link is made first: the tab opens now and follows once it is. */
              event.preventDefault()
              void openWhatsAppWhenReady(final())
            }}
          >
            <MessageCircle aria-hidden="true" className="size-5" />
            <FormattedMessage id="share.whatsapp" />
          </a>
        )}
        {native && !picture ? (
          <Button
            variant="secondary"
            fullWidth
            disabled={nothing}
            data-testid="share-native"
            onClick={() => {
              void sendNative()
            }}
          >
            <Share2 aria-hidden="true" className="size-4" />
            <FormattedMessage id="share.send" />
          </Button>
        ) : null}
        <Button
          variant="secondary"
          fullWidth
          disabled={nothing}
          data-testid="share-copy"
          className={cn((!native || picture) && 'col-span-2')}
          onClick={() => {
            void copy()
          }}
        >
          <Copy aria-hidden="true" className="size-4" />
          <FormattedMessage id="share.copy" />
        </Button>
      </div>
      <p role="status" className="text-center text-sm text-text-muted empty:hidden">
        {copied ? <FormattedMessage id="share.copied" /> : null}
        {outcome === 'failed' ? <FormattedMessage id="share.failed" /> : null}
      </p>
    </>
  )

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      {...(kicker === undefined ? {} : { kicker })}
      size={choices === undefined ? 'base' : 'wide'}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      footer={footer}
      testId={testId}
    >
      {/* Options beside the preview where the sheet is wide enough, one above the other where not. */}
      <div className="@container">
        <div
          className={cn(
            'grid grid-cols-1 gap-5',
            choices !== undefined && '@2xl:grid-cols-2 @2xl:items-start',
          )}
        >
          {choices === undefined ? null : (
            <fieldset className="flex min-w-0 flex-col gap-1" data-testid="share-choices">
              <legend className="mb-2 text-sm font-semibold tracking-wide text-text-muted uppercase">
                {choices.label}
              </legend>
              {choices.options.map((option) => (
                <div key={option.id} data-testid={`share-choice-${option.id}`}>
                  <Switch
                    label={option.label}
                    checked={chosen.has(option.id)}
                    onCheckedChange={(on) => {
                      toggle(option.id, on)
                    }}
                  />
                </div>
              ))}
              {nothing ? (
                <p className="text-sm text-text-muted">
                  <FormattedMessage id="share.part.empty" />
                </p>
              ) : null}
            </fieldset>
          )}
          <section className="flex min-w-0 flex-col gap-2" aria-labelledby={`${testId}-preview`}>
            <h3
              id={`${testId}-preview`}
              className="text-sm font-semibold tracking-wide text-text-muted uppercase"
            >
              <FormattedMessage id="share.preview" />
            </h3>
            {card === undefined ? null : (
              <Segmented
                label={intl.formatMessage({ id: 'share.format' })}
                value={format}
                onValueChange={setFormat}
                options={[
                  { value: 'text', label: intl.formatMessage({ id: 'share.format.text' }) },
                  { value: 'image', label: intl.formatMessage({ id: 'share.format.image' }) },
                ]}
              />
            )}
            {!picture ? (
              <Preview text={message} />
            ) : drawn === undefined ? (
              <p className="rounded-2xl bg-surface-muted p-4 text-sm text-text-muted" role="status">
                {nothing ? null : <FormattedMessage id="share.image.drawing" />}
              </p>
            ) : (
              <img
                src={drawn.url}
                alt={intl.formatMessage({ id: 'share.image.alt' })}
                className="w-full rounded-2xl border border-border"
                data-testid="share-image-preview"
              />
            )}
          </section>
        </div>
      </div>
    </Sheet>
  )
}

/** WhatsApp's marks as it draws them: `*bold*` and `_italic_`, within one line. */
const markup = /(\*[^*\n]+\*|_[^_\n]+_)/g

function styled(line: string): ReactNode[] {
  return line.split(markup).map((piece, index) => {
    if (piece.length > 2 && piece.startsWith('*') && piece.endsWith('*')) {
      return <strong key={index}>{piece.slice(1, -1)}</strong>
    }
    if (piece.length > 2 && piece.startsWith('_') && piece.endsWith('_')) {
      return <em key={index}>{piece.slice(1, -1)}</em>
    }
    return <Fragment key={index}>{piece}</Fragment>
  })
}

/** The message as a chat bubble, read as the people receiving it will see it. */
function Preview({ text }: { text: string }) {
  return (
    <div
      className="rounded-2xl rounded-tl-sm bg-surface-muted p-4 text-sm leading-relaxed break-words"
      data-testid="share-preview"
    >
      {text.split('\n').map((line, index) => (
        <Fragment key={index}>
          {index > 0 ? <br /> : null}
          {styled(line)}
        </Fragment>
      ))}
    </div>
  )
}
