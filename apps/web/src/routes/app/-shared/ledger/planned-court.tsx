import { splitEvenly, type Centavos, type PlayerId } from '@repo/domain'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { categoryIcon } from './model'

const Icon = categoryIcon.court

/**
 * The price set when the pelada was marked, before it is money: a line in the
 * pelada's expenses that says what each one will carry, recorded among those
 * present when the day is finished. Derived, never stored, and outside every
 * total, since nothing has moved yet. Dashed so it never reads as an entry.
 */
export function PlannedCourt({
  amount,
  among,
  viewer,
  onRecord,
}: {
  amount: Centavos
  /** Who would carry it today: those in, in the order they answered. */
  among: readonly PlayerId[]
  viewer: PlayerId
  /** Records it now with the court shortcut; absent for who may not record it. */
  onRecord: (() => void) | undefined
}) {
  const format = useFormat()
  const shares = among.length === 0 ? [] : splitEvenly(amount, among.length)
  const index = among.indexOf(viewer)
  const mine = index === -1 ? undefined : shares[index]
  return (
    /* Laid out by its own width, like the list it heads. */
    <div className="@container/planned">
      <div
        className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-3 @lg/planned:flex-row @lg/planned:items-center"
        data-testid="planned-court"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-text">
            <Icon aria-hidden="true" className="size-5" />
          </span>
          {/* The title shares its line with the amount only; the details wrap beneath. */}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate font-semibold">
                <FormattedMessage id="ledger.planned.court" />
              </span>
              <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
                {format.money(amount)}
              </span>
            </span>
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 flex-1 text-sm text-text-muted">
                <FormattedMessage id="ledger.planned.notYet" />
                {dot}
                {among.length === 0 ? (
                  <FormattedMessage id="ledger.planned.nobody" />
                ) : (
                  <FormattedMessage
                    id="ledger.planned.share"
                    values={{ count: among.length, share: format.money(shares[0] ?? 0) }}
                  />
                )}
              </span>
              {/* Where it is narrow, the even share beside it already says the viewer's. */}
              {mine === undefined ? null : (
                <span className="shrink-0 text-xs font-semibold whitespace-nowrap text-text-muted @max-md/planned:hidden">
                  <FormattedMessage
                    id="ledger.planned.yours"
                    values={{ amount: format.money(mine) }}
                  />
                </span>
              )}
            </span>
          </span>
        </div>
        {onRecord === undefined || among.length === 0 ? null : (
          <Button
            variant="secondary"
            size="sm"
            className="w-full max-md:min-h-11 @lg/planned:w-auto"
            data-testid="planned-court-record"
            onClick={onRecord}
          >
            <FormattedMessage id="ledger.planned.record" />
          </Button>
        )}
      </div>
    </div>
  )
}
