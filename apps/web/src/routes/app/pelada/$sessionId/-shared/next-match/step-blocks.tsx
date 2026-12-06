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
import { Check, Ellipsis, Minus, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Segmented } from '@/components/ui/segmented'
import { TeamBadge } from '@/components/ui/team-badge'
import { cn } from '@/lib/cn'
import { teamPicture } from '@/lib/data'
import { dot } from '@/lib/punctuation'
import { type TeamNamer, useTeamName } from '@/lib/team-label'
import { LineupEditor } from '../../../../-shared/lineup-editor/lineup-editor'
import { PlayerAvatar } from '../../../../-shared/player-avatar'
import { nameOf, type Squad } from '../../../../-shared/use-squad'
import { type MatchUp } from '../match-up/use-match-up'
import { ChangeRows } from './change-rows'
import { CriterionChips } from './criterion-chips'
import { FillPlace, type FillTarget } from './fill-place'
import { optionLabel } from './option-label'
import { OutsideLine } from './outside-line'
import { panelViews, setPanelView, usePanelView } from './panel-view'
import { SideColumn, WinnerColumn } from './side-column'

/* The order the chips are read in: the day's usual answer first. */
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

/** One question of the step: its words as the heading, what is owed beside them, the answer under. */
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

/** Opens and folds the part of a block where its answer is changed. */
function Change({
  open,
  onToggle,
  testId,
}: {
  open: boolean
  onToggle: () => void
  testId: string
}) {
  return (
    <Button variant="ghost" size="sm" aria-expanded={open} data-testid={testId} onClick={onToggle}>
      <FormattedMessage id={open ? 'next.adjust.done' : 'nextStep.change'} />
    </Button>
  )
}

/**
 * Someone who may give their place: the numbers the criteria read (games
 * today, matches in a row on the pitch), and a tap that says "sai" or takes
 * it back.
 */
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
        <span className="min-w-0 flex-1 truncate font-semibold">
          {nameOf(squad, playerId)}
          {keeper ? (
            <span className="ml-1.5 text-xs font-normal text-text-muted">
              <FormattedMessage id="slot.GK" />
            </span>
          ) : null}
        </span>
        {row === undefined ? null : (
          <span className="shrink-0 text-sm text-text-muted tabular-nums">
            <FormattedMessage id="nextMatch.line.games" values={{ count: row.games }} />
            {row.onFor > 0 ? (
              <>
                {dot}
                <FormattedMessage id="nextStep.row.on" values={{ count: row.onFor }} />
              </>
            ) : null}
          </span>
        )}
        <span
          aria-hidden="true"
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full border-2',
            leaving ? 'border-action bg-action text-on-action' : 'border-border',
          )}
        >
          {leaving ? <Check className="size-4" /> : null}
        </span>
        <span className="sr-only">
          <FormattedMessage id="nextStep.row.leaves" />
        </span>
      </button>
    </li>
  )
}

/**
 * The four questions of the next match, in the order they are decided
 * (design/day-teams.md 2.2): who stays, who leaves, who comes in, where each
 * one plays. What appears chosen comes from the day's rules; every tap is an
 * override for this one match, written at once (the plan is live), and
 * nothing starts by itself. A question with nothing to decide is not drawn;
 * one the rules answered shows its answer and "Mudar"; one that owes
 * something is open. What one tap cannot answer opens `FillPlace`.
 *
 * It lays out by its own width: one column in the order of the decision;
 * then the questions beside the two sides; then who leaves, the sides and who
 * comes in as three columns under the rule.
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
  const [adjusting, setAdjusting] = useState(false)
  const [target, setTarget] = useState<FillTarget>()
  const [opened, setOpened] = useState<{ leaves?: boolean; enters?: boolean }>({})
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
  /* The rules are chips; what is rare at the pitch waits behind "Mais opções". */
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
    setAdjusting(false)
  }

  /* Who leaves: the sides that play on and give places, each with who wore its shirt. */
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
  const leavesOpen = !readOnly && giving.length > 0 && (owed.length > 0 || opened.leaves === true)

  /* Who comes in. */
  const outside = line.filter((row) => row.standing.where === 'outside')
  const anyEnters =
    changes.some((change) => change.in.length + change.queued.length > 0) ||
    needs.some((need) => need.kind === 'enters') ||
    entering !== undefined ||
    (!readOnly && !bare && outside.length > 0)
  const placesOpen = needs.some((need) => need.kind === 'enters')
  const entersOpen = !readOnly && !bare && (placesOpen || opened.enters === true)

  const selectedLabel = selected === undefined ? '' : optionLabel(intl, matchUp, selected)

  return (
    <div
      className="grid grid-cols-1 gap-x-6 gap-y-5 @3xl:grid-cols-2 @6xl:grid-cols-4"
      data-testid="step-blocks"
    >
      <Block
        title={<FormattedMessage id={undecided ? 'nextStep.stays.draw' : 'nextStep.stays.ask'} />}
        testId="step-stays"
        className="@3xl:col-span-2 @6xl:col-span-4"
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
              /* A draw nobody decided: the two teams, each one tap, then the rest answers itself. */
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
          'flex min-w-0 flex-col gap-5 @6xl:contents',
          undecided && 'opacity-60',
          !anyLeaves && !anyEnters && 'hidden',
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
              ) : giving.length > 0 ? (
                <Change
                  open={leavesOpen}
                  testId="step-leaves-change"
                  onToggle={() => {
                    setOpened({ ...opened, leaves: !leavesOpen })
                  }}
                />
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
                {giving.map(({ side, sheet, staying, out }) => (
                  <div key={side} className="flex flex-col" data-testid={`step-leavers-${side}`}>
                    <p className="flex min-h-9 items-center gap-1.5">
                      <TeamBadge
                        colours={sheet.colours}
                        picture={teamPicture(sheet)}
                        name={teamName(sheet)}
                        size="sm"
                      />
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
                  {placesOpen || bare ? null : (
                    <Change
                      open={entersOpen}
                      testId="step-enters-change"
                      onToggle={() => {
                        setOpened({ ...opened, enters: !entersOpen })
                      }}
                    />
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
        className={cn('@6xl:order-2 @6xl:col-span-2', undecided && 'opacity-60')}
        aside={
          hasSides && !adjusting ? (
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
          {adjusting && !bare && !readOnly && !unknownSide ? (
            <LineupEditor
              teams={[pair.home, pair.away]}
              squad={squad}
              bonds={bonds}
              onEdit={(edit) => {
                matchUp.adjust(edit.teams)
              }}
            />
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-2 @3xs:grid-cols-2">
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
          {/* Both sides by hand owe nothing: what is still asked is answered first. */}
          {!hasSides || readOnly || (!adjusting && !matchUp.startable) ? null : (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={adjusting}
              data-testid="next-adjust"
              className="self-start"
              onClick={() => {
                setAdjusting(!adjusting)
              }}
            >
              <FormattedMessage id={adjusting ? 'next.adjust.done' : 'next.adjust'} />
            </Button>
          )}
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
