import { useIntl } from 'react-intl'
import { FormattedMessage } from 'react-intl'
import { Sheet, SheetFooter } from '@/components/ui/sheet'
import { useUploads } from '@/lib/data'
import { UploadActions, UploadOverview, UploadTiles } from './upload-tiles'

/** Every file still on its way, from any screen: opened from the shell's line. */
export function UploadsSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const intl = useIntl()
  const items = useUploads()
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'uploads.title' })}
      help={intl.formatMessage({ id: 'uploads.help' })}
      size="wide"
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="uploads-sheet"
    >
      {items.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="uploads.empty" />
        </p>
      ) : (
        <UploadTiles items={items} />
      )}
      <SheetFooter>
        {items.length === 0 ? null : <UploadOverview items={items} />}
        <UploadActions
          items={items}
          onKeepGoing={() => {
            onOpenChange(false)
          }}
        />
      </SheetFooter>
    </Sheet>
  )
}
