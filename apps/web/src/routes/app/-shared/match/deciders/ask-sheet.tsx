import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'

/**
 * A short question before throwing away what was written on the board (kicks,
 * extra time): answered by its footer alone, so a small dialog from a tablet
 * up and a bottom sheet on a phone.
 */
export function AskSheet({
  open,
  onOpenChange,
  question,
  confirm,
  onConfirm,
  testId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  question: string
  /** The action itself, on the button that does it. */
  confirm: string
  onConfirm: () => void
  testId: string
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={question}
      testId={testId}
      footer={
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            fullWidth
            data-testid={`${testId}-confirm`}
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
          >
            {confirm}
          </Button>
          <Button
            variant="ghost"
            fullWidth
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="decider.keep" />
          </Button>
        </div>
      }
    />
  )
}
