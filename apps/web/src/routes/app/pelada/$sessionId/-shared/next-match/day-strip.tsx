import { type DayLineRow, type MatchResult, type TeamSheet } from '@repo/domain'
import { ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TeamBadge } from '@/components/ui/team-badge'
import { teamPicture } from '@/lib/data'
import { noteText, useResultNote } from '@/lib/match-result'
import { versus } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { nameOf, type Squad } from '../../../../-shared/use-squad'

/** One side of the next match as the strip names it. */
export type StripSide =
  /** A team, and how many of the places it plays with are filled. */
  | { kind: 'team'; team: TeamSheet; have: number; size: number }
  /** Not known before the whistle: whoever wins the match being played. */
  | { kind: 'winner' }

export type DayStripProps = {
  /** The match being played. Absent between matches. */
  now?: { home: TeamSheet; away: TeamSheet; result: MatchResult } | undefined
  /** The match's clock, drawn by whoever owns it. */
  clock?: ReactNode
  /** The next match as it stands. Absent: nothing is known about it. */
  next?: { home: StripSide; away: StripSide; sameTeams?: boolean } | undefined
  /** The day's line; only who is outside is read. */
  line: readonly DayLineRow[]
  squad: Squad
  /** Opens the panel. Absent: the strip is read-only text. */
  onOpen?: (() => void) | undefined
}

function Side({ side }: { side: StripSide }) {
  const teamName = useTeamName()
  if (side.kind === 'winner') {
    return (
      <span className="truncate text-text-muted">
        <FormattedMessage id="nextMatch.winner" />
      </span>
    )
  }
  const name = teamName(side.team)
  return (
    <span className="flex min-w-0 items-center gap-1">
      <TeamBadge
        colours={side.team.colours}
        picture={teamPicture(side.team)}
        name={name}
        size="sm"
      />
      <span className="hidden truncate font-semibold @md:inline">{name}</span>
      {side.have < side.size ? (
        <span className="shrink-0 text-text-muted tabular-nums">
          <FormattedMessage id="nextMatch.count" values={{ have: side.have, size: side.size }} />
        </span>
      ) : null}
    </span>
  )
}

/**
 * "Agora / Próxima / De fora" in one row: the match being played, the next
 * one and who is outside. It says more as it gets room, and the whole row
 * opens the panel.
 */
export function DayStrip({ now, clock, next, line, squad, onOpen }: DayStripProps) {
  const intl = useIntl()
  const teamName = useTeamName()
  const resultNote = useResultNote()
  const nowNote = now
    ? noteText(resultNote(now.result, { home: teamName(now.home), away: teamName(now.away) }))
    : ''
  const outside = line.filter((row) => row.standing.where === 'outside')
  if (!now && !next && outside.length === 0) return null

  const body = (
    <>
      {now ? (
        <span className="flex min-w-0 items-center gap-1.5" data-testid="day-strip-now">
          <span className="hidden text-xs font-semibold tracking-wide text-text-muted uppercase @2xl:inline">
            <FormattedMessage id="nextMatch.now" />
          </span>
          <TeamBadge
            colours={now.home.colours}
            picture={teamPicture(now.home)}
            name={teamName(now.home)}
            size="sm"
          />
          <span className="hidden truncate font-semibold @2xl:inline">{teamName(now.home)}</span>
          <span className="shrink-0 font-display text-lg leading-none tabular-nums">
            {now.result.score.home} {versus} {now.result.score.away}
          </span>
          {nowNote === '' ? null : (
            <span className="shrink-0 text-xs text-text-muted" data-testid="day-strip-note">
              {nowNote}
            </span>
          )}
          <span className="hidden truncate font-semibold @2xl:inline">{teamName(now.away)}</span>
          <TeamBadge
            colours={now.away.colours}
            picture={teamPicture(now.away)}
            name={teamName(now.away)}
            size="sm"
          />
          {clock}
        </span>
      ) : null}
      {next ? (
        <span
          className="flex min-w-0 items-center gap-1.5 border-border @max-md:ml-auto [&:not(:first-child)]:border-l [&:not(:first-child)]:pl-3"
          data-testid="day-strip-next"
        >
          <span className="text-xs font-semibold tracking-wide text-text-muted uppercase">
            <span className="@md:hidden">
              <FormattedMessage id="nextMatch.next.short" />
            </span>
            <span className="hidden @md:inline">
              <FormattedMessage id="nextMatch.next" />
            </span>
          </span>
          {next.sameTeams === true ? (
            <span className="truncate text-text-muted">
              <FormattedMessage id="nextMatch.sameTeams" />
            </span>
          ) : (
            <>
              <Side side={next.home} />
              <span className="text-text-muted">{versus}</span>
              <Side side={next.away} />
            </>
          )}
        </span>
      ) : null}
      {outside.length === 0 ? null : (
        <span
          className="hidden min-w-0 flex-1 items-center gap-1.5 border-l border-border pl-3 @2xl:flex"
          data-testid="day-strip-outside"
        >
          <span className="shrink-0 text-xs font-semibold tracking-wide text-text-muted uppercase">
            <FormattedMessage id="nextMatch.outside" />
          </span>
          <span className="truncate">
            {intl.formatList(
              [
                ...outside.slice(0, 3).map((row) => nameOf(squad, row.playerId)),
                ...(outside.length > 3
                  ? [
                      intl.formatMessage(
                        { id: 'nextMatch.outside.more' },
                        { count: outside.length - 3 },
                      ),
                    ]
                  : []),
              ],
              { type: 'unit', style: 'narrow' },
            )}
          </span>
        </span>
      )}
    </>
  )

  const frame =
    'flex min-h-12 w-full items-center gap-3 rounded-2xl border border-border px-3 text-left text-sm'
  return (
    <div className="@container" data-testid="day-strip">
      {onOpen ? (
        <button type="button" onClick={onOpen} className={`${frame} hover:bg-surface-muted`}>
          {body}
          <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-text-muted" />
          <span className="sr-only">
            <FormattedMessage id="nextMatch.title" />
          </span>
        </button>
      ) : (
        <div className={frame}>{body}</div>
      )}
    </div>
  )
}
