import { deciderOf, scoreOf, type Match, type MatchEvent, type TeamSheet } from '@repo/domain'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { finishMatch } from '@/lib/data'
import { scoreText } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'

/**
 * Asks first, naming the score: unlike a pelada's match, an ended game is not
 * put back in play (the format moves on from it).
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
  /* Ended from a decided shoot-out: the question names who won it, as the board did. */
  const standing = deciderOf(match, events)
  const shootout = standing?.kind === 'shootout' ? standing : undefined
  const names = {
    home: teamName(home),
    homeScore: score.home,
    awayScore: score.away,
    away: teamName(away),
  }
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'game.page.end.title' })}
      description={
        shootout?.winner !== undefined && shootout.score !== null
          ? intl.formatMessage(
              { id: 'game.page.end.description.shootout' },
              {
                ...names,
                team: teamName(shootout.winner === 'home' ? home : away),
                style: shootout.style,
                score: scoreText(shootout.score),
              },
            )
          : intl.formatMessage({ id: 'game.page.end.description' }, names)
      }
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
