import {
  dayTeams,
  withoutPlayers,
  type BoardTeam,
  type TeamId,
  type TeamStoryRow,
} from '@repo/domain'
import { ChevronDown, Ellipsis } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { chipClass } from '@/components/ui/chip'
import { ComboboxMenu } from '@/components/ui/combobox'
import { EmptyState } from '@/components/ui/empty-state'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Segmented } from '@/components/ui/segmented'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { boardTeam, editTeams, teamPicture } from '@/lib/data'
import { colon } from '@/lib/punctuation'
import { useTeamName } from '@/lib/team-label'
import { nameOf } from '../../../../../-shared/use-squad'
import { useLiveMatchUp } from '../../../-shared/match-up/use-live-match-up'
import { NextStep } from '../../../-shared/next-match/next-step'
import { useResenhaSide } from '../../../-shared/side-views'
import { useTeamPages } from '../../../-shared/team-link'
import { type SessionDay } from '../../../-shared/use-session-day'
import { dayLayouts, setDayLayout, useDayLayout } from './layout'
import { MatchCard } from './match-card'
import { ShirtsTable, type Upcoming } from './shirts-table'

/**
 * "Por partida" on a day being played, for the group: it also knows the next
 * match as it stands and who is outside now (the stored plan and the day's
 * rules are the group's to read). The next match opens its step, read-only
 * for whoever may not run the board.
 */
export function LiveByMatch({
  day,
  lead,
  operates,
}: {
  day: SessionDay
  lead: ReactNode
  operates: boolean
}) {
  const matchUp = useLiveMatchUp(day)
  const [step, setStep] = useState(false)
  const { line, shown, selected } = matchUp
  const upcoming: Upcoming | undefined =
    line.length === 0 || selected?.choice.kind === 'bare'
      ? undefined
      : {
          shown,
          outsideNow: line.flatMap((row) =>
            row.standing.where === 'playing' ? [] : [row.playerId],
          ),
          outsideNext: line.flatMap((row) =>
            row.standing.where === 'outside' ? [row.playerId] : [],
          ),
          onOpen: () => {
            setStep(true)
          },
        }
  return (
    <>
      <ByMatch day={day} lead={lead} operates={operates} upcoming={upcoming} />
      <NextStep
        open={step}
        onOpenChange={setStep}
        matchUp={matchUp}
        squad={day.squad}
        bonds={day.bonds}
        readOnly={!operates}
      />
    </>
  )
}

/**
 * Every team of the day, as the matches kept them (design/day-teams.md 1.3):
 * read-only, drawn from the matches' own sides and never from the board. One
 * card per match on a narrow screen; where there is room, shirts by matches in
 * a table, or the cards in a grid for who prefers matches to shirts.
 */
export function ByMatch({
  day,
  lead,
  operates,
  upcoming,
}: {
  day: SessionDay
  /** The switch between the tab's two views, at the start of the toolbar. */
  lead: ReactNode
  /** May run the board: a side with no column can be kept as a team. */
  operates: boolean
  upcoming?: Upcoming | undefined
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const { session, play, squad } = day
  const pages = useTeamPages(session)
  const side = useResenhaSide(session)
  const layout = useDayLayout()
  const [only, setOnly] = useState<TeamId | 'all'>('all')

  const teams = useMemo(
    () =>
      dayTeams(
        play.matches
          .filter((match) => match.status === 'finished' || match.status === 'live')
          .map((match) => ({ match, events: play.eventsByMatch.get(match.id) ?? [] })),
        play.teams,
      ),
    [play.matches, play.eventsByMatch, play.teams],
  )
  const live = session.status === 'live'
  const filter = teams.shirts.some((shirt) => shirt.teamId === only) ? only : 'all'
  const shirts = teams.shirts.filter((shirt) => filter === 'all' || shirt.teamId === filter)
  /* What just happened on top while the day is played; once it is over, the day as a story. */
  const cards = (live ? [...teams.matches].reverse() : teams.matches).filter(
    (row) => filter === 'all' || row.match.homeTeamId === filter || row.match.awayTeamId === filter,
  )
  const onBoard = new Set(play.teams.map((team) => team.id))

  /** "Guardar como time": the side becomes a team of the board, by an ordinary board edit. */
  function keep(story: TeamStoryRow): void {
    const before = play.teams.map(boardTeam)
    const moved = new Set(story.squad)
    const { sheet } = story
    const team: BoardTeam = {
      id: sheet.id,
      ...(sheet.name === undefined ? {} : { name: sheet.name }),
      ...(sheet.colours === undefined ? {} : { colours: sheet.colours }),
      ...(sheet.avatar === undefined ? {} : { avatar: sheet.avatar }),
      lineup: sheet.lineup,
      order: Math.min(99, Math.max(-1, ...before.map((row) => row.order)) + 1),
      cardOrder: [],
    }
    void editTeams({
      sessionId: session.id,
      before,
      /* Its people leave the teams they were in, as with any move on the board. */
      after: [
        ...before.map((row) => ({ ...row, lineup: withoutPlayers(row.lineup, moved) })),
        team,
      ],
    })
  }

  function menu(story: TeamStoryRow): ReactNode {
    if (!operates || onBoard.has(story.sheet.id) || story.squad.length === 0) return null
    return (
      <Menu
        trigger={
          <IconButton
            label={intl.formatMessage(
              { id: 'teamsDay.side.more' },
              { team: teamName(story.sheet) },
            )}
            data-testid={`teams-day-more-${story.match.id}-${story.side}`}
          >
            <Ellipsis aria-hidden="true" />
          </IconButton>
        }
      >
        <MenuItem
          testId="teams-day-keep"
          onSelect={() => {
            keep(story)
          }}
        >
          <FormattedMessage id="teamsDay.keep" />
        </MenuItem>
      </Menu>
    )
  }

  const helpTitle = intl.formatMessage({ id: 'teamsDay.help.title' })
  const wide = layout === 'table'
  const outsideNow = upcoming?.outsideNow ?? []
  return (
    <div className="@container flex min-w-0 flex-col gap-3" data-testid="teams-by-match">
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-surface-muted p-1.5">
        {lead}
        <FieldHelp label={helpTitle} help={intl.formatMessage({ id: 'teamsDay.help' })} />
        <div className="ml-auto flex items-center gap-1.5">
          <div className="hidden @2xl:block" data-testid="teams-day-layout">
            <Segmented
              label={intl.formatMessage({ id: 'teamsDay.layout' })}
              value={layout}
              onValueChange={setDayLayout}
              options={dayLayouts.map((value) => ({
                value,
                label: intl.formatMessage({ id: `teamsDay.layout.${value}` }),
              }))}
            />
          </div>
          {teams.shirts.length > 2 ? (
            <ComboboxMenu
              label={intl.formatMessage({ id: 'teamsDay.filter' })}
              testId="teams-day-filter"
              align="end"
              value={filter}
              onValueChange={setOnly}
              options={[
                { value: 'all', label: intl.formatMessage({ id: 'teamsDay.filter.all' }) },
                ...teams.shirts.map((shirt) => ({
                  value: shirt.teamId,
                  label: teamName(shirt.sheet),
                  media: (
                    <TeamBadge
                      colours={shirt.sheet.colours}
                      picture={teamPicture(shirt.sheet)}
                      name={teamName(shirt.sheet)}
                      size="sm"
                    />
                  ),
                })),
              ]}
              trigger={
                <button type="button" className={chipClass(filter !== 'all')}>
                  <span className="sr-only">
                    <FormattedMessage id="teamsDay.filter" />
                    {colon}
                  </span>
                  {filter === 'all'
                    ? intl.formatMessage({ id: 'teamsDay.filter.all' })
                    : teamName(teams.shirts.find((shirt) => shirt.teamId === filter)?.sheet)}
                  <ChevronDown aria-hidden="true" className="size-4" />
                </button>
              }
            />
          ) : null}
        </div>
      </div>

      {wide ? (
        <div className="hidden @2xl:block">
          <ShirtsTable
            teams={teams}
            shirts={shirts}
            day={day}
            squad={squad}
            pages={pages}
            side={side}
            upcoming={upcoming}
            menu={menu}
          />
        </div>
      ) : null}
      <div
        className={cn(
          'grid grid-cols-1 gap-3 @4xl:grid-cols-2 @7xl:grid-cols-3',
          wide && '@2xl:hidden',
        )}
      >
        {cards.length === 0 ? (
          <EmptyState title={intl.formatMessage({ id: 'teamsDay.none' })} />
        ) : (
          cards.map((row) => (
            <MatchCard
              key={row.match.id}
              row={row}
              day={day}
              squad={squad}
              pages={pages}
              side={side}
              menu={menu}
              footer={
                row.match.status === 'live' && outsideNow.length > 0 ? (
                  <OutsideNow
                    names={[
                      ...outsideNow.slice(0, 3).map((id) => nameOf(squad, id)),
                      ...(outsideNow.length > 3
                        ? [
                            intl.formatMessage(
                              { id: 'nextMatch.outside.more' },
                              { count: outsideNow.length - 3 },
                            ),
                          ]
                        : []),
                    ]}
                    onOpen={upcoming?.onOpen}
                  />
                ) : undefined
              }
            />
          ))
        )}
      </div>
    </div>
  )
}

/** Under the match being played: who is outside now, which opens the next match. */
function OutsideNow({
  names,
  onOpen,
}: {
  names: readonly string[]
  onOpen: (() => void) | undefined
}) {
  const intl = useIntl()
  const body = (
    <>
      <span className="shrink-0 font-semibold">
        <FormattedMessage id="teamsDay.outsideNow" />
        {colon}
      </span>
      <span className="min-w-0 truncate">
        {intl.formatList(names, { type: 'unit', style: 'narrow' })}
      </span>
    </>
  )
  const frame = 'flex min-h-9 items-center gap-1.5 text-sm text-text-muted'
  return onOpen === undefined ? (
    <p className={frame} data-testid="teams-day-outside-now">
      {body}
    </p>
  ) : (
    <button
      type="button"
      onClick={onOpen}
      data-testid="teams-day-outside-now"
      className={cn(frame, 'rounded-lg text-left hover:bg-surface-muted')}
    >
      {body}
    </button>
  )
}
