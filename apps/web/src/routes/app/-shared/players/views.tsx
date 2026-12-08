import { type MessageKey } from '@repo/i18n'
import { LayoutDashboard, List, Table2, type LucideIcon } from 'lucide-react'
import { useLayoutEffect, useState, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { HeaderAction } from '../screen'
import { type View } from './search'

/** `to` is what the phone's header button says, as it shows the view that is not on screen. */
type ViewNames = {
  about: MessageKey
  views: Record<View, { label: MessageKey; to: MessageKey; icon: LucideIcon }>
}

export const rosterViews: ViewNames = {
  about: 'roster.views',
  views: {
    lista: { label: 'roster.view.list', to: 'roster.view.toList', icon: List },
    tabela: { label: 'roster.view.table', to: 'roster.view.toTable', icon: Table2 },
  },
}

export const statsViews: ViewNames = {
  about: 'stats.views',
  views: {
    lista: { label: 'stats.tab.overview', to: 'stats.view.toOverview', icon: LayoutDashboard },
    tabela: { label: 'stats.tab.table', to: 'stats.view.toTable', icon: Table2 },
  },
}

/** Must match `@3xl/views` (48rem) in the classes that show one view before this has measured. */
const wideRem = 48

/**
 * Until it has measured (on the server and in the first paint) it is
 * `undefined`, and the screen draws both and lets CSS show one, so the server
 * and the browser agree.
 */
export function useView(
  asked: View | undefined,
  container: RefObject<HTMLElement | null>,
): View | undefined {
  const [measured, setMeasured] = useState<View>()
  useLayoutEffect(() => {
    const element = container.current
    if (asked !== undefined || element === null) return
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const observer = new ResizeObserver(([entry]) => {
      if (entry === undefined) return
      setMeasured(entry.contentRect.width >= wideRem * rem ? 'tabela' : 'lista')
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [asked, container])
  return asked ?? measured
}

export function ViewSwitch({
  names,
  value,
  onValueChange,
  testId,
}: {
  names: ViewNames
  /** `undefined` before the screen measured: nothing checked yet. */
  value: View | undefined
  onValueChange: (view: View) => void
  testId: string
}) {
  const intl = useIntl()
  return (
    <div className="max-md:hidden" data-testid={testId}>
      <Segmented
        label={intl.formatMessage({ id: names.about })}
        value={value ?? 'tabela'}
        onValueChange={onValueChange}
        options={(['lista', 'tabela'] as const).map((view) => ({
          value: view,
          label: intl.formatMessage({ id: names.views[view].label }),
        }))}
      />
    </div>
  )
}

/** Before the screen measured, a phone is on the list. */
export function PhoneViewButton({
  names,
  value,
  onValueChange,
  testId,
}: {
  names: ViewNames
  value: View | undefined
  onValueChange: (view: View) => void
  testId: string
}) {
  const intl = useIntl()
  const other: View = (value ?? 'lista') === 'lista' ? 'tabela' : 'lista'
  const target = names.views[other]
  return (
    <div className="md:hidden">
      <HeaderAction
        variant="secondary"
        icon={<target.icon />}
        label={intl.formatMessage({ id: target.to })}
        testId={testId}
        onClick={() => {
          onValueChange(other)
        }}
      />
    </div>
  )
}
