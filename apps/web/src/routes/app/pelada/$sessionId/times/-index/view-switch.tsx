import { useIntl } from 'react-intl'
import { Segmented } from '@/components/ui/segmented'
import { type TeamsView } from './view'

/**
 * "Agora | Por partida": the board as it stands, or every match's two teams.
 * Drawn only once the day has a match; on a day that is over the board is
 * how the teams ended.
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
  return (
    <div className="shrink-0" data-testid="teams-view-switch">
      <Segmented
        label={intl.formatMessage({ id: 'teamsDay.view' })}
        value={value}
        onValueChange={onValueChange}
        options={[
          {
            value: 'agora',
            label: intl.formatMessage({
              id: finished ? 'teamsDay.view.ended' : 'teamsDay.view.now',
            }),
          },
          { value: 'partidas', label: intl.formatMessage({ id: 'teamsDay.view.byMatch' }) },
        ]}
      />
    </div>
  )
}
