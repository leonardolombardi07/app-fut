import { Dialog } from '@base-ui/react/dialog'
import { Eye, PenLine, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { cn } from '@/lib/cn'
import { IconButton } from './icon-button'
import { MarkdownText } from './markdown'
import { ToastAnchor } from '@/lib/toast-region'

type View = 'write' | 'preview'

/**
 * Writing Markdown with the whole screen: the text and how it will look side
 * by side where there is room, one or the other on a phone, switched from the
 * header. The caller brings what is written in (`write`, toolbar included)
 * and the footer's actions; this keeps the preview in step with `source`.
 * Always loaded on demand (`lazySheet`), never imported statically.
 */
export function MarkdownFullScreen({
  open,
  onOpenChange,
  title,
  source,
  write,
  footer,
  testId = 'markdown-full-screen',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  source: string
  write: ReactNode
  footer: ReactNode
  testId?: string
}) {
  const intl = useIntl()
  const [view, setView] = useState<View>('write')
  const other: View = view === 'write' ? 'preview' : 'write'
  const otherLabel = intl.formatMessage({
    id: other === 'preview' ? 'markdown.preview' : 'markdown.write',
  })
  const previewTitle = intl.formatMessage({ id: 'markdown.previewTitle' })

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        {/* Above the sheet it may open from (same layer, mounted later), so Escape closes this first. */}
        <Dialog.Popup
          data-testid={testId}
          className="pt-safe @container fixed inset-0 z-50 flex flex-col bg-surface text-text"
        >
          <div className="flex shrink-0 items-center gap-1 border-b border-border py-1 pr-2 pl-4 md:pl-6">
            <Dialog.Title className="min-w-0 flex-1 truncate text-lg font-semibold">
              {title}
            </Dialog.Title>
            {/* One view at a time only where both do not fit: the other one is a tap away. */}
            <IconButton
              label={otherLabel}
              className="@3xl:hidden"
              data-testid={`${testId}-${other}`}
              onClick={() => {
                setView(other)
              }}
            >
              {other === 'preview' ? (
                <Eye aria-hidden="true" className="size-5" />
              ) : (
                <PenLine aria-hidden="true" className="size-5" />
              )}
            </IconButton>
            <IconButton
              label={intl.formatMessage({ id: 'markdown.fullScreen.close' })}
              data-testid={`${testId}-close`}
              onClick={() => {
                onOpenChange(false)
              }}
            >
              <X aria-hidden="true" />
            </IconButton>
          </div>
          <ToastAnchor />
          <div className="grid min-h-0 flex-1 grid-cols-1 @3xl:grid-cols-2">
            <div
              className={cn(
                'flex min-h-0 flex-col overflow-y-auto',
                view === 'preview' && '@max-3xl:hidden',
              )}
            >
              {write}
            </div>
            <section
              aria-label={previewTitle}
              data-testid={`${testId}-preview`}
              className={cn(
                'min-h-0 overflow-y-auto border-border bg-surface-muted px-5 py-4 @3xl:border-l md:px-6',
                view === 'write' && '@max-3xl:hidden',
              )}
            >
              <p className="mb-3 text-xs font-semibold tracking-wide text-text-muted uppercase">
                {previewTitle}
              </p>
              {source.trim() === '' ? (
                <p className="text-sm text-text-muted">
                  {intl.formatMessage({ id: 'markdown.nothing' })}
                </p>
              ) : (
                <MarkdownText source={source} className="max-w-prose" />
              )}
            </section>
          </div>
          <div className="pb-safe flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-border px-4 pt-3 md:px-6 md:pb-4">
            {footer}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
