import { Ruler } from 'lucide-react'
import { FormattedMessage, useIntl } from 'react-intl'
import { lazySheet } from '@/components/ui/sheet'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/cn'
import { chipClass } from '@/components/ui/chip'

/*
 * A whole editor (the scale, the comparison, the test teams and the
 * balancer under them): its code and its text load as its button is neared.
 */
export const ratingEditor = lazySheet(() =>
  import('./rating-editor').then((module) => module.RatingEditor),
)

/** The way in, from wherever a table of attributes is edited. */
export function ScaleButton({ onClick }: { onClick: () => void }) {
  const intl = useIntl()
  return (
    <Tooltip label={intl.formatMessage({ id: 'attribute.scale.help' })}>
      <button
        type="button"
        data-testid="attribute-scale-open"
        className={cn(chipClass(false), 'shrink-0 max-md:min-w-11 max-md:px-3')}
        onClick={onClick}
        {...ratingEditor.intent}
      >
        <Ruler aria-hidden="true" className="size-4" />
        {/* On a phone only the ruler shows, so the search and filters beside it keep their room. */}
        <span className="max-md:sr-only">
          <FormattedMessage id="attribute.scale.open" />
        </span>
      </button>
    </Tooltip>
  )
}
