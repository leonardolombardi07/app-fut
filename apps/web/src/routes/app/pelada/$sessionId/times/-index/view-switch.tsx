import { type MessageKey } from '@repo/i18n'
import { History, Shirt } from 'lucide-react'
import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { ViewMenu, type ViewOption } from '../../../../-shared/view-menu'
import { type TeamsView } from './view'

function options(finished: boolean): readonly ViewOption<TeamsView>[] {
  const now: MessageKey = finished ? 'teamsDay.view.ended' : 'teamsDay.view.now'
  return [
    { value: 'agora', label: now, icon: Shirt },
    { value: 'partidas', label: 'teamsDay.view.byMatch', icon: History },
  ]
}

/**
 * "Agora | Por partida": the board as it stands, or every match's two teams.
 * Drawn only once the day has a match; on a day that is over the board is
 * how the teams ended. On a phone it is one button that names the view by its
 * icon and opens the two, as Quadro and Campo are beside it (C14.12): the
 * toolbar there is one row. From tablet width up both are in sight.
 */
export function ViewSwitch({
  value,
  finished,
  onValueChange,
}: {
  value: TeamsView
  finished: boolean
  onValueChange: (view: TeamsView) => void
}) {
  const intl = useIntl()
  const views = options(finished)
  return (
    <div className="shrink-0" data-testid="teams-view-switch">
      <div className="md:hidden">
        <ViewMenu
          value={value}
          onValueChange={onValueChange}
          options={views}
          about="teamsDay.view"
          testId="teams-view-switch-menu"
          collapse
        />
      </div>
      <div className="max-md:hidden">
        <Segmented
          label={intl.formatMessage({ id: 'teamsDay.view' })}
          value={value}
          onValueChange={onValueChange}
          options={views.map((view) => ({
            value: view.value,
            label: intl.formatMessage({ id: view.label }),
          }))}
        />
      </div>
    </div>
  )
}
