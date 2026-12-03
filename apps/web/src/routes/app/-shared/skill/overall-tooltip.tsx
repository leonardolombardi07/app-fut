import { type Attributes, type Position } from '@repo/domain'
import { type ReactElement } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Tooltip } from '@/components/ui/tooltip'
import { useFormat } from '@/lib/format'
import { cardFaces } from '../player-view/player-card'

/**
 * The overall ("Geral") with what it is made of on hover: the six groups, or
 * a goalkeeper's five skills, as the player's card lists them. Plain numbers,
 * no coloured cells: it explains a number, it does not grade it. An unknown
 * group is a dash.
 */
export function OverallTooltip({
  attributes,
  position,
  children,
}: {
  attributes: Attributes
  position: Position
  /** What shows the overall. It receives the trigger props. */
  children: ReactElement<Record<string, unknown>>
}) {
  const intl = useIntl()
  const format = useFormat()
  const faces = cardFaces(attributes, position === 'goalkeeper')
  return (
    <Tooltip
      card={
        <div className="flex flex-col gap-1.5" data-testid="overall-tooltip">
          <p className="text-xs font-semibold text-text-muted">
            <FormattedMessage id="overall.summary" />
          </p>
          <dl className="grid grid-cols-3 gap-x-4 gap-y-1">
            {faces.map((face) => (
              <div key={face.key} className="flex items-baseline justify-between gap-2">
                <dt className="text-xs font-semibold text-text-muted uppercase">
                  <abbr title={intl.formatMessage({ id: face.name })} className="no-underline">
                    <FormattedMessage id={face.short} />
                  </abbr>
                </dt>
                <dd className="font-semibold tabular-nums">{format.score(face.value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      }
    >
      {children}
    </Tooltip>
  )
}
