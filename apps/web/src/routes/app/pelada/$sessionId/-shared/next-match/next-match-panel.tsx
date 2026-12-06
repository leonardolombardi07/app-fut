import {
  isReinforcement,
  sideStart,
  squadOf,
  type Bonds,
  type NextNote,
  type PlayerId,
  type PreviewSide,
  type Side,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { ChevronDown, Ellipsis, Plus, RotateCcw, Settings } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Segmented } from '@/components/ui/segmented'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { teamPicture, useStanding, useViewer } from '@/lib/data'
import { useFormat } from '@/lib/format'
import { type TeamNamer, useTeamName } from '@/lib/team-label'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { levelOf } from '../../../../-shared/team-board/board-state'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'
import { SettingsSheet } from '../settings/settings-sheet'
import { type SettingsSection } from '../settings/settings-section'
import { ChangeRows } from './change-rows'
import { FillPlace, type FillTarget } from './fill-place'
import { optionLabel } from './option-label'
import { panelViews, setPanelView, usePanelView } from './panel-view'
import { SidePitch } from './side-pitch'

function teamOption(teamName: TeamNamer, team: TeamSheet): ComboboxOption<TeamSheet['id']> {
  return {
    value: team.id,
    label: teamName(team),
    media: (
      <TeamBadge
        colours={team.colours}
        picture={teamPicture(team)}
        name={teamName(team)}
        size="sm"
      />
    ),
  }
}

/** The side nobody knows before the whistle: whoever wins the match being played. */
function WinnerColumn({ side, of }: { side: Side; of: readonly [TeamSheet, TeamSheet] }) {
  const teamName = useTeamName()
  return (
    <div
      className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-dashed border-border p-3"
      data-testid={`next-side-${side}`}
    >
      <p className="font-display text-xl leading-none uppercase">
        <FormattedMessage id="nextMatch.winner" />
      </p>
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-text-muted">
        {of.map((team) => (
          <TeamBadge
            key={team.id}
            colours={team.colours}
            picture={teamPicture(team)}
            name={teamName(team)}
            size="sm"
          />
        ))}
        <FormattedMessage
          id="nextMatch.winner.of"
          values={{ home: teamName(of[0]), away: teamName(of[1]) }}
        />
      </p>
    </div>
  )
}

/** What one side of the panel needs, whichever way it is drawn. */
type SideProps = {
  side: Side
  team: TeamSheet
  /** How many of its empty places wait for whoever loses the match being played. */
  open: number
  squad: Squad
  /** Who did not play the last match. */
  entering: ReadonlySet<PlayerId>
  /** The team itself can be changed: it is the one coming in. */
  canChange: boolean
  /** Nobody of the goal in goal, and someone who could be. */
  noKeeper: boolean
  /** The team each person is of, when it is not this one: its badge is their mark. */
  lenderOf: (playerId: PlayerId) => TeamSheet | undefined
  /** Which of the two ways of reading the side a narrow panel shows. A wide one shows both. */
  view: 'list' | 'pitch'
  /** A tap on a player: out of this match. Absent: read-only. */
  onLeave: ((playerId: PlayerId) => void) | undefined
  onAsk: ((target: FillTarget) => void) | undefined
  /** Choose who goes in goal. Absent: only said. */
  onKeeper: (() => void) | undefined
}

/**
 * One side of the next match: its shirt and level, then its people as a list
 * (a row per player and per empty place) and as a small pitch. Narrow, one of
 * the two; wide, both.
 */
function SideColumn({
  side,
  team,
  open,
  squad,
  entering,
  canChange,
  noKeeper,
  lenderOf,
  view,
  onLeave,
  onAsk,
  onKeeper,
}: SideProps) {
  const intl = useIntl()
  const teamName = useTeamName()
  const format = useFormat()
  const members = squadOf(team.lineup)
  const level = levelOf(team.lineup, squad)
  const size = team.lineup.slots.length
  const have = team.lineup.slots.filter((id) => id !== null).length
  const empty = size - have
  const name = teamName(team)
  const header = (
    <>
      <TeamBadge colours={team.colours} picture={teamPicture(team)} name={name} size="sm" />
      <span className="min-w-0 flex-1 truncate font-display text-xl leading-none uppercase">
        {name}
      </span>
      {empty > 0 && members.length > 0 ? (
        <span className="shrink-0 text-xs text-text-muted tabular-nums">
          <FormattedMessage id="nextMatch.count" values={{ have, size }} />
        </span>
      ) : level.average === null ? null : (
        <span className="font-display text-xl leading-none">
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.level" values={{ level: '' }} />
          </span>
          {format.average(level.average)}
        </span>
      )}
    </>
  )
  return (
    <div
      className="flex min-w-0 flex-col rounded-2xl border-2 border-border p-1.5"
      data-testid={`next-side-${side}`}
    >
      {canChange && onAsk ? (
        <button
          type="button"
          data-testid={`next-side-${side}-change`}
          onClick={() => {
            onAsk({ kind: 'team', side })
          }}
          className="flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-left hover:bg-surface-muted md:min-h-9"
        >
          {header}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          <span className="sr-only">
            <FormattedMessage id="nextMatch.side.change" />
          </span>
        </button>
      ) : (
        <p className="flex min-h-11 items-center gap-1.5 px-1 md:min-h-9">{header}</p>
      )}
      {noKeeper ? (
        onKeeper ? (
          <button
            type="button"
            data-testid={`next-keeper-${side}`}
            aria-label={intl.formatMessage({ id: 'nextMatch.keeper.label' }, { team: name })}
            onClick={() => {
              onKeeper()
            }}
            className="mx-1 mb-1 flex min-h-9 items-center justify-between gap-1 rounded-lg border border-border px-2 text-left text-xs font-semibold hover:bg-surface-muted"
          >
            <FormattedMessage id="nextMatch.keeper.none" />
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />
          </button>
        ) : (
          <p className="mx-1 mb-1 text-xs font-semibold text-text-muted">
            <FormattedMessage id="nextMatch.keeper.none" />
          </p>
        )
      ) : null}
      {members.length === 0 ? (
        <p className="px-1 pb-1 text-sm text-text-muted">
          <FormattedMessage id="next.noLineup" />
        </p>
      ) : (
        <>
          <ul className={cn('flex flex-col', view === 'pitch' && '@max-2xl:hidden')}>
            {members.map((id) => {
              const player = squad.byId.get(id)
              const lender = isReinforcement(team, id) ? lenderOf(id) : undefined
              const body = (
                <>
                  {player ? (
                    <PlayerAvatar player={player.player} size="sm" zoomable={false} />
                  ) : null}
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {nameOf(squad, id)}
                  </span>
                  {lender ? (
                    <span className="shrink-0" data-testid={`next-lent-${id}`}>
                      <TeamBadge
                        colours={lender.colours}
                        picture={teamPicture(lender)}
                        name={teamName(lender)}
                        size="sm"
                      />
                      <span className="sr-only">
                        <FormattedMessage
                          id="nextMatch.fromTeam"
                          values={{ team: teamName(lender) }}
                        />
                      </span>
                    </span>
                  ) : null}
                  {entering.has(id) ? (
                    <span className="shrink-0 text-xs text-positive">
                      <FormattedMessage id="next.enters" />
                    </span>
                  ) : team.lineup.bench.includes(id) ? (
                    <span className="shrink-0 text-xs text-text-muted">
                      <FormattedMessage id="next.bench" />
                    </span>
                  ) : null}
                </>
              )
              return (
                <li key={id}>
                  {onLeave ? (
                    <button
                      type="button"
                      data-testid={`next-player-${id}`}
                      onClick={() => {
                        onLeave(id)
                      }}
                      className="flex min-h-11 w-full items-center gap-1.5 rounded-xl px-1 text-left hover:bg-surface-muted md:min-h-9"
                    >
                      {body}
                      <span className="sr-only">
                        <FormattedMessage id="nextMatch.act.out" />
                      </span>
                    </button>
                  ) : (
                    <div className="flex min-h-11 items-center gap-1.5 px-1 md:min-h-9">{body}</div>
                  )}
                </li>
              )
            })}
            {Array.from({ length: empty }, (_, index) => (
              <li key={`place-${index}`}>
                {onAsk ? (
                  <button
                    type="button"
                    data-testid={`next-place-${side}`}
                    aria-label={intl.formatMessage({ id: 'nextMatch.place.fill' }, { team: name })}
                    onClick={() => {
                      onAsk({ kind: 'place', side })
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-border px-2 text-left text-sm text-text-muted hover:bg-surface-muted md:min-h-9"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                  </button>
                ) : (
                  <div className="flex min-h-11 items-center gap-2 rounded-xl border border-dashed border-border px-2 text-sm text-text-muted md:min-h-9">
                    <FormattedMessage id={index < open ? 'nextMatch.loser' : 'nextMatch.place'} />
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className={cn('@2xl:mt-1.5', view === 'list' && '@max-2xl:hidden')}>
            <SidePitch
              side={side}
              team={team}
              squad={squad}
              entering={entering}
              onLeave={onLeave}
              onFill={
                onAsk
                  ? () => {
                      onAsk({ kind: 'place', side })
                    }
                  : undefined
              }
            />
          </div>
        </>
      )}
    </div>
  )
}

/**
 * "Preparar próxima partida": the usual rules as one tap each, who leaves,
 * both sides as they will play, who comes in. The day's rules only prepare it
 * (which chip is selected, whose names are listed); every tap here is an
 * override for this one match, and nothing starts by itself. A tap on a
 * player takes them out of the match, a tap on a name under "Sai" or "Entra"
 * takes that back; what one tap cannot answer opens `FillPlace`. The full
 * lineup editor stays one tap away for formation and places on the pitch, and
 * the cog opens the day's own rules.
 *
 * It lays out by its own width: narrow, one column of rows in the order of
 * the decision; wide, "Sai" on the left, the sides in the middle (list and
 * pitch both), "Entra" on the right.
 */
export function NextMatchPanel({
  matchUp,
  squad,
  bonds,
  readOnly = false,
}: {
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  /** For whoever may not run the board: the same picture, nothing to tap. */
  readOnly?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const viewer = useViewer()
  const { session } = matchUp
  const { can } = useStanding(session.groupId, viewer.playerId)
  const view = usePanelView()
  const [adjusting, setAdjusting] = useState(false)
  const [target, setTarget] = useState<FillTarget>()
  const [settings, setSettings] = useState<SettingsSection>()
  const { options, selected, pair, shown, picks, line, notes, needs, entry, undecided } = matchUp
  const kind = selected?.choice.kind
  const bare = kind === 'bare'
  const entering = new Set(
    line.flatMap((row) =>
      row.standing.where === 'next' && row.outsideFor > 0 ? [row.playerId] : [],
    ),
  )
  /* The rules are chips; what is rare at the pitch waits behind "Mais opções". */
  const chips = options.filter(
    (option) =>
      option.number === undefined && (option.choice.kind !== 'bare' || option === selected),
  )
  const rare = options.filter((option) => !chips.includes(option))
  const onAsk = readOnly || bare ? undefined : setTarget
  /* A side nobody knows yet cannot be placed on a pitch. */
  const open = shown.home.kind === 'winner' || shown.away.kind === 'winner'
  const hasSides = !bare && !open && squadOf(pair.home.lineup).length > 0
  const lastStay = chips.filter((option) => option.key.startsWith('stays:')).at(-1)

  /** A shirt by its id, wherever it is known from: the next match, the last one, the board. */
  function sheetOf(teamId: TeamId): TeamSheet | undefined {
    for (const side of [shown.home, shown.away]) {
      if (side.kind === 'team' && side.sheet.id === teamId) return side.sheet
    }
    const { last } = matchUp
    const before =
      last === undefined
        ? []
        : (['home', 'away'] as const).flatMap(
            (side) => sideStart(last.match, last.events, side) ?? [],
          )
    return [...before, ...matchUp.teams].find((team) => team.id === teamId)
  }
  function lenderOf(playerId: PlayerId): TeamSheet | undefined {
    const teamId = line.find((row) => row.playerId === playerId)?.teamId
    return teamId === undefined ? undefined : sheetOf(teamId)
  }
  function noteText(note: NextNote): string {
    if (note.kind === 'winLimit') {
      return intl.formatMessage(
        { id: 'nextMatch.note.winLimit' },
        { team: teamName(sheetOf(note.teamId)), wins: note.wins },
      )
    }
    if (note.kind === 'skipped') {
      return intl.formatMessage({
        id: note.rule === 'bothOut' ? 'nextMatch.note.oneTeam' : 'nextMatch.note.draw.oneTeam',
      })
    }
    if (note.rule === 'bothOut') return intl.formatMessage({ id: 'nextMatch.note.draw.bothOut' })
    return intl.formatMessage({
      id: note.rule === 'longerLeaves' ? 'nextMatch.note.draw.longer' : 'nextMatch.note.draw.newer',
    })
  }

  return (
    <div className="@container flex flex-col gap-3" data-testid="next-match-panel">
      {readOnly ? null : (
        <div className="flex items-start gap-1">
          {/* One row that scrolls sideways on a phone; it wraps where there is room. */}
          <div className="-mx-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-1 @lg:flex-wrap @lg:overflow-visible">
            {chips.map((option) => (
              <span key={option.key} className="contents">
                <Chip
                  active={!undecided && option.key === selected?.key}
                  data-testid={`next-${option.key.split(':')[0] ?? ''}`}
                  className="shrink-0 px-3"
                  onClick={() => {
                    matchUp.choose(option.key)
                    setAdjusting(false)
                  }}
                >
                  {optionLabel(intl, matchUp, option)}
                </Chip>
                {undecided && option === lastStay ? (
                  <Chip
                    active={false}
                    data-testid="next-draw-coin"
                    className="shrink-0 px-3"
                    onClick={() => {
                      matchUp.decideDraw('coin')
                    }}
                  >
                    <FormattedMessage id="nextMatch.draw.coin" />
                  </Chip>
                ) : null}
              </span>
            ))}
          </div>
          {matchUp.touched ? (
            <IconButton
              label={intl.formatMessage({ id: 'nextMatch.reset' })}
              data-testid="next-reset"
              onClick={() => {
                matchUp.reset()
                setAdjusting(false)
              }}
            >
              <RotateCcw aria-hidden="true" />
            </IconButton>
          ) : null}
          {rare.length === 0 ? null : (
            <Menu
              trigger={
                <IconButton
                  label={intl.formatMessage({ id: 'nextMatch.more' })}
                  data-testid="next-more"
                >
                  <Ellipsis aria-hidden="true" />
                </IconButton>
              }
            >
              {rare.map((option) => (
                <MenuItem
                  key={option.key}
                  testId={`next-${option.key.split(':')[0] ?? ''}`}
                  onSelect={() => {
                    matchUp.choose(option.key)
                    setAdjusting(false)
                  }}
                >
                  {optionLabel(intl, matchUp, option)}
                </MenuItem>
              ))}
            </Menu>
          )}
          {can('session.manage') ? (
            <IconButton
              label={intl.formatMessage({ id: 'nextMatch.rules.open' })}
              data-testid="next-rules"
              onClick={() => {
                setSettings('rotation')
              }}
            >
              <Settings aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
      )}
      {undecided && !readOnly ? (
        <p className="text-sm font-semibold" data-testid="next-draw-question">
          <FormattedMessage id="nextMatch.hint.draw" />
        </p>
      ) : null}
      {notes.length === 0 ? null : (
        <p className="text-sm text-text-muted" data-testid="next-notes">
          {intl.formatList(notes.map(noteText), { type: 'unit', style: 'narrow' })}
        </p>
      )}

      {kind === 'teams' && matchUp.teams.length > 2 && !readOnly ? (
        <div className="grid grid-cols-2 gap-2">
          <Combobox
            label={intl.formatMessage({ id: 'play.home' })}
            required
            value={picks.home?.id}
            data-testid="pick-home"
            options={matchUp.teams.map((team) => teamOption(teamName, team))}
            onValueChange={(home) => {
              const away = picks.away?.id
              matchUp.pickTeams(away === undefined || away === home ? { home } : { home, away })
            }}
          />
          <Combobox
            label={intl.formatMessage({ id: 'play.away' })}
            required
            value={picks.away?.id}
            data-testid="pick-away"
            options={matchUp.teams
              .filter((team) => team.id !== picks.home?.id)
              .map((team) => teamOption(teamName, team))}
            onValueChange={(away) => {
              const home = picks.home?.id
              if (home !== undefined) matchUp.pickTeams({ home, away })
            }}
          />
        </div>
      ) : null}

      {adjusting && !bare && !readOnly && !open ? (
        <LineupEditor
          teams={[pair.home, pair.away]}
          squad={squad}
          bonds={bonds}
          onEdit={(edit) => {
            matchUp.adjust(edit.teams)
          }}
        />
      ) : (
        /* Narrow: who leaves, the sides, who enters, in the order of the decision. Wide: side by side. */
        <div
          className={cn(
            'flex flex-col gap-3 @2xl:flex-row @2xl:items-start',
            /* A draw nobody decided: nobody stays yet, so nothing below is settled. */
            undecided && 'opacity-60',
          )}
        >
          <div className="min-w-0 empty:hidden @2xl:flex-1">
            <ChangeRows part="leaves" matchUp={matchUp} squad={squad} onAsk={onAsk} />
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-2 @3xs:grid-cols-2 @2xl:flex-2">
            {(['home', 'away'] as const).map((side) => {
              const there: PreviewSide = shown[side]
              return there.kind === 'winner' ? (
                <WinnerColumn key={side} side={side} of={there.of} />
              ) : (
                <SideColumn
                  key={side}
                  side={side}
                  team={there.sheet}
                  open={there.open}
                  squad={squad}
                  entering={entering}
                  canChange={entry.sides.includes(side)}
                  noKeeper={needs.some((need) => need.kind === 'keeper' && need.side === side)}
                  lenderOf={lenderOf}
                  view={view}
                  onLeave={onAsk ? matchUp.leave : undefined}
                  onAsk={onAsk}
                  /*
                   * A place on the pitch is spelled out by hand, which a match still being
                   * played cannot be, and which would answer by accident what is still asked.
                   */
                  onKeeper={
                    onAsk && !matchUp.preparing && matchUp.startable
                      ? () => {
                          onAsk({ kind: 'keeper', side })
                        }
                      : undefined
                  }
                />
              )
            })}
          </div>
          <div className="min-w-0 empty:hidden @2xl:flex-1">
            <ChangeRows part="enters" matchUp={matchUp} squad={squad} onAsk={onAsk} />
          </div>
        </div>
      )}
      {hasSides ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {adjusting ? (
            <span />
          ) : (
            <div className="@2xl:hidden">
              <Segmented
                label={intl.formatMessage({ id: 'nextMatch.view' })}
                value={view}
                options={panelViews.map((value) => ({
                  value,
                  label: intl.formatMessage({ id: `nextMatch.view.${value}` }),
                }))}
                onValueChange={setPanelView}
              />
            </div>
          )}
          {/* Both sides by hand owe nothing: what is still asked is answered first. */}
          {readOnly || (!adjusting && !matchUp.startable) ? null : (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={adjusting}
              data-testid="next-adjust"
              onClick={() => {
                setAdjusting(!adjusting)
              }}
            >
              <FormattedMessage id={adjusting ? 'next.adjust.done' : 'next.adjust'} />
            </Button>
          )}
        </div>
      ) : null}
      <FillPlace
        target={target}
        onClose={() => {
          setTarget(undefined)
        }}
        matchUp={matchUp}
        squad={squad}
      />
      {settings === undefined ? null : (
        <SettingsSheet
          open
          onOpenChange={(next) => {
            if (!next) setSettings(undefined)
          }}
          session={session}
          section={settings}
          onSectionChange={setSettings}
        />
      )}
    </div>
  )
}
