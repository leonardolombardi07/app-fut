import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { NotFoundActions } from '@/lib/route-states'

/** Also for what is not yours to see. */
export function NotFound() {
  const intl = useIntl()
  return (
    <main className="pb-nav px-4 pt-10 md:pb-10">
      <EmptyState
        title={intl.formatMessage({ id: 'common.notFound.title' })}
        description={intl.formatMessage({ id: 'common.notFound.description' })}
        action={<NotFoundActions home="/app" />}
      />
    </main>
  )
}
