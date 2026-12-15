import { ToastAnchor } from '@/lib/toast-region'
import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, Maximize2, Minimize2, X } from 'lucide-react'
import { type ReactNode, type Ref } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { SidePanel } from '@/components/ui/side-panel'
import { TitleLoading } from '@/components/ui/skeleton'
import { peekOver } from '../peek-over'

/*
 * The player panel's chrome: a column beside the screen, or the whole window.
 * Light, so the panel's frame is drawn at the press, before its code and data
 * (`../player-panel.tsx`); the body loaded on demand draws the same frame.
 */

export type FrameBack = { label: string; onBack: () => void; ref?: Ref<HTMLButtonElement> }

export function PlayerFrame({
  full,
  frameKey,
  title,
  kicker,
  back,
  actions,
  onExpand,
  onCollapse,
  onClose,
  scroller,
  testId,
  children,
}: {
  /** Over the screen rather than beside it. */
  full: boolean
  /** Beside the screen each view is drawn anew: scrolled to the top, its heading focused. */
  frameKey?: string
  /** `undefined` until the player's row is here: a bar holds its place. */
  title: string | undefined
  kicker?: string | undefined
  back?: FrameBack | undefined
  /** Before the expand or collapse button. */
  actions?: ReactNode
  /** Beside the screen only. */
  onExpand?: (() => void) | undefined
  /** Over the screen, when it may go back beside it. */
  onCollapse?: (() => void) | undefined
  onClose: () => void
  scroller?: Ref<HTMLDivElement>
  testId: string
  children: ReactNode
}) {
  const intl = useIntl()
  const closeLabel = intl.formatMessage({ id: 'common.close' })

  if (full) {
    return (
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <Dialog.Portal>
          <Dialog.Popup
            {...peekOver}
            className="pt-safe pb-safe fixed inset-0 z-30 flex flex-col bg-surface text-text"
            data-testid={`${testId}-full`}
          >
            <ToastAnchor at="top" />
            <div className="flex min-h-16 items-center gap-1 border-b border-border px-4 md:px-8">
              {back === undefined ? null : (
                <IconButton
                  ref={back.ref}
                  label={back.label}
                  className="-ml-2"
                  data-testid="player-panel-back"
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
              {onCollapse === undefined ? null : (
                <IconButton
                  label={intl.formatMessage({ id: 'roster.panel.collapse' })}
                  data-testid="player-panel-collapse"
                  onClick={onCollapse}
                >
                  <Minimize2 aria-hidden="true" className="size-4" />
                </IconButton>
              )}
              <IconButton label={closeLabel} data-testid="player-panel-close" onClick={onClose}>
                <X aria-hidden="true" />
              </IconButton>
            </div>
            <div
              ref={scroller}
              className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4 md:px-8 md:pb-6"
            >
              {children}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    )
  }

  return (
    <SidePanel
      key={frameKey}
      open
      onClose={onClose}
      title={title}
      {...(kicker === undefined ? {} : { kicker })}
      labels={{
        close: closeLabel,
        resize: intl.formatMessage({ id: 'roster.panel.resize' }),
      }}
      {...(back === undefined ? {} : { back: { label: back.label, onBack: back.onBack } })}
      actions={
        <>
          {actions}
          {onExpand === undefined ? null : (
            <IconButton
              label={intl.formatMessage({ id: 'roster.panel.expand' })}
              data-testid="player-panel-expand"
              onClick={onExpand}
            >
              <Maximize2 aria-hidden="true" className="size-4" />
            </IconButton>
          )}
        </>
      }
      testId={testId}
    >
      {children}
    </SidePanel>
  )
}
