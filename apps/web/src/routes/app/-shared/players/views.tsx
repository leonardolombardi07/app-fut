import { type MessageKey } from '@repo/i18n'
import { List, Table2, type LucideIcon } from 'lucide-react'
import { useLayoutEffect, useState, type RefObject } from 'react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { useSideDock } from '@/lib/side-dock'
import { HeaderAction } from '../screen'
import { type ListView, type View } from './search'

/** `to` is what the phone's button says, as it shows the view that is not on screen. */
type ViewNames = {
  about: MessageKey
  views: Record<ListView, { label: MessageKey; to: MessageKey; icon: LucideIcon }>
}

export const rosterViews: ViewNames = {
  about: 'roster.views',
  views: {
    lista: { label: 'roster.view.list', to: 'roster.view.toList', icon: List },
    tabela: { label: 'roster.view.table', to: 'roster.view.toTable', icon: Table2 },
  },
}

/** Must match `@3xl/views` (48rem) in the classes that show one view before this has measured. */
const wideRem = 48

/**
 * `undefined` only on the server and in the render before the first layout
 * effect, which measures before the browser paints. A screen that is never
 * server-rendered (`/app`) draws its rows once the view is known: drawing both
 * views in that first render cost as much as the screen itself (C25.2). One
 * that is server-rendered draws both and lets CSS show one, so the server and
 * the browser agree. Measured even while a view is asked for, so dropping the
 * ask later never goes back to `undefined` and unmounts what was drawn.
 */
export function useView(
  asked: ListView | undefined,
  container: RefObject<HTMLElement | null>,
): ListView | undefined {
  const [measured, setMeasured] = useState<ListView>()
  const dock = useSideDock()
  useLayoutEffect(() => {
    const element = container.current
    if (element === null) return
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    /* A docked side panel takes its room from here: counted in, opening one never flips the view. */
    function dockedWidth(): number {
      return [...(dock?.children ?? [])].reduce(
        (sum, panel) => sum + (panel instanceof HTMLElement ? panel.offsetWidth : 0),
        0,
      )
    }
    function viewOf(width: number): ListView {
      return width >= wideRem * rem ? 'tabela' : 'lista'
    }
    /* Now, before paint: the observer's first answer comes after it. */
    const style = getComputedStyle(element)
    setMeasured(
      viewOf(
        element.clientWidth -
          Number.parseFloat(style.paddingLeft) -
          Number.parseFloat(style.paddingRight) +
          dockedWidth(),
      ),
    )
    const observer = new ResizeObserver(([entry]) => {
      if (entry === undefined) return
      setMeasured(viewOf(entry.contentRect.width + dockedWidth()))
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [container, dock])
  return asked ?? measured
}

/** From tablet width; a phone has `PhoneViewButton` in its place. */
export function ViewSwitch({
  names,
  value,
  onValueChange,
  testId,
}: {
  names: ViewNames
  /** `undefined` before the screen measured: nothing checked yet. */
  value: ListView | undefined
  onValueChange: (view: ListView) => void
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
  value: ListView | undefined
  onValueChange: (view: ListView) => void
  testId: string
}) {
  const intl = useIntl()
  const other: ListView = (value ?? 'lista') === 'lista' ? 'tabela' : 'lista'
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

/** Three short words, so one switch fits a phone too. */
export function RankingsSwitch({
  value,
  onValueChange,
}: {
  /** `undefined` before the screen measured: nothing checked yet. */
  value: View | undefined
  onValueChange: (view: View) => void
}) {
  const intl = useIntl()
  const options: readonly { value: View; label: MessageKey }[] = [
    { value: 'lideres', label: 'stats.rankings.view.leaders' },
    { value: 'lista', label: 'stats.rankings.view.list' },
    { value: 'tabela', label: 'stats.rankings.view.table' },
  ]
  function switchOn(checked: View) {
    return (
      <Segmented
        label={intl.formatMessage({ id: 'stats.rankings.views' })}
        value={checked}
        onValueChange={onValueChange}
        options={options.map((option) => ({
          value: option.value,
          label: intl.formatMessage({ id: option.label }),
        }))}
      />
    )
  }
  /* Before the screen measured, each width checks the view its CSS shows. */
  return (
    <div className="shrink-0" data-testid="rankings-view">
      {value === undefined ? (
        <>
          <div className="@3xl/views:hidden">{switchOn('lista')}</div>
          <div className="hidden @3xl/views:block">{switchOn('tabela')}</div>
        </>
      ) : (
        switchOn(value)
      )}
    </div>
  )
}
