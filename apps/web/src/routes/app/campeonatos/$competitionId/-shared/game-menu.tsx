import { matchEdits, planOf, type Match, type MatchId } from '@repo/domain'
import { CalendarClock, Pencil, RotateCcw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { MenuItem } from '@/components/ui/menu'
import { WhileOpen } from '@/components/ui/sheet'
import { discardMatch, restoreGame } from '@/lib/data'
import { type Championship } from '@/lib/competition/use-championship'
import { DeleteItem, MoreMenu } from '../../../-shared/confirm-delete'
import { useCourts } from './championship-hub'
import { GameSheet } from './game-sheet'
import { ScheduleSheet } from './schedule-sheet'

/**
 * The words of scheduling a game, the same wherever it is offered (C14.14):
 * "Agendar" for a game that never had a date, "Reagendar" for one that has
 * one or lost it to a postponement (C16.15), both with the calendar-and-clock
 * icon. Starting is "Começar jogo" with a play
 * icon, and only on the game's page.
 */
export function scheduleLabel(match: Match): 'game.schedule' | 'game.reschedule' {
  return match.scheduledAt === undefined && planOf(match).postponed === null
    ? 'game.schedule'
    : 'game.reschedule'
}

/**
 * The two sheets an organizer opens on a game from a list: scheduling it and
 * editing it. One screen holds one of each; `schedule` and `edit` open them.
 */
export function useGameSheets(championship: Championship): {
  schedule: (match: Match) => void
  edit: (match: Match) => void
  sheets: ReactNode
} {
  const courts = useCourts(championship.competition)
  const [editId, setEditId] = useState<MatchId>()
  /* Kept while the sheet closes, so it still has its game to show. */
  const [scheduling, setScheduling] = useState<{ matchId: MatchId; open: boolean }>()
  const scheduled = championship.matches.find((row) => row.id === scheduling?.matchId)
  return {
    schedule: (match) => {
      setScheduling({ matchId: match.id, open: true })
    },
    edit: (match) => {
      setEditId(match.id)
    },
    sheets: (
      <>
        <GameSheet
          championship={championship}
          matchId={championship.matches.find((row) => row.id === editId)?.id}
          onClose={() => {
            setEditId(undefined)
          }}
        />
        <WhileOpen open={scheduling?.open === true}>
          {scheduled && scheduling ? (
            <ScheduleSheet
              key={scheduled.id}
              open={scheduling.open}
              onOpenChange={(open) => {
                setScheduling({ ...scheduling, open })
              }}
              championship={championship}
              match={scheduled}
              courts={courts}
            />
          ) : null}
        </WhileOpen>
      </>
    ),
  }
}

/**
 * A game card's "more" menu, for an organizer (the card itself opens the
 * game's page): scheduling it, editing it, and taking it out of the
 * championship or back in. Taking out does not ask first: a discarded game
 * stays listed as such, and this same menu puts it back.
 */
export function GameMenu({
  championship,
  match,
  home,
  away,
  onSchedule,
  onEdit,
}: {
  championship: Championship
  match: Match
  /** The teams' names, to tell this game's menu from the others'. */
  home: string
  away: string
  onSchedule: () => void
  onEdit: () => void
}) {
  const intl = useIntl()
  const edits = matchEdits(championship.competition, match, championship.played(match))
  return (
    <MoreMenu
      label={intl.formatMessage({ id: 'games.more' }, { home, away })}
      testId={`game-more-${match.id}`}
      /* Inside the card, a button of its own to see at a glance, not a faint icon (C15.12). */
      className="border border-border bg-surface shadow-sm hover:bg-surface-muted"
    >
      {edits.has('schedule') ? (
        <MenuItem
          icon={<CalendarClock />}
          testId={`game-more-schedule-${match.id}`}
          onSelect={onSchedule}
        >
          {intl.formatMessage({ id: scheduleLabel(match) })}
        </MenuItem>
      ) : null}
      <MenuItem icon={<Pencil />} testId={`game-more-edit-${match.id}`} onSelect={onEdit}>
        {intl.formatMessage({ id: 'game.edit' })}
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
