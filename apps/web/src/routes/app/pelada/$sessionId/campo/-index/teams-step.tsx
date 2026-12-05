import { FormattedMessage } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TeamEditor } from '../../-shared/team-editor/team-editor'
import { type SessionDay } from '../../-shared/use-session-day'

/**
 * Step 2. A suggestion from whoever is present, adjustable on the board; or no
 * teams at all for who only wants the score.
 */
export function TeamsStep({ day, onDone }: { day: SessionDay; onDone: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-4xl leading-none uppercase">
        <FormattedMessage id="teams.title" />
      </h2>
      <TeamEditor
        day={day}
        editable
        next={{ label: <FormattedMessage id="teams.play" />, onNext: onDone }}
        onPlay={onDone}
      />
      {day.play.teams.length === 0 ? (
        <Button variant="ghost" data-testid="teams-skip" onClick={onDone}>
          <FormattedMessage id="teams.skip" />
        </Button>
      ) : null}
    </div>
  )
}
