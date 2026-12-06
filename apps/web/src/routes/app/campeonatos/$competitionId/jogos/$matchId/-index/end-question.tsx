import { scoreOf, type Match, type MatchEvent, type TeamSheet } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { finishMatch } from '@/lib/data'
import { useTeamName } from '@/lib/team-label'

/**
 * "Fim de jogo" on a championship game asks first, naming the score: unlike
 * a pelada's match, an ended game is not put back in play (the format moves
 * on from it), so a slip of the thumb would stop the clock for good. A short
 * question answered by its footer alone: a small dialog from a tablet up.
 */
export function EndQuestion({
  open,
  onOpenChange,
  match,
  events,
  home,
  away,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  match: Match
  events: readonly MatchEvent[]
  home: TeamSheet
  away: TeamSheet
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [ending, setEnding] = useState(false)
  const score = scoreOf(match, events)
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'game.page.end.title' })}
      description={intl.formatMessage(
        { id: 'game.page.end.description' },
        {
          home: teamName(home),
          homeScore: score.home,
          awayScore: score.away,
          away: teamName(away),
        },
      )}
      testId="game-end-dialog"
      footer={
        <div className="flex flex-col gap-2">
          <Button
            fullWidth
            pending={ending}
            data-testid="game-end-confirm"
            onClick={() => {
              setEnding(true)
              void finishMatch({ matchId: match.id }).then(() => {
                setEnding(false)
                onOpenChange(false)
              })
            }}
          >
            <FormattedMessage id="game.page.end.confirm" />
          </Button>
          <Button
            variant="ghost"
            fullWidth
            onClick={() => {
              onOpenChange(false)
            }}
          >
            <FormattedMessage id="game.page.end.keep" />
          </Button>
        </div>
      }
    />
  )
}
