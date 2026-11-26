import { createFileRoute } from '@tanstack/react-router'
import { useIntl } from 'react-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { Screen } from '../-shared/screen'

export const Route = createFileRoute('/app/configuracoes/')({
  component: ConfigScreen,
})

/** Placeholder for the app's own preferences, which belong to the person, not to a group. */
function ConfigScreen() {
  const intl = useIntl()
  return (
    <Screen title={intl.formatMessage({ id: 'config.title' })}>
      <EmptyState
        title={intl.formatMessage({ id: 'config.soon' })}
        description={intl.formatMessage({ id: 'config.soon.hint' })}
      />
    </Screen>
  )
}
