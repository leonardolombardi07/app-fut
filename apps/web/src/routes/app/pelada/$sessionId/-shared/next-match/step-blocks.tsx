import {
  type EntersRule,
  type LeavesRule,
  sideStart,
  squadOf,
  type Bonds,
  type DayLineRow,
  type NextNote,
  type PlayerId,
  type PreviewSide,
  type Side,
  type TeamId,
  type TeamSheet,
} from '@repo/domain'
import { Ellipsis, LogOut, Minus, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/cn'
import { dot } from '@/lib/punctuation'
import { type TeamNamer, useTeamName } from '@/lib/team-label'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { PositionAbbreviation } from '../../../../-shared/position-abbreviation'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'
import { ChangeRows } from './change-rows'
import { CriterionChips } from './criterion-chips'
import { FillPlace, type FillTarget } from './fill-place'
import { optionLabel } from './option-label'
import { OutsideLine } from './outside-line'
import { panelViews, setPanelView, usePanelView } from './panel-view'
import { usePlaceMoves } from './place-moves'
import { SideColumn, WinnerColumn } from './side-column'
import { TeamMark } from '@/lib/team-mark'

/* `defaultRotationRules` first. */
const leavesOrder = [
  'byHand',
  'longestOn',
  'mostPlayed',
  'random',
] as const satisfies readonly LeavesRule[]
const entersOrder = [
  'line',
  'leastPlayed',
  'random',
  'byHand',
] as const satisfies readonly EntersRule[]

function teamOption(teamName: TeamNamer, team: TeamSheet): ComboboxOption<TeamSheet['id']> {
  return {
    value: team.id,
    label: teamName(team),
    media: <TeamMark team={team} name={teamName(team)} size="sm" zoomable={false} />,
  }
}

function Block({
  title,
  aside,
  testId,
  className,
  children,
}: {
  title: ReactNode
  aside?: ReactNode
  testId: string
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-2', className)} data-testid={testId}>
      <div className="flex min-h-11 items-center gap-2">
        <h3 className="min-w-0 font-display text-2xl leading-none uppercase">{title}</h3>
        <div className="ml-auto flex shrink-0 items-center gap-1">{aside}</div>
      </div>
      {children}
    </section>
  )
}

/** Someone who may give their place, with the numbers the criteria read. */
function LeaverRow({
  playerId,
  row,
  squad,
  leaving,
  keeper,
  onToggle,
}: {
  playerId: PlayerId
  row: DayLineRow | undefined
  squad: Squad
  leaving: boolean
  keeper: boolean
  onToggle: () => void
}) {
  const player = squad.byId.get(playerId)
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={leaving}
        data-testid={`step-leaver-${playerId}`}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-1 text-left hover:bg-surface-muted"
      >
        {player ? <PlayerAvatar player={player.player} size="sm" zoomable={false} /> : null}
        {/* The numbers under the name, so a narrow column still shows who it is. */}
        <span className="flex min-w-0 flex-1 flex-col py-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 truncate font-semibold">{nameOf(squad, playerId)}</span>
            {keeper ? (
              <span className="shrink-0 text-xs text-text-muted">
                <FormattedMessage id="slot.GK" />
              </span>
            ) : null}
            {player?.position === undefined ? null : (
              <PositionAbbreviation position={player.position} size="sm" within="control" />
            )}
          </span>
          {row === undefined ? null : (
            <span className="truncate text-sm text-text-muted tabular-nums">
              <FormattedMessage id="nextMatch.line.games" values={{ count: row.games }} />
              {row.onFor > 0 ? (
                <>
                  {dot}
                  <FormattedMessage id="nextStep.row.on" values={{ count: row.onFor }} />
                </>
              ) : null}
            </span>
          )}
        </span>
        {/* Leaving reads as leaving, not as picked: the danger colour and a way out. */}
        <span
          aria-hidden="true"
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-full border-2',
            leaving ? 'border-danger text-danger' : 'border-border',
          )}
        >
          {leaving ? <LogOut className="size-4" /> : null}
        </span>
        <span className="sr-only">
          <FormattedMessage id="nextStep.row.leaves" />
        </span>
      </button>
    </li>
  )
}

/**
 * The four questions of the next match, in the order they are decided.
 * Every tap is an override for this one match. A
 * question with nothing to decide is not drawn; one the rules answered shows
 * its answer and "Mudar"; one that owes something is open.
 */
export function StepBlocks({
  matchUp,
  squad,
  bonds,
  readOnly = false,
}: {
  matchUp: MatchUp
  squad: Squad
  bonds: Bonds
  /** For whoever may not run the board: the answers, nothing to tap. */
  readOnly?: boolean
}) {
  const intl = useIntl()
  const teamName = useTeamName()
  const view = usePanelView()
  /* "Focar na escalacao": the places alone, the other questions out of sight. */
  const [focused, setFocused] = useState(false)
  const [target, setTarget] = useState<FillTarget>()
  const {
    options,
    selected,
    pair,
    shown,
    picks,
    line,
    notes,
    needs,
    entry,
    undecided,
    changes,
    criteria,
    entering,
  } = matchUp
  const kind = selected?.choice.kind
  const bare = kind === 'bare'
  const coming = new Set(
    line.flatMap((row) =>
      row.standing.where === 'next' && row.outsideFor > 0 ? [row.playerId] : [],
    ),
  )
  /* The rules are chips; what is rare at the pitch waits behind "Mais opcoes". */
  const chips = options.filter(
    (option) =>
      option.number === undefined && (option.choice.kind !== 'bare' || option === selected),
  )
  const rare = options.filter((option) => !chips.includes(option))
  const onAsk = readOnly || bare ? undefined : setTarget
  /* A side nobody knows yet cannot be placed on a pitch. */
  const unknownSide = shown.home.kind === 'winner' || shown.away.kind === 'winner'
  const hasSides = !bare && !unknownSide && squadOf(pair.home.lineup).length > 0
  const stayers = chips.filter((option) => option.key.startsWith('stays:'))
  const rowOf = new Map(line.map((row) => [row.playerId, row]))

  /** From the next match, the last one or the board. */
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
    const teamId = rowOf.get(playerId)?.teamId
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
  function choose(key: string): void {
    matchUp.choose(key)
    setFocused(false)
  }

  const owed = (['home', 'away'] as const).flatMap((side) => {
    const count = needs.reduce(
      (sum, need) => sum + (need.kind === 'leaves' && need.side === side ? need.count : 0),
      0,
    )
    const sheet = matchUp.sheetAt(side)
    return count > 0 && sheet ? [{ side, count, team: teamName(sheet) }] : []
  })
  const giving = changes.flatMap((change) => {
    const { side } = change
    if (side === undefined || change.wholeTeam) return []
    if (change.out.length + change.queued.length === 0) return []
    const sheet = matchUp.sheetAt(side)
    if (!sheet) return []
    const entered = new Set(change.in)
    const staying = sheet.lineup.slots.flatMap((id) =>
      id !== null && !entered.has(id) ? [id] : [],
    )
    return [{ side, sheet, staying, out: change.out }]
  })
  const anyLeaves = changes.some((change) => change.out.length > 0) || owed.length > 0
  /* Who leaves and who comes in are always open: the next match is decided by tapping them. */
  const leavesOpen = !readOnly && giving.length > 0

  const outside = line.filter((row) => row.standing.where === 'outside')
  const anyEnters =
    changes.some((change) => change.in.length + change.queued.length > 0) ||
    needs.some((need) => need.kind === 'enters') ||
    entering !== undefined ||
    (!readOnly && !bare && outside.length > 0)
  const entersOpen = !readOnly && !bare

  const selectedLabel = selected === undefined ? '' : optionLabel(intl, matchUp, selected)
  /* Both sides by hand owe nothing: what is still asked is answered first. */
  /*
   * A move only says where people stand, or is a pick as a tap would be: the
   * rules keep choosing around it (`adjust`), so places can be arranged
   * whenever both sides are teams, owed or not.
   */
  const arrangeable =
    hasSides &&
    !readOnly &&
    /* While a match is played the sides shown may be "as if it ended now": nothing to place yet. */
    !matchUp.preparing &&
    shown.home.kind === 'team' &&
    shown.away.kind === 'team'
  const moves = usePlaceMoves([pair.home, pair.away], squad, matchUp.adjust)

  return (
    <div
      className="grid grid-cols-1 gap-x-6 gap-y-5 @3xl:grid-cols-2 @6xl:grid-cols-4"
      data-testid="step-blocks"
    >
      <Block
        title={
          <FormattedMessage
            id={
              undecided
                ? 'nextStep.stays.draw'
                : /* Before the first match nobody stays: the question is who plays. */
                  matchUp.last === undefined
                  ? 'nextStep.stays.first'
                  : 'nextStep.stays.ask'
            }
          />
        }
        testId="step-stays"
        className={cn('@3xl:col-span-2 @6xl:col-span-4', focused && 'hidden')}
        aside={
          readOnly || rare.length === 0 ? undefined : (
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
                    choose(option.key)
                  }}
                >
                  {optionLabel(intl, matchUp, option)}
                </MenuItem>
              ))}
            </Menu>
          )
        }
      >
        {readOnly ? (
          <p className="text-lg font-semibold" data-testid="step-stays-answer">
            {selectedLabel}
          </p>
        ) : (
          <>
            {undecided ? (
              /* A draw nobody decided: one tap on a team, then the rest answers itself. */
              <div className="grid grid-cols-2 gap-2">
                {stayers.map((option) => (
                  <Button
                    key={option.key}
                    size="court"
                    variant="secondary"
                    data-testid="step-draw-stays"
                    onClick={() => {
                      choose(option.key)
                    }}
                  >
                    {optionLabel(intl, matchUp, option)}
                  </Button>
                ))}
              </div>
            ) : null}
            <div className="scroll-strip -mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 @lg:flex-wrap @lg:overflow-visible">
              {undecided ? (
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
              {chips
                .filter((option) => !undecided || !stayers.includes(option))
                .map((option) => (
                  <Chip
                    key={option.key}
                    active={!undecided && option.key === selected?.key}
                    data-testid={`next-${option.key.split(':')[0] ?? ''}`}
                    className="shrink-0 px-3"
                    onClick={() => {
                      choose(option.key)
                    }}
                  >
                    {optionLabel(intl, matchUp, option)}
                  </Chip>
                ))}
            </div>
          </>
        )}
        {notes.length === 0 ? null : (
          <p className="text-sm text-text-muted" data-testid="next-notes">
            {intl.formatList(notes.map(noteText), { type: 'unit', style: 'narrow' })}
          </p>
        )}
        {kind === 'teams' && matchUp.teams.length > 2 && !readOnly ? (
          <div className="grid max-w-xl grid-cols-2 gap-2">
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
      </Block>

      {/* A draw nobody decided: nobody stays yet, so nothing below is settled. */}
      <div
        className={cn(
          /* `contents` would outrank `hidden` on a wide step. */
          (!anyLeaves && !anyEnters) || focused
            ? 'hidden'
            : 'flex min-w-0 flex-col gap-5 @6xl:contents',
          undecided && 'opacity-60',
        )}
      >
        {anyLeaves ? (
          <Block
            title={<FormattedMessage id="nextStep.leaves.ask" />}
            testId="step-leaves"
            className="@6xl:order-1"
            aside={
              readOnly ? undefined : owed.length > 0 ? (
                <p className="text-sm font-semibold" data-testid="step-leaves-owed">
                  {intl.formatList(
                    owed.map((row) =>
                      intl.formatMessage(
                        { id: 'nextMatch.leaves.owed' },
                        { count: row.count, team: row.team },
                      ),
                    ),
                    { type: 'unit', style: 'narrow' },
                  )}
                </p>
              ) : undefined
            }
          >
            <ChangeRows part="leaves" matchUp={matchUp} squad={squad} onAsk={onAsk} bare />
            {leavesOpen ? (
              <>
                <CriterionChips
                  label={intl.formatMessage({ id: 'rotation.leaves' })}
                  testId="step-leaves-rule"
                  value={criteria.leaves}
                  onValueChange={(rule) => {
                    matchUp.setLeaves(rule)
                  }}
                  options={leavesOrder.map((rule) => ({
                    value: rule,
                    label: <FormattedMessage id={`nextStep.leaves.${rule}`} />,
                  }))}
                />
                <p className="font-semibold" data-testid="step-leaves-prompt">
                  <FormattedMessage id="nextStep.leaves.prompt" />
                </p>
                {giving.map(({ side, sheet, staying, out }) => (
                  <div key={side} className="flex flex-col" data-testid={`step-leavers-${side}`}>
                    <p className="flex min-h-9 items-center gap-1.5">
                      <TeamMark team={sheet} name={teamName(sheet)} size="sm" />
                      <span className="font-display text-lg leading-none uppercase">
                        {teamName(sheet)}
                      </span>
                      <FieldHelp
                        label={intl.formatMessage({ id: 'nextStep.row.on.title' })}
                        help={intl.formatMessage({ id: 'nextStep.row.on.help' })}
                      />
                    </p>
                    <ul className="flex flex-col">
                      {[...staying, ...out].map((playerId) => (
                        <LeaverRow
                          key={playerId}
                          playerId={playerId}
                          row={rowOf.get(playerId)}
                          squad={squad}
                          leaving={out.includes(playerId)}
                          keeper={sheet.lineup.slots[0] === playerId}
                          onToggle={() => {
                            if (!out.includes(playerId)) matchUp.leave(playerId)
                            else if (!matchUp.putBack(playerId)) {
                              setTarget({ kind: 'outside', playerId })
                            }
                          }}
                        />
                      ))}
                    </ul>
                  </div>
                ))}
              </>
            ) : null}
          </Block>
        ) : null}

        {anyEnters ? (
          <Block
            title={<FormattedMessage id="nextStep.enters.ask" />}
            testId="step-enters"
            className="@6xl:order-3"
            aside={
              readOnly ? undefined : (
                <>
                  {entering === undefined ? null : (
                    <span className="flex items-center" data-testid="step-count">
                      <IconButton
                        label={intl.formatMessage({ id: 'nextStep.enters.less' })}
                        data-testid="step-count-less"
                        disabled={entering.count <= 0}
                        onClick={() => {
                          matchUp.setCount(entering.count - 1)
                        }}
                      >
                        <Minus aria-hidden="true" />
                      </IconButton>
                      <span className="text-sm font-semibold tabular-nums" role="status">
                        <FormattedMessage
                          id="nextStep.enters.count"
                          values={{ count: entering.count, total: entering.most }}
                        />
                      </span>
                      <IconButton
                        label={intl.formatMessage({ id: 'nextStep.enters.more' })}
                        data-testid="step-count-more"
                        disabled={entering.count >= entering.most}
                        onClick={() => {
                          matchUp.setCount(entering.count + 1)
                        }}
                      >
                        <Plus aria-hidden="true" />
                      </IconButton>
                    </span>
                  )}
                </>
              )
            }
          >
            <ChangeRows part="enters" matchUp={matchUp} squad={squad} onAsk={onAsk} bare />
            {entersOpen ? (
              <>
                <CriterionChips
                  label={intl.formatMessage({ id: 'rotation.enters' })}
                  testId="step-enters-rule"
                  value={criteria.enters}
                  onValueChange={(rule) => {
                    matchUp.setEnters(rule)
                  }}
                  options={entersOrder.map((rule) => ({
                    value: rule,
                    label: <FormattedMessage id={`nextStep.enters.${rule}`} />,
                  }))}
                />
                <OutsideLine
                  line={line}
                  squad={squad}
                  resting={matchUp.resting}
                  onPick={(playerId) => {
                    setTarget({ kind: 'outside', playerId })
                  }}
                />
              </>
            ) : null}
          </Block>
        ) : null}
      </div>

      <Block
        title={<FormattedMessage id="nextStep.places.ask" />}
        testId="step-places"
        className={cn(
          '@6xl:order-2',
          focused ? '@3xl:col-span-2 @6xl:col-span-4' : '@6xl:col-span-2',
          undecided && 'opacity-60',
        )}
        aside={
          hasSides && !focused ? (
            <Segmented
              label={intl.formatMessage({ id: 'nextMatch.view' })}
              value={view}
              options={panelViews.map((value) => ({
                value,
                label: intl.formatMessage({ id: `nextMatch.view.${value}` }),
              }))}
              onValueChange={setPanelView}
            />
          ) : undefined
        }
      >
        <div className="@container flex flex-col gap-2">
          {/*
           * In both views players are dragged (or tapped, or moved by
           * keyboard) to another place with no mode to enter.
           */}
          {moves.ghost}
          {arrangeable && (view === 'pitch' || focused) ? (
            <>
              {/* The pitch has no team header to tap: the team coming in is changed here. */}
              {onAsk === undefined
                ? null
                : entry.sides.map((side) => (
                    <Button
                      key={side}
                      variant="secondary"
                      size="sm"
                      className="self-start"
                      data-testid={`next-side-${side}-change`}
                      onClick={() => {
                        onAsk({ kind: 'team', side })
                      }}
                    >
                      <FormattedMessage id="nextMatch.side.change" />
                    </Button>
                  ))}
              <LineupEditor
                teams={[pair.home, pair.away]}
                squad={squad}
                bonds={bonds}
                onEdit={(edit) => {
                  matchUp.adjust(edit.teams)
                }}
              />
            </>
          ) : (
            <div
              className={cn(
                'grid min-w-0 grid-cols-1 gap-2',
                /* A list of places needs a name's width beside its position: side by side from wider. */
                arrangeable && view === 'list' ? '@md:grid-cols-2' : '@3xs:grid-cols-2',
              )}
            >
              {(['home', 'away'] as const).map((side: Side) => {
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
                    entering={coming}
                    canChange={entry.sides.includes(side)}
                    noKeeper={needs.some((need) => need.kind === 'keeper' && need.side === side)}
                    lenderOf={lenderOf}
                    view={view}
                    onLeave={onAsk ? matchUp.leave : undefined}
                    onAsk={onAsk}
                    moves={arrangeable && view === 'list' ? moves : undefined}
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
          )}
          {arrangeable ? (
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={focused}
              data-testid="next-adjust"
              className="self-start"
              onClick={() => {
                setFocused(!focused)
              }}
            >
              <FormattedMessage id={focused ? 'next.focus.done' : 'next.focus'} />
            </Button>
          ) : null}
        </div>
      </Block>

      {/* Inside the step, so it opens over it instead of behind it. */}
      {readOnly ? null : (
        <FillPlace
          target={target}
          onClose={() => {
            setTarget(undefined)
          }}
          matchUp={matchUp}
          squad={squad}
        />
      )}
    </div>
  )
}
