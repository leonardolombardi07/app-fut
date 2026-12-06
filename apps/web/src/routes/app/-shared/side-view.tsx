import { ToastAnchor } from '@/components/ui/toast'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, Maximize2, Minimize2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { SidePanel, useSplitView } from '@/components/ui/side-panel'
import { peekOver } from './peek-over'
import { useSideFull } from './player-peek'

/**
 * The usual body of something opened with `useOpenSide`: a titled, resizable
 * column beside the screen on a desktop, which can open to the whole screen
 * and back, and a sheet on a phone.
 */
export function SideView({
  title,
  kicker,
  actions,
  back,
  footer,
  onClose,
  testId,
  column = false,
  children,
}: {
  title: string
  kicker?: string
  actions?: ReactNode
  /** Opened from a list in the same panel: the way back to it. */
  back?: { label: string; onBack: () => void }
  footer?: ReactNode
  onClose: () => void
  testId?: string
  /**
   * Stays a resizable column even beside a screen that owns the window (the
   * participants, C7.2.6), which lays out beside it; others open over it.
   */
  column?: boolean
  children: ReactNode
}) {
  const intl = useIntl()
  const split = useSplitView()
  const [expanded, setExpanded] = useState(false)
  /* A screen that owns the window has no column to share: the view opens over it. */
  const full = useSideFull() && !column
  const closeLabel = intl.formatMessage({ id: 'common.close' })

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
                <Dialog.Title className="truncate text-lg font-semibold">{title}</Dialog.Title>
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
                {children}
              </div>
            </div>
            {footer === undefined ? null : (
              <div className="border-t border-border px-8 py-3">{footer}</div>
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
      {...(footer === undefined ? {} : { footer })}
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
      {children}
    </SidePanel>
  )
}
