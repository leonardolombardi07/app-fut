import { ToastAnchor } from '@/lib/toast-region'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, Maximize2, Minimize2, X } from 'lucide-react'
import { Suspense, useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { SidePanel, useSplitView } from '@/components/ui/side-panel'
import { Loading, TitleLoading } from '@/components/ui/skeleton'
import { peekOver } from './peek-over'
import { useSideFull } from './side-full'

/** The usual body of something opened with `useOpenSide`. */
export function SideView({
  title,
  kicker,
  actions,
  back,
  footer,
  onClose,
  testId,
  column = false,
  skeleton,
  children,
}: {
  /** `undefined` while what names it loads: a bar holds its place. */
  title: string | undefined
  kicker?: string
  actions?: ReactNode
  /** Opened from a list in the same panel. */
  back?: { label: string; onBack: () => void }
  footer?: ReactNode
  onClose: () => void
  testId?: string
  /** Stays a column even beside a screen that owns the window (the participants). */
  column?: boolean
  /** The body's outline while what it reads arrives; a generic column of blocks without. */
  skeleton?: ReactNode
  children: ReactNode
}) {
  const intl = useIntl()
  const split = useSplitView()
  const [expanded, setExpanded] = useState(false)
  /* A screen that owns the window has no column to share: the view opens over it. */
  const full = useSideFull() && !column
  const closeLabel = intl.formatMessage({ id: 'common.close' })
  /* What the view reads waits inside its frame, which opens at the press. */
  const body = <Suspense fallback={<Loading>{skeleton}</Loading>}>{children}</Suspense>
  const foot = footer === undefined ? undefined : <Suspense fallback={null}>{footer}</Suspense>

  if (split && (expanded || full)) {
    return (
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <Dialog.Portal>
          {/* A player opened from inside still opens over it, as from the column. */}
          <Dialog.Popup
            {...peekOver}
            data-testid={testId === undefined ? undefined : `${testId}-full`}
            className="fixed inset-0 z-30 flex flex-col bg-surface text-text"
          >
            <ToastAnchor at="top" />
            <div className="flex min-h-16 items-center gap-1 border-b border-border px-8">
              {back === undefined ? null : (
                <IconButton
                  label={back.label}
                  className="-ml-2"
                  data-testid="side-view-back"
                  onClick={back.onBack}
                >
                  <ArrowLeft aria-hidden="true" />
                </IconButton>
              )}
              <div className="min-w-0 flex-1">
                {kicker === undefined ? null : (
                  <p className="truncate text-xs font-semibold tracking-wide text-text-muted uppercase">
                    {kicker}
                  </p>
                )}
                <Dialog.Title className="truncate text-lg font-semibold">
                  {title ?? <TitleLoading />}
                </Dialog.Title>
              </div>
              {actions}
              {full ? null : (
                <IconButton
                  label={intl.formatMessage({ id: 'panel.collapse' })}
                  data-testid="side-view-collapse"
                  onClick={() => {
                    setExpanded(false)
                  }}
                >
                  <Minimize2 aria-hidden="true" className="size-4" />
                </IconButton>
              )}
              <IconButton label={closeLabel} data-testid="side-view-close" onClick={onClose}>
                <X aria-hidden="true" />
              </IconButton>
            </div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
              <div className="@container mx-auto flex w-full max-w-5xl flex-col gap-4 px-8 py-6">
                {body}
              </div>
            </div>
            {foot === undefined ? null : (
              <div className="border-t border-border px-8 py-3">{foot}</div>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    )
  }

  return (
    <SidePanel
      open
      onClose={onClose}
      title={title}
      {...(kicker === undefined ? {} : { kicker })}
      {...(back === undefined ? {} : { back })}
      {...(foot === undefined ? {} : { footer: foot })}
      {...(testId === undefined ? {} : { testId })}
      actions={
        <>
          {actions}
          {split ? (
            <IconButton
              label={intl.formatMessage({ id: 'panel.expand' })}
              data-testid="side-view-expand"
              onClick={() => {
                setExpanded(true)
              }}
            >
              <Maximize2 aria-hidden="true" className="size-4" />
            </IconButton>
          ) : null}
        </>
      }
      labels={{
        close: closeLabel,
        resize: intl.formatMessage({ id: 'panel.resize' }),
      }}
    >
      {body}
    </SidePanel>
  )
}

/**
 * A view's frame before the view itself can draw: its code is on its way, or
 * it reads what names it. The shell's host shows it while the view suspends.
 */
export function SideLoading({
  title,
  kicker,
  onClose,
}: {
  /** When the opener knows it; a bar holds its place without. */
  title?: string
  kicker?: string
  onClose: () => void
}) {
  return (
    <SideView
      title={title}
      {...(kicker === undefined ? {} : { kicker })}
      onClose={onClose}
      testId="side-loading"
    >
      <Loading />
    </SideView>
  )
}
