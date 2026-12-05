import { type Match } from '@repo/domain'
import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import { cn } from '@/lib/cn'
import { type BoardPlace } from '../team-board/board-place'
import { type SharedTeam } from './lineup-text'
import { useTeamName } from '@/lib/team-label'

/**
 * Whose lineups are shared: several of a board's teams (picked in the sheet),
 * one team from its page, or both sides of a match as they stood.
 */
export type LineupSource =
  | { kind: 'board'; place: BoardPlace; teams: readonly SharedTeam[] }
  | { kind: 'team'; place: BoardPlace; team: SharedTeam }
  /** Its sides from `sideStart` or `sideNow`, never a session's teams of now. */
  | { kind: 'match'; match: Match; home: SharedTeam; away: SharedTeam }

const { Sheet: LineupsSheet, intent } = lazySheet(() =>
  import('./lineup-share-sheet').then((module) => module.LineupShareSheet),
)

/**
 * The button that shares lineups: one line where it is mounted, with the
 * sheet's code loaded only as someone reaches for it.
 */
export function ShareLineups({
  source,
  className,
}: {
  source: LineupSource
  className?: string | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const [open, setOpen] = useState(false)
  if (source.kind === 'board' && source.teams.length === 0) return null
  const label =
    source.kind === 'team'
      ? intl.formatMessage({ id: 'share.team.label' }, { team: teamName(source.team) })
      : intl.formatMessage({
          id: source.kind === 'match' ? 'share.match.label' : 'share.board.label',
        })
  return (
    <>
      <IconButton
        label={label}
        data-testid={`share-lineups-${source.kind}`}
        className={cn('[&>svg]:size-5', className)}
        {...intent}
        onClick={() => {
          setOpen(true)
        }}
      >
        <Share2 aria-hidden="true" />
      </IconButton>
      <LineupsSheet open={open} onOpenChange={setOpen} source={source} />
    </>
  )
}
