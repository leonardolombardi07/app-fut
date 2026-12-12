import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'

/** What `useHistoryPages` says about the pages after the ones on screen. */
type Pages = { hasMore: boolean; loading: boolean; failed: boolean; more: () => void }

/**
 * The foot of a list of a group's history served a page at a time: asks for
 * older rows on a tap, says so while they come, and offers to try again when
 * they failed. Nothing once every page is read.
 */
export function HistoryMore({ pages, testId }: { pages: Pages; testId: string }) {
  if (pages.failed) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-2 py-2 text-sm sm:flex-row sm:justify-center"
        data-testid={`${testId}-more-failed`}
      >
        <p>
          <FormattedMessage id="historyPages.failed" />
        </p>
        <Button
          variant="secondary"
          size="sm"
          data-testid={`${testId}-more-retry`}
          onClick={pages.more}
        >
          <FormattedMessage id="historyPages.retry" />
        </Button>
      </div>
    )
  }
  if (pages.loading) {
    return (
      <p role="status" className="py-2 text-center text-sm text-text-muted">
        <FormattedMessage id="historyPages.loading" />
      </p>
    )
  }
  if (!pages.hasMore) return null
  return (
    <div className="flex justify-center py-2">
      <Button variant="secondary" size="sm" data-testid={`${testId}-more`} onClick={pages.more}>
        <FormattedMessage id="historyPages.more" />
      </Button>
    </div>
  )
}
