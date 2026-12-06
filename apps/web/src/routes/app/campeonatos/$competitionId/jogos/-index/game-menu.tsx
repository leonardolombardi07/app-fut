import { matchEdits, type Match } from '@repo/domain'
import { CalendarCog, RotateCcw } from 'lucide-react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import { discardMatch, restoreGame } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { DeleteItem, MoreMenu } from '../../../../-shared/confirm-delete'

/**
 * A game card's "more" menu: its plan (the game's sheet, since the card opens
 * the game's page), and taking the game out of the championship, or back in.
 * As in the sheet it does not ask first: a discarded game stays listed as such,
 * and this same menu puts it back.
 */
export function GameMenu({
  championship,
  match,
  home,
  away,
  onPlan,
}: {
  championship: Championship
  match: Match
  /** The teams' names, to tell this game's menu from the others'. */
  home: string
  away: string
  /** Opens the game's sheet: when, where, between whom, the result. */
  onPlan: () => void
}) {
  const intl = useIntl()
  const edits = matchEdits(championship.competition, match, championship.played(match))
  return (
    <MoreMenu
      label={intl.formatMessage({ id: 'games.more' }, { home, away })}
      testId={`game-more-${match.id}`}
      className="shrink-0"
    >
      <MenuItem icon={<CalendarCog />} testId={`game-more-plan-${match.id}`} onSelect={onPlan}>
        {intl.formatMessage({ id: 'game.page.plan' })}
      </MenuItem>
      {edits.has('discard') ? (
        <DeleteItem
          label={intl.formatMessage({ id: 'game.discard' })}
          testId={`game-more-discard-${match.id}`}
          onSelect={() => {
            void discardMatch({ matchId: match.id })
          }}
        />
      ) : edits.has('restore') ? (
        <MenuItem
          icon={<RotateCcw />}
          testId={`game-more-restore-${match.id}`}
          onSelect={() => {
            void restoreGame({ matchId: match.id })
          }}
        >
          {intl.formatMessage({ id: 'game.restore' })}
        </MenuItem>
      ) : null}
    </MoreMenu>
  )
}
