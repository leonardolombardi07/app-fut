import { Copy } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'

/** The parts of a new player that can be copied from someone else, one at a time. */
export type CopySection = 'position' | 'details' | 'playstyles' | 'attributes'

/**
 * Copy one section from the player the form starts from. Its words name the
 * section, so several of them on one form are told apart by ear too.
 */
export function CopyButton({
  section,
  name,
  variant = 'secondary',
  testId,
  onCopy,
}: {
  section: CopySection
  /** Who it copies from, as shown. */
  name: string
  variant?: 'primary' | 'secondary'
  testId?: string
  onCopy: () => void
}) {
  return (
    <Button
      size="sm"
      variant={variant}
      /* A finger needs 44px; a mouse is fine with the smaller one. */
      className="max-md:min-h-11"
      data-testid={testId ?? `person-copy-${section}`}
      onClick={onCopy}
    >
      <Copy aria-hidden="true" className="size-4" />
      <FormattedMessage id={`create.player.copy.${section}`} values={{ name }} />
    </Button>
  )
}
