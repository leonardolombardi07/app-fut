import { matchEdits, type Match } from '@repo/domain'
import { RotateCcw } from 'lucide-react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import { discardMatch, restoreGame } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { DeleteItem, MoreMenu } from '../../../../-shared/confirm-delete'

/**
 * A game card's "more" menu: taking the game out of the championship, or back
 * in, where it is listed. As in the game's sheet it does not ask first: a
 * discarded game stays listed as such and the change history undoes it.
 * Nothing to do, no menu.
 */
export function GameMenu({
  championship,
  match,
  home,
  away,
}: {
  championship: Championship
  match: Match
  /** The teams' names, to tell this game's menu from the others'. */
  home: string
  away: string
}) {
  const intl = useIntl()
  const edits = matchEdits(championship.competition, match, championship.played(match))
  if (!edits.has('discard') && !edits.has('restore')) return null
  return (
    <MoreMenu
      label={intl.formatMessage({ id: 'games.more' }, { home, away })}
      testId={`game-more-${match.id}`}
      className="shrink-0"
    >
      {edits.has('discard') ? (
        <DeleteItem
          label={intl.formatMessage({ id: 'game.discard' })}
          testId={`game-more-discard-${match.id}`}
          onSelect={() => {
            void discardMatch({ matchId: match.id })
          }}
        />
      ) : (
        <MenuItem
          icon={<RotateCcw />}
          testId={`game-more-restore-${match.id}`}
          onSelect={() => {
            void restoreGame({ matchId: match.id })
          }}
        >
          {intl.formatMessage({ id: 'game.restore' })}
        </MenuItem>
      )}
    </MoreMenu>
  )
}
