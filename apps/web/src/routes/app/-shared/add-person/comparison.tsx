import { groupValue, groupsFor, overallOf, type Attributes, type Position } from '@repo/domain'
import { FormattedMessage, useIntl } from 'react-intl'
import { useFormat } from '@/lib/format'
import { ScoreBar } from '../skill/score-bar'
import { CopyButton } from './copy-button'

/** Someone's attributes beside the new player's, over the groups that count for the position. */
export function Comparison({
  name,
  theirs,
  yours,
  position,
  onCopy,
}: {
  name: string
  theirs: Attributes
  yours: Attributes
  position: Position | undefined
  onCopy: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <div
      className="flex flex-col gap-3 rounded-xl bg-surface-muted p-3"
      data-testid="person-compare"
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-text-muted">
            <th scope="col" className="w-2/5 py-1 text-left font-normal">
              {position === undefined ? (
                <FormattedMessage id="create.player.copy.overallAll" />
              ) : (
                <FormattedMessage
                  id="create.player.copy.overallAs"
                  values={{ position: intl.formatMessage({ id: `position.${position}` }) }}
                />
              )}
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              <FormattedMessage id="create.player.copy.theirs" values={{ name }} />
            </th>
            <th scope="col" className="w-12 py-1 text-right font-normal">
              <FormattedMessage id="create.player.copy.yours" />
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="font-semibold">
            <th scope="row" className="py-1 text-left">
              <FormattedMessage id="attribute.overall" />
            </th>
            <td className="py-1 text-right tabular-nums">
              {format.score(overallOf(theirs, position))}
            </td>
            <td className="py-1 text-right tabular-nums">
              {format.score(overallOf(yours, position))}
            </td>
          </tr>
          {groupsFor(position).map((group) => {
            const value = groupValue(theirs, group)
            return (
              <tr key={group}>
                <th scope="row" className="py-1 text-left font-normal">
                  <FormattedMessage id={`attribute.group.${group}`} />
                </th>
                <td className="py-1">
                  <span className="flex items-center justify-end gap-2">
                    <span className="hidden w-16 sm:block">
                      <ScoreBar value={value} />
                    </span>
                    <span className="tabular-nums">{format.score(value)}</span>
                  </span>
                </td>
                <td className="py-1 text-right text-text-muted tabular-nums">
                  {format.score(groupValue(yours, group))}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <CopyButton
        section="attributes"
        name={name}
        variant="primary"
        testId="person-copy-apply"
        onCopy={onCopy}
      />
    </div>
  )
}
