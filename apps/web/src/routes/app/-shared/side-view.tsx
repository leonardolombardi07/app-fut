import { type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { SidePanel } from '@/components/ui/side-panel'

/**
 * The usual body of something opened with `useOpenSide`: a titled, resizable
 * column beside the screen on a desktop, a sheet on a phone.
 */
export function SideView({
  title,
  kicker,
  actions,
  back,
  footer,
  onClose,
  testId,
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
  children: ReactNode
}) {
  const intl = useIntl()
  return (
    <SidePanel
      open
      onClose={onClose}
      title={title}
      {...(kicker === undefined ? {} : { kicker })}
      {...(actions === undefined ? {} : { actions })}
      {...(back === undefined ? {} : { back })}
      {...(footer === undefined ? {} : { footer })}
      {...(testId === undefined ? {} : { testId })}
      labels={{
        close: intl.formatMessage({ id: 'common.close' }),
        resize: intl.formatMessage({ id: 'panel.resize' }),
      }}
    >
      {children}
    </SidePanel>
  )
}
