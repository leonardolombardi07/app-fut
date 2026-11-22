import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'

/** Shown when a link points at something that does not exist or is not yours to see. */
export function NotFound() {
  const intl = useIntl()
  return (
    <main className="pb-nav px-4 pt-10 md:pb-10">
      <EmptyState
        title={intl.formatMessage({ id: 'common.notFound.title' })}
        description={intl.formatMessage({ id: 'common.notFound.description' })}
        action={
          <Link to="/app" className={buttonClass()}>
            <FormattedMessage id="common.notFound.action" />
          </Link>
        }
      />
    </main>
  )
}
