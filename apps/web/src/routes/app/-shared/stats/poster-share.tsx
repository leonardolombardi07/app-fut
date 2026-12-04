import { Check, Copy, Download, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { fullName, initials, shownPhoto, type Player } from '@repo/domain'
import { photoUrl } from '@/lib/data'
import { type Poster, type PosterFace } from './poster'

/** The drawing code loads on demand: most cards are never shared. Fetched on intent. */
function loadPoster() {
  return import('./poster')
}

function preloadPoster(): void {
  void loadPoster()
}

/** A player's face on a poster: the photo the app would show (never a minor's), else initials. */
export function posterFace(
  player: Pick<Player, 'firstName' | 'lastName' | 'nickname' | 'ageBand' | 'photo'>,
): PosterFace {
  const photo = shownPhoto(player)
  return {
    initials: initials(fullName(player)),
    ...(photo === undefined ? {} : { photo: photoUrl(photo) }),
  }
}

type Preview = { file: File; url: string; canShare: boolean; canCopy: boolean }

function shareable(file: File): boolean {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

/**
 * A card's way out of the app: its poster, shown first so the sender sees what
 * goes, then handed to the phone's share sheet, saved, or copied. The picture
 * is ready before any of those is tapped, so the tap itself does the sharing.
 */
export function PosterShare({
  poster,
  text,
  url,
  fileName,
  testId,
}: {
  /** Built when asked for: most cards are never shared. */
  poster: () => Poster
  /** The words that go along where the channel takes them. */
  text: string
  url: string
  /** Without the extension. */
  fileName: string
  testId: string
}) {
  const intl = useIntl()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [preview, setPreview] = useState<Preview>()
  const [copied, setCopied] = useState(false)
  const previewUrl = preview?.url
  useEffect(() => {
    if (previewUrl === undefined) return
    return () => {
      URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  async function open(): Promise<void> {
    setBusy(true)
    setFailed(false)
    setCopied(false)
    const made = poster()
    const blob = await loadPoster()
      .then((module) => module.renderPoster(made))
      .catch(() => undefined)
    setBusy(false)
    if (!blob) {
      setFailed(true)
      return
    }
    const file = new File([blob], `${fileName}.png`, { type: 'image/png' })
    setPreview({
      file,
      url: URL.createObjectURL(blob),
      canShare: shareable(file),
      canCopy: typeof ClipboardItem === 'function',
    })
  }

  return (
    <>
      <button
        type="button"
        data-testid={testId}
        aria-busy={busy || undefined}
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-volt px-4 text-sm font-semibold text-on-volt active:scale-95 disabled:opacity-50"
        onPointerEnter={preloadPoster}
        onFocus={preloadPoster}
        onTouchStart={preloadPoster}
        onClick={() => {
          void open()
        }}
      >
        <Share2 aria-hidden="true" className="size-4" />
        {intl.formatMessage({ id: failed ? 'stats.poster.failed' : 'stats.highlight.share' })}
      </button>
      <Sheet
        labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
        open={preview !== undefined}
        onOpenChange={(next) => {
          if (!next) setPreview(undefined)
        }}
        title={intl.formatMessage({ id: 'stats.poster.title' })}
        description={intl.formatMessage({ id: 'stats.poster.hint' })}
        {...(preview === undefined
          ? {}
          : {
              footer: (
                <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
                  {preview.canShare ? (
                    <Button
                      data-testid="poster-share"
                      onClick={() => {
                        /* Closing the share sheet rejects too; there is nothing to report. */
                        void navigator
                          .share({ files: [preview.file], text, url })
                          .catch(() => undefined)
                      }}
                    >
                      <Share2 aria-hidden="true" className="size-4" />
                      <FormattedMessage id="stats.highlight.share" />
                    </Button>
                  ) : null}
                  <a
                    href={preview.url}
                    download={preview.file.name}
                    data-testid="poster-download"
                    className={buttonClass({ variant: preview.canShare ? 'secondary' : 'primary' })}
                  >
                    <Download aria-hidden="true" className="size-4" />
                    <FormattedMessage id="stats.poster.download" />
                  </a>
                  {preview.canCopy ? (
                    <Button
                      variant="secondary"
                      data-testid="poster-copy"
                      onClick={() => {
                        void navigator.clipboard
                          .write([new ClipboardItem({ [preview.file.type]: preview.file })])
                          .then(
                            () => {
                              setCopied(true)
                            },
                            () => undefined,
                          )
                      }}
                    >
                      {copied ? (
                        <Check aria-hidden="true" className="size-4" />
                      ) : (
                        <Copy aria-hidden="true" className="size-4" />
                      )}
                      <FormattedMessage id={copied ? 'stats.poster.copied' : 'stats.poster.copy'} />
                    </Button>
                  ) : null}
                </div>
              ),
            })}
      >
        {preview === undefined ? null : (
          <div className="flex flex-col items-center gap-4" data-testid="poster-preview">
            <img
              src={preview.url}
              alt={intl.formatMessage({ id: 'stats.poster.alt' }, { text })}
              className="max-h-128 w-auto rounded-xl border border-border"
            />
          </div>
        )}
      </Sheet>
    </>
  )
}
