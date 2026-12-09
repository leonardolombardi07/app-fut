import {
  StageId,
  Tiebreaker,
  defaultTiebreakers,
  formatFinishes,
  stagesProblem,
  type Entry,
  type Stage,
  type StageKind,
  type StageNames,
  type TableStage,
  type TieRule,
} from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CircleCheck,
  LoaderCircle,
  Plus,
  Shuffle,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { FieldHelp, RequiredMark, TextField } from '@/components/ui/field'
import { Menu, MenuItem } from '@/components/ui/menu'
import { Popover } from '@/components/ui/popover'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import { FormatPreview } from '@/lib/competition/format-preview'

/*
 * A draft until applied, tested by the same simulation that guards the
 * presets: a format that cannot reach a champion cannot be applied or created.
 */

const kinds: readonly StageKind[] = ['league', 'groups', 'swiss', 'knockout', 'doubleElimination']

const walkover = { goals: 3 }
const order = { kind: 'order' as const }
const single: TieRule = { legs: 1, level: 'penalties' }
const points = { win: 3, draw: 1, loss: 0 }

function freshId(stages: readonly Stage[]): StageId {
  let index = stages.length + 1
  while (stages.some((stage) => stage.id === `fase-${String(index)}`)) index += 1
  return StageId.parse(`fase-${String(index)}`)
}

/**
 * About how many teams play a stage, read from what feeds it: what a stage
 * after it takes starts from. Winners of a knockout are counted as everyone,
 * which only makes the guess larger.
 */
function teamsIn(stage: Stage, stages: readonly Stage[], teams: number): number {
  let count = 0
  for (const entry of stage.entries) {
    switch (entry.kind) {
      case 'registered':
      case 'winners':
        count += teams
        break
      case 'table':
        count += entry.to - entry.from + 1
        break
      case 'groupPlaces': {
        const source = stages.find((row) => row.id === entry.stageId)
        count += entry.places.length * (source?.kind === 'groups' ? source.groupCount : 1)
        break
      }
      case 'bestOfPlace':
        count += entry.count
        break
    }
  }
  return Math.min(Math.max(count, 2), teams)
}

/**
 * The top of a table a next stage takes: the largest power of two that is at
 * most half of who played it (a semi-final from eight, a final from four),
 * never fewer than two.
 */
function topOf(played: number): number {
  let top = 2
  while (top * 2 <= played / 2) top *= 2
  return Math.min(top, played)
}

function entriesAfter(
  previous: Stage | undefined,
  stages: readonly Stage[],
  teams: number,
): Entry[] {
  if (!previous) return [{ kind: 'registered' }]
  switch (previous.kind) {
    case 'league':
    case 'swiss':
      return [
        {
          kind: 'table',
          stageId: previous.id,
          from: 1,
          to: topOf(teamsIn(previous, stages, teams)),
        },
      ]
    case 'groups':
      return [{ kind: 'groupPlaces', stageId: previous.id, places: [1, 2] }]
    case 'knockout':
      return [{ kind: 'winners', stageId: previous.id }]
    case 'doubleElimination':
      return [{ kind: 'registered' }]
  }
}

export function newStage(
  kind: StageKind,
  stages: readonly Stage[],
  names: StageNames,
  teams: number,
): Stage {
  const base = {
    id: freshId(stages),
    entries: entriesAfter(stages.at(-1), stages, teams),
    seeding: order,
    walkover,
  }
  const table = { points, tiebreakers: [...defaultTiebreakers] }
  switch (kind) {
    case 'league':
      return { ...base, ...table, name: names.league, kind, legs: 1 }
    case 'groups':
      return { ...base, ...table, name: names.groups, kind, groupCount: 2, legs: 1 }
    case 'swiss':
      return {
        ...base,
        name: names.swiss,
        kind,
        points,
        tiebreakers: [
          'opponentsPoints',
          ...defaultTiebreakers.filter((row) => row !== 'headToHead'),
        ],
        rounds: 4,
      }
    case 'knockout':
      return {
        ...base,
        name: names.knockout,
        kind,
        tie: single,
        final: single,
        thirdPlace: false,
      }
    case 'doubleElimination':
      return {
        ...base,
        name: names.doubleElimination,
        kind,
        tie: single,
        final: single,
        reset: true,
      }
  }
}

function useFinishes(stages: readonly Stage[], teams: number): boolean | undefined {
  const key = JSON.stringify(stages)
  const [result, setResult] = useState<{ key: string; finishes: boolean }>()
  useEffect(() => {
    /* After the draft settles: a simulation of a big format takes a moment. */
    const timer = setTimeout(() => {
      setResult({
        key,
        finishes: stagesProblem(stages) === undefined && formatFinishes(stages, teams),
      })
    }, 300)
    return () => {
      clearTimeout(timer)
    }
  }, [key, stages, teams])
  return result?.key === key ? result.finishes : undefined
}

export function useFormatCheck(stages: readonly Stage[], teams: number) {
  const problem = stagesProblem(stages)
  const finishes = useFinishes(stages, teams)
  return { problem, finishes, ok: problem === undefined && finishes === true }
}

export function FormatCheck({
  check,
  teams,
}: {
  check: ReturnType<typeof useFormatCheck>
  teams: number
}) {
  if (check.problem !== undefined) {
    return (
      <p role="alert" className="flex items-start gap-2 text-sm font-semibold text-danger">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <FormattedMessage id={`stageProblem.${check.problem}`} />
      </p>
    )
  }
  if (check.finishes === undefined) {
    return (
      <p className="text-sm text-text-muted" data-testid="format-check">
        <FormattedMessage id="builder.check" />
      </p>
    )
  }
  return check.finishes ? (
    <p className="flex items-start gap-2 text-sm text-positive" data-testid="format-check">
      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <FormattedMessage id="builder.check.ok" values={{ teams }} />
    </p>
  ) : (
    <p
      role="alert"
      className="flex items-start gap-2 text-sm font-semibold text-danger"
      data-testid="format-check"
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <FormattedMessage id="builder.check.fails" values={{ teams }} />
    </p>
  )
}

type Check = ReturnType<typeof useFormatCheck>

function checkState(check: Check): 'ok' | 'bad' | 'pending' {
  if (check.problem !== undefined) return 'bad'
  if (check.finishes === undefined) return 'pending'
  return check.finishes ? 'ok' : 'bad'
}

function CheckText({ check, teams }: { check: Check; teams: number }) {
  if (check.problem !== undefined) {
    return <FormattedMessage id={`stageProblem.${check.problem}`} />
  }
  if (check.finishes === undefined) return <FormattedMessage id="builder.check.pending" />
  return check.finishes ? (
    <FormattedMessage id="builder.check.ok" values={{ teams }} />
  ) : (
    <FormattedMessage id="builder.check.fails" values={{ teams }} />
  )
}

/**
 * What it found is in the button's own name and in a card that a hover, a tap
 * or Enter opens, so it costs no line of the form.
 */
export function FormatStatus({ check, teams }: { check: Check; teams: number }) {
  const intl = useIntl()
  const state = checkState(check)
  return (
    <Popover
      openOnHover
      align="start"
      title={intl.formatMessage({ id: 'builder.check.title' })}
      className="w-72 text-sm leading-relaxed"
      trigger={
        <button
          type="button"
          data-testid="format-check"
          data-state={state}
          className={cn(
            '-m-2 inline-flex size-8 shrink-0 items-center justify-center rounded-full pointer-coarse:size-11',
            state === 'ok' && 'text-positive',
            state === 'bad' && 'text-danger',
            state === 'pending' && 'text-text-muted',
          )}
        >
          {state === 'ok' ? (
            <CircleCheck aria-hidden="true" className="size-5" />
          ) : state === 'bad' ? (
            <TriangleAlert aria-hidden="true" className="size-5" />
          ) : (
            <LoaderCircle aria-hidden="true" className="size-5 motion-safe:animate-spin" />
          )}
          <span className="sr-only">
            <CheckText check={check} teams={teams} />
          </span>
        </button>
      }
    >
      <p className={state === 'bad' ? 'font-semibold text-danger' : 'text-text-muted'}>
        <CheckText check={check} teams={teams} />
      </p>
    </Popover>
  )
}

export function StageChain({
  stages,
  className,
}: {
  stages: readonly Stage[]
  className?: string
}) {
  const intl = useIntl()
  const then = intl.formatMessage({ id: 'builder.chain.then' })
  return (
    <span className={cn('inline-flex min-w-0 flex-wrap items-center gap-x-1', className)}>
      {stages.map((stage, index) => (
        <span key={stage.id} className="inline-flex items-center gap-x-1">
          {index === 0 ? null : (
            <>
              <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="sr-only">{then}</span>
            </>
          )}
          {stage.name}
        </span>
      ))}
    </span>
  )
}

/** How it works is behind the "?" of the section that holds it. */
export function StageBuilder({
  stages,
  teams,
  names,
  onChange,
}: {
  stages: readonly Stage[]
  teams: number
  names: StageNames
  onChange: (stages: Stage[]) => void
}) {
  const intl = useIntl()
  /* A move refused, said on the phase that was to move until anything else changes. */
  const [refused, setRefused] = useState<{ stageId: StageId; fed: string; source: string }>()
  function change(next: Stage[]): void {
    setRefused(undefined)
    onChange(next)
  }
  function replace(index: number, stage: Stage): void {
    change(stages.map((row, position) => (position === index ? stage : row)))
  }
  /**
   * Refused, never repaired, when a phase would then take teams from one after
   * it: rewriting its "Quem joga" behind the organizer's back would lose what
   * they chose. They change it first, and the move goes through.
   */
  function move(index: number, by: -1 | 1): void {
    const next = [...stages]
    const [stage] = next.splice(index, 1)
    if (!stage) return
    next.splice(index + by, 0, stage)
    const broken = laterFeed(next)
    if (broken) {
      setRefused({ stageId: stage.id, fed: broken.fed.name, source: broken.source.name })
      return
    }
    change(next)
  }
  return (
    <div className="flex flex-col gap-3" data-testid="stage-builder">
      <ol className="flex flex-col gap-3" data-testid="stages">
        {stages.map((stage, index) => (
          <li
            key={stage.id}
            className="flex flex-col gap-4 rounded-2xl border border-border p-4"
            data-testid={`stage-${String(index)}`}
          >
            <div className="flex flex-wrap items-end gap-3">
              <FormatPreview stages={[stage]} teams={teams} className="pb-3" />
              <div className="min-w-48 flex-1">
                <StageName
                  name={stage.name}
                  testId={`stage-name-${String(index)}`}
                  onChange={(name) => {
                    replace(index, { ...stage, name })
                  }}
                />
              </div>
              <span className="pb-3 text-sm text-text-muted">
                <FormattedMessage id={`stage.kind.${stage.kind}`} />
              </span>
              <span className="flex gap-1 pb-1">
                <IconButton
                  label={intl.formatMessage({ id: 'builder.stage.up' }, { name: stage.name })}
                  disabled={index === 0}
                  onClick={() => {
                    move(index, -1)
                  }}
                >
                  <ArrowUp aria-hidden="true" className="size-4" />
                </IconButton>
                <IconButton
                  label={intl.formatMessage({ id: 'builder.stage.down' }, { name: stage.name })}
                  disabled={index === stages.length - 1}
                  onClick={() => {
                    move(index, 1)
                  }}
                >
                  <ArrowDown aria-hidden="true" className="size-4" />
                </IconButton>
                <IconButton
                  label={intl.formatMessage({ id: 'builder.stage.remove' }, { name: stage.name })}
                  disabled={stages.length === 1}
                  data-testid={`stage-remove-${String(index)}`}
                  onClick={() => {
                    change(stages.filter((_, position) => position !== index))
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </IconButton>
              </span>
            </div>
            {refused?.stageId === stage.id ? (
              <p
                role="status"
                className="text-sm text-danger"
                data-testid={`stage-move-refused-${String(index)}`}
              >
                <FormattedMessage
                  id="builder.stage.moveRefused"
                  values={{ fed: refused.fed, source: refused.source }}
                />
              </p>
            ) : null}
            <Entries
              stage={stage}
              earlier={stages.slice(0, index)}
              teams={teams}
              onChange={(entries) => {
                replace(index, { ...stage, entries })
              }}
            />
            <StageRules
              stage={stage}
              onChange={(next) => {
                replace(index, next)
              }}
            />
          </li>
        ))}
      </ol>
      {/* The button spans the column: its menu opens under its label, in the middle. */}
      <Menu
        align="center"
        trigger={
          <Button
            variant="secondary"
            disabled={stages.length >= 6}
            data-testid="stage-add"
            aria-label={intl.formatMessage({ id: 'builder.add.label' })}
          >
            <Plus aria-hidden="true" className="size-4" />
            <FormattedMessage id="builder.add" />
          </Button>
        }
      >
        {kinds.map((kind) => (
          <MenuItem
            key={kind}
            testId={`stage-add-${kind}`}
            onSelect={() => {
              change([...stages, newStage(kind, stages, names, teams)])
            }}
          >
            <FormattedMessage id={`stage.kind.${kind}`} />
          </MenuItem>
        ))}
      </Menu>
    </div>
  )
}

/** The first phase that would take teams from itself or one after it, and that one. */
function laterFeed(stages: readonly Stage[]): { fed: Stage; source: Stage } | undefined {
  for (const [index, stage] of stages.entries()) {
    for (const entry of stage.entries) {
      if (entry.kind === 'registered') continue
      const at = stages.findIndex((row) => row.id === entry.stageId)
      const source = stages[at]
      if (source && at >= index) return { fed: stage, source }
    }
  }
  return undefined
}

/**
 * A phase's name may be emptied and typed again: the box keeps what is typed,
 * and the phase keeps its last name until there is a new one. Left empty, the
 * box shows that name again.
 */
function StageName({
  name,
  testId,
  onChange,
}: {
  name: string
  testId: string
  onChange: (name: string) => void
}) {
  const intl = useIntl()
  const [typed, setTyped] = useState<string>()
  return (
    <TextField
      label={intl.formatMessage({ id: 'builder.stage.name' })}
      value={typed ?? name}
      maxLength={40}
      data-testid={testId}
      onChange={(event) => {
        const next = event.target.value
        setTyped(next)
        if (next.trim() !== '') onChange(next)
      }}
      onBlur={() => {
        setTyped(undefined)
      }}
    />
  )
}

/** Every choice labelled this way always has a value, which the stage needs: it carries the required mark. */
function Labelled({
  label,
  help,
  children,
}: {
  label: string
  help?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-1">
        <span className="text-sm font-semibold">
          {label}
          <RequiredMark />
        </span>
        {help === undefined ? null : <FieldHelp label={label} help={help} />}
      </span>
      {children}
    </div>
  )
}

const entryKinds: readonly Entry['kind'][] = [
  'registered',
  'table',
  'groupPlaces',
  'bestOfPlace',
  'winners',
]

function entryOf(kind: Entry['kind'], earlier: readonly Stage[], teams: number): Entry | undefined {
  function source(test: (stage: Stage) => boolean) {
    return [...earlier].reverse().find(test)?.id
  }
  switch (kind) {
    case 'registered':
      return { kind }
    case 'table': {
      const from = [...earlier]
        .reverse()
        .find((stage) => stage.kind === 'league' || stage.kind === 'swiss')
      return from
        ? { kind, stageId: from.id, from: 1, to: topOf(teamsIn(from, earlier, teams)) }
        : undefined
    }
    case 'groupPlaces': {
      const stageId = source((stage) => stage.kind === 'groups')
      return stageId ? { kind, stageId, places: [1, 2] } : undefined
    }
    case 'bestOfPlace': {
      const stageId = source((stage) => stage.kind === 'groups')
      return stageId ? { kind, stageId, place: 3, count: 2 } : undefined
    }
    case 'winners': {
      const stageId = source((stage) => stage.kind === 'knockout')
      return stageId ? { kind, stageId } : undefined
    }
  }
}

function Entries({
  stage,
  earlier,
  teams,
  onChange,
}: {
  stage: Stage
  earlier: readonly Stage[]
  teams: number
  onChange: (entries: Entry[]) => void
}) {
  const intl = useIntl()
  const heading = useId()
  function set(index: number, entry: Entry): void {
    onChange(stage.entries.map((row, position) => (position === index ? entry : row)))
  }
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2">
      <h3 id={heading} className="text-sm font-semibold tracking-wide text-text-muted uppercase">
        <FormattedMessage id="builder.entries" />
      </h3>
      {stage.entries.map((entry, index) => {
        const sources = earlier.filter((row) => {
          switch (entry.kind) {
            case 'registered':
              return false
            case 'table':
              return row.kind === 'league' || row.kind === 'swiss'
            case 'groupPlaces':
            case 'bestOfPlace':
              return row.kind === 'groups'
            case 'winners':
              return row.kind === 'knockout'
          }
        })
        return (
          <div
            key={index}
            className="grid grid-cols-1 items-end gap-2 rounded-xl bg-surface-muted p-3 sm:grid-cols-2"
          >
            <Combobox
              label={intl.formatMessage({ id: 'builder.entry.kind' })}
              required
              value={entry.kind}
              data-testid={`entry-kind-${stage.id}-${String(index)}`}
              options={entryKinds.map((kind) => ({
                value: kind,
                label: intl.formatMessage({ id: `entry.${kind}` }),
                disabled: kind !== entry.kind && entryOf(kind, earlier, teams) === undefined,
              }))}
              onValueChange={(kind) => {
                const next = entryOf(kind, earlier, teams)
                if (next) set(index, next)
              }}
            />
            {entry.kind === 'registered' ? null : (
              <Combobox
                label={intl.formatMessage({ id: 'builder.entry.stage' })}
                required
                value={entry.stageId}
                options={sources.map((row) => ({ value: row.id, label: row.name }))}
                onValueChange={(stageId) => {
                  set(index, { ...entry, stageId })
                }}
              />
            )}
            {entry.kind === 'table' ? (
              <>
                <Stepper
                  label={intl.formatMessage({ id: 'builder.entry.from' })}
                  required
                  decreaseLabel={intl.formatMessage({ id: 'rules.less' })}
                  increaseLabel={intl.formatMessage({ id: 'rules.more' })}
                  min={1}
                  max={entry.to}
                  value={entry.from}
                  onValueChange={(from) => {
                    set(index, { ...entry, from })
                  }}
                />
                <Stepper
                  label={intl.formatMessage({ id: 'builder.entry.to' })}
                  required
                  decreaseLabel={intl.formatMessage({ id: 'rules.less' })}
                  increaseLabel={intl.formatMessage({ id: 'rules.more' })}
                  min={entry.from}
                  max={32}
                  value={entry.to}
                  testId={`entry-to-${stage.id}-${String(index)}`}
                  onValueChange={(to) => {
                    set(index, { ...entry, to })
                  }}
                />
              </>
            ) : null}
            {entry.kind === 'groupPlaces' ? (
              <Stepper
                label={intl.formatMessage({ id: 'builder.entry.count' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'rules.less' })}
                increaseLabel={intl.formatMessage({ id: 'rules.more' })}
                min={1}
                max={8}
                value={entry.places.length}
                onValueChange={(count) => {
                  set(index, {
                    ...entry,
                    places: Array.from({ length: count }, (_, place) => place + 1),
                  })
                }}
              />
            ) : null}
            {entry.kind === 'bestOfPlace' ? (
              <>
                <Stepper
                  label={intl.formatMessage({ id: 'builder.entry.place' })}
                  required
                  decreaseLabel={intl.formatMessage({ id: 'rules.less' })}
                  increaseLabel={intl.formatMessage({ id: 'rules.more' })}
                  min={1}
                  max={8}
                  value={entry.place}
                  onValueChange={(place) => {
                    set(index, { ...entry, place })
                  }}
                />
                <Stepper
                  label={intl.formatMessage({ id: 'builder.entry.count' })}
                  required
                  decreaseLabel={intl.formatMessage({ id: 'rules.less' })}
                  increaseLabel={intl.formatMessage({ id: 'rules.more' })}
                  min={1}
                  max={16}
                  value={entry.count}
                  onValueChange={(count) => {
                    set(index, { ...entry, count })
                  }}
                />
              </>
            ) : null}
            {stage.entries.length > 1 ? (
              <IconButton
                label={intl.formatMessage({ id: 'builder.entry.remove' })}
                onClick={() => {
                  onChange(stage.entries.filter((_, position) => position !== index))
                }}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </IconButton>
            ) : null}
          </div>
        )
      })}
      {earlier.length > 0 && stage.entries.length < 4 ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => {
            const next = entriesAfter(earlier.at(-1), earlier, teams)[0]
            if (next) onChange([...stage.entries, next])
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id="builder.entry.add" />
        </Button>
      ) : null}
    </section>
  )
}

function TieRuleFields({
  labelId,
  rule,
  testId,
  onChange,
}: {
  labelId: MessageKey
  rule: TieRule
  testId: string
  onChange: (rule: TieRule) => void
}) {
  const intl = useIntl()
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Labelled label={intl.formatMessage({ id: labelId })}>
        <Segmented
          label={intl.formatMessage({ id: labelId })}
          value={String(rule.legs)}
          options={[
            { value: '1', label: intl.formatMessage({ id: 'builder.legs.one' }) },
            { value: '2', label: intl.formatMessage({ id: 'builder.legs.two' }) },
          ]}
          onValueChange={(value) => {
            onChange({ ...rule, legs: value === '2' ? 2 : 1 })
          }}
        />
      </Labelled>
      <Combobox
        label={intl.formatMessage({ id: 'builder.level' })}
        required
        value={rule.level}
        data-testid={`${testId}-level`}
        options={(['penalties', 'betterPlaced'] as const).map((level) => ({
          value: level,
          label: intl.formatMessage({ id: `builder.level.${level}` }),
        }))}
        onValueChange={(level) => {
          onChange({ ...rule, level })
        }}
      />
      <Combobox
        label={intl.formatMessage({ id: 'builder.extraTime' })}
        required
        value={rule.extraTime ?? 'none'}
        data-testid={`${testId}-extra-time`}
        options={(['none', 'full', 'goldenGoal'] as const).map((extraTime) => ({
          value: extraTime,
          label: intl.formatMessage({ id: `builder.extraTime.${extraTime}` }),
        }))}
        onValueChange={(extraTime) => {
          const next = { ...rule }
          delete next.extraTime
          onChange(extraTime === 'none' ? next : { ...next, extraTime })
        }}
      />
    </div>
  )
}

function ShootoutPointsFields<Kind extends TableStage>({
  stage,
  onChange,
}: {
  stage: Kind
  onChange: (stage: Kind) => void
}) {
  const intl = useIntl()
  const { shootout } = stage
  return (
    <div className="flex flex-col gap-1">
      <Switch
        label={intl.formatMessage({ id: 'builder.shootout' })}
        help={intl.formatMessage({ id: 'builder.shootout.help' })}
        checked={shootout !== undefined}
        onCheckedChange={(checked) => {
          if (checked) {
            onChange({ ...stage, shootout: { win: 2, loss: 1 } })
            return
          }
          const next = { ...stage }
          delete next.shootout
          onChange(next)
        }}
      />
      {shootout === undefined ? null : (
        <div className="grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
          {(['win', 'loss'] as const).map((side) => (
            <Stepper
              key={side}
              label={intl.formatMessage({ id: `builder.shootout.${side}` })}
              required
              decreaseLabel={intl.formatMessage({ id: 'builder.shootout.less' })}
              increaseLabel={intl.formatMessage({ id: 'builder.shootout.more' })}
              min={0}
              max={10}
              value={shootout[side]}
              onValueChange={(value) => {
                onChange({ ...stage, shootout: { ...shootout, [side]: value } })
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function StageRules({ stage, onChange }: { stage: Stage; onChange: (stage: Stage) => void }) {
  const intl = useIntl()
  const stepper = {
    decreaseLabel: intl.formatMessage({ id: 'rules.less' }),
    increaseLabel: intl.formatMessage({ id: 'rules.more' }),
  }
  const seeding = (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-56 flex-1">
        <Labelled
          label={intl.formatMessage({ id: 'builder.seeding' })}
          help={intl.formatMessage({ id: 'builder.seeding.help' })}
        >
          <Segmented
            label={intl.formatMessage({ id: 'builder.seeding' })}
            value={stage.seeding.kind}
            options={[
              { value: 'order', label: intl.formatMessage({ id: 'builder.seeding.order' }) },
              { value: 'draw', label: intl.formatMessage({ id: 'builder.seeding.draw' }) },
            ]}
            onValueChange={(kind) => {
              onChange({
                ...stage,
                seeding:
                  kind === 'draw' ? { kind, seed: Date.now() % 1_000_000 } : { kind: 'order' },
              })
            }}
          />
        </Labelled>
      </div>
      {stage.seeding.kind === 'draw' ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onChange({ ...stage, seeding: { kind: 'draw', seed: (Date.now() * 7) % 1_000_000 } })
          }}
        >
          <Shuffle aria-hidden="true" className="size-4" />
          <FormattedMessage id="builder.seeding.redraw" />
        </Button>
      ) : null}
    </div>
  )
  const walkoverField = (
    <Stepper
      label={intl.formatMessage({ id: 'format.walkover' })}
      required
      {...stepper}
      min={0}
      max={20}
      value={stage.walkover.goals}
      onValueChange={(goals) => {
        onChange({ ...stage, walkover: { goals } })
      }}
    />
  )
  switch (stage.kind) {
    case 'league':
      return (
        <div className="flex flex-col gap-3">
          {seeding}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Labelled label={intl.formatMessage({ id: 'builder.legs' })}>
              <Segmented
                label={intl.formatMessage({ id: 'builder.legs' })}
                value={String(stage.legs)}
                options={[
                  { value: '1', label: intl.formatMessage({ id: 'builder.legs.one' }) },
                  { value: '2', label: intl.formatMessage({ id: 'builder.legs.two' }) },
                ]}
                onValueChange={(value) => {
                  onChange({ ...stage, legs: value === '2' ? 2 : 1 })
                }}
              />
            </Labelled>
            <div className="flex flex-col">
              <Switch
                label={intl.formatMessage({ id: 'builder.gamesEach.some' })}
                checked={stage.gamesEach !== undefined}
                onCheckedChange={(on) => {
                  const next = { ...stage }
                  if (on) next.gamesEach = 4
                  else delete next.gamesEach
                  onChange(next)
                }}
              />
              {stage.gamesEach === undefined ? null : (
                <Stepper
                  label={intl.formatMessage({ id: 'builder.gamesEach' })}
                  required
                  {...stepper}
                  min={1}
                  max={40}
                  value={stage.gamesEach}
                  onValueChange={(gamesEach) => {
                    onChange({ ...stage, gamesEach })
                  }}
                />
              )}
            </div>
          </div>
          <TableRules stage={stage} onChange={onChange} walkoverField={walkoverField} />
        </div>
      )
    case 'groups':
      return (
        <div className="flex flex-col gap-3">
          {seeding}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Stepper
              label={intl.formatMessage({ id: 'builder.groupCount' })}
              required
              {...stepper}
              min={1}
              max={16}
              value={stage.groupCount}
              testId={`groups-${stage.id}`}
              onValueChange={(groupCount) => {
                onChange({ ...stage, groupCount })
              }}
            />
            <Labelled label={intl.formatMessage({ id: 'builder.legs' })}>
              <Segmented
                label={intl.formatMessage({ id: 'builder.legs' })}
                value={String(stage.legs)}
                options={[
                  { value: '1', label: intl.formatMessage({ id: 'builder.legs.one' }) },
                  { value: '2', label: intl.formatMessage({ id: 'builder.legs.two' }) },
                ]}
                onValueChange={(value) => {
                  onChange({ ...stage, legs: value === '2' ? 2 : 1 })
                }}
              />
            </Labelled>
            <Labelled label={intl.formatMessage({ id: 'builder.opponents' })}>
              <Segmented
                label={intl.formatMessage({ id: 'builder.opponents' })}
                value={stage.opponents ?? 'own'}
                options={[
                  { value: 'own', label: intl.formatMessage({ id: 'builder.opponents.own' }) },
                  {
                    value: 'paired',
                    label: intl.formatMessage({ id: 'builder.opponents.paired' }),
                  },
                ]}
                onValueChange={(opponents) => {
                  onChange({ ...stage, opponents })
                }}
              />
            </Labelled>
          </div>
          <TableRules stage={stage} onChange={onChange} walkoverField={walkoverField} />
        </div>
      )
    case 'swiss':
      return (
        <div className="flex flex-col gap-3">
          {seeding}
          <Stepper
            label={intl.formatMessage({ id: 'builder.rounds' })}
            required
            {...stepper}
            min={1}
            max={31}
            value={stage.rounds}
            testId={`rounds-${stage.id}`}
            onValueChange={(rounds) => {
              onChange({ ...stage, rounds })
            }}
          />
          <TableRules stage={stage} onChange={onChange} walkoverField={walkoverField} />
        </div>
      )
    case 'knockout':
      return (
        <div className="flex flex-col gap-3">
          {seeding}
          <TieRuleFields
            labelId="builder.legs"
            rule={stage.tie}
            testId={`tie-${stage.id}`}
            onChange={(tie) => {
              onChange({ ...stage, tie })
            }}
          />
          <TieRuleFields
            labelId="builder.final"
            rule={stage.final}
            testId={`final-${stage.id}`}
            onChange={(final) => {
              onChange({ ...stage, final })
            }}
          />
          {/* Top-aligned: the rounds stepper opening beside it never moves this switch. */}
          <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
            <Switch
              label={intl.formatMessage({ id: 'builder.thirdPlace' })}
              checked={stage.thirdPlace}
              onCheckedChange={(thirdPlace) => {
                onChange({ ...stage, thirdPlace })
              }}
            />
            <div className="flex flex-col">
              <Switch
                label={intl.formatMessage({ id: 'builder.knockout.some' })}
                checked={stage.rounds !== undefined}
                onCheckedChange={(on) => {
                  const next = { ...stage }
                  if (on) next.rounds = 1
                  else delete next.rounds
                  onChange(next)
                }}
              />
              {stage.rounds === undefined ? null : (
                <Stepper
                  label={intl.formatMessage({ id: 'builder.knockout.rounds' })}
                  required
                  {...stepper}
                  min={1}
                  max={6}
                  value={stage.rounds}
                  onValueChange={(rounds) => {
                    onChange({ ...stage, rounds })
                  }}
                />
              )}
            </div>
          </div>
          {walkoverField}
        </div>
      )
    case 'doubleElimination':
      return (
        <div className="flex flex-col gap-3">
          {seeding}
          <TieRuleFields
            labelId="builder.legs"
            rule={stage.tie}
            testId={`tie-${stage.id}`}
            onChange={(tie) => {
              onChange({ ...stage, tie })
            }}
          />
          <TieRuleFields
            labelId="bracket.grandFinal"
            rule={stage.final}
            testId={`final-${stage.id}`}
            onChange={(final) => {
              onChange({ ...stage, final })
            }}
          />
          <Switch
            label={intl.formatMessage({ id: 'builder.reset' })}
            checked={stage.reset}
            onCheckedChange={(reset) => {
              onChange({ ...stage, reset })
            }}
          />
          {walkoverField}
        </div>
      )
  }
}

function TableRules<Kind extends TableStage>({
  stage,
  onChange,
  walkoverField,
}: {
  stage: Kind
  onChange: (stage: Kind) => void
  walkoverField: ReactNode
}) {
  const intl = useIntl()
  return (
    <>
      <div className="grid grid-cols-1 gap-x-6 gap-y-1 md:grid-cols-2">
        {(['win', 'draw', 'loss'] as const).map((result) => (
          <Stepper
            key={result}
            label={intl.formatMessage({ id: `format.points.${result}` })}
            required
            decreaseLabel={intl.formatMessage({ id: 'format.points.less' })}
            increaseLabel={intl.formatMessage({ id: 'format.points.more' })}
            min={result === 'loss' ? -5 : 0}
            max={10}
            value={stage.points[result]}
            onValueChange={(value) => {
              onChange({ ...stage, points: { ...stage.points, [result]: value } })
            }}
          />
        ))}
        {walkoverField}
      </div>
      <ShootoutPointsFields stage={stage} onChange={onChange} />
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">
          <FormattedMessage id="format.tiebreakers" />
        </summary>
        <ol className="flex flex-col gap-1">
          {Tiebreaker.options.map((criterion) => {
            const at = stage.tiebreakers.indexOf(criterion)
            const used = at >= 0
            function swap(by: -1 | 1): void {
              const next = [...stage.tiebreakers]
              next.splice(at, 1)
              next.splice(at + by, 0, criterion)
              onChange({ ...stage, tiebreakers: next })
            }
            return (
              <li key={criterion} className="flex min-h-11 items-center gap-2">
                <label className="flex flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={used}
                    onChange={() => {
                      onChange({
                        ...stage,
                        tiebreakers: used
                          ? stage.tiebreakers.filter((row) => row !== criterion)
                          : [...stage.tiebreakers, criterion],
                      })
                    }}
                  />
                  {used ? (
                    <FormattedMessage
                      id="format.tiebreaker.position"
                      values={{ position: at + 1 }}
                    />
                  ) : null}
                  <FormattedMessage id={`tiebreaker.${criterion}`} />
                </label>
                {used ? (
                  <>
                    <IconButton
                      label={intl.formatMessage({ id: 'format.tiebreaker.up' })}
                      disabled={at === 0}
                      onClick={() => {
                        swap(-1)
                      }}
                    >
                      <ArrowUp aria-hidden="true" className="size-4" />
                    </IconButton>
                    <IconButton
                      label={intl.formatMessage({ id: 'format.tiebreaker.down' })}
                      disabled={at === stage.tiebreakers.length - 1}
                      onClick={() => {
                        swap(1)
                      }}
                    >
                      <ArrowDown aria-hidden="true" className="size-4" />
                    </IconButton>
                  </>
                ) : null}
              </li>
            )
          })}
        </ol>
      </details>
    </>
  )
}
