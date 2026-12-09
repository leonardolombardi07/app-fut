import {
  estimate,
  isBracketStage,
  presetFor,
  presetsInOrder,
  type Competition,
  type Stage,
  type StageNames,
} from '@repo/domain'
import { Blocks, Check, ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import { FormatPreview } from '@/lib/competition/format-preview'
import { needlesOf, normalize } from '@/lib/search'
import { FormatCard } from '../../-shared/format-card'
import {
  FormatCheck,
  FormatStatus,
  StageBuilder,
  StageChain,
  newStage,
  type useFormatCheck,
} from '../../-shared/stage-builder'
import { type Draft, type FormatChoice } from './draft'

type Check = ReturnType<typeof useFormatCheck>

/**
 * Pick one format; then the others fold away behind "Trocar formato", and
 * what belongs to the one picked (its switches, its stages built by hand)
 * sits inside its block, so it reads as part of it.
 */
export function FormatStep({
  draft,
  change,
  teams,
  names,
  stages,
  check,
  formatName,
  showError,
  handBuilt,
}: {
  draft: Draft
  change: (next: Partial<Draft>) => void
  teams: number
  names: StageNames
  /** What is picked, as it would be created; absent when it does not fit. */
  stages: Stage[] | undefined
  /** The test of a format not made by a preset (built by hand, or copied). */
  check: Check
  formatName: string | undefined
  showError: boolean
  /** A past championship whose stages were built by hand: they can be taken as they are. */
  handBuilt: Competition | undefined
}) {
  const intl = useIntl()
  const galleryId = useId()
  const { choice } = draft
  /* The gallery shows until a format is picked, and again on "Trocar formato". */
  const [choosing, setChoosing] = useState(false)
  const open = choice === undefined || choosing

  function choose(next: FormatChoice): void {
    setChoosing(false)
    if (next.kind === 'custom' && draft.custom.length === 0) {
      /* A format built by hand starts from the one in sight, else from a league. */
      change({
        choice: next,
        thirdPlace: undefined,
        custom:
          stages !== undefined && stages.length > 0
            ? stages
            : [newStage('league', [], names, teams)],
      })
      return
    }
    change({ choice: next, thirdPlace: undefined })
  }

  return (
    <div className="flex flex-col gap-4">
      {choice === undefined || formatName === undefined ? null : (
        <Picked
          choice={choice}
          draft={draft}
          change={change}
          teams={teams}
          names={names}
          stages={stages}
          check={check}
          formatName={formatName}
          galleryId={galleryId}
          choosing={choosing}
          onChoosing={setChoosing}
        />
      )}
      {open ? (
        <Gallery
          id={galleryId}
          choice={choice}
          teams={teams}
          names={names}
          handBuilt={handBuilt}
          error={
            showError && choice === undefined
              ? intl.formatMessage({ id: 'championship.new.format.required' })
              : undefined
          }
          onChoose={choose}
        />
      ) : null}
    </div>
  )
}

/** The format picked, with every input that belongs to it inside its own block. */
function Picked({
  choice,
  draft,
  change,
  teams,
  names,
  stages,
  check,
  formatName,
  galleryId,
  choosing,
  onChoosing,
}: {
  choice: FormatChoice
  draft: Draft
  change: (next: Partial<Draft>) => void
  teams: number
  names: StageNames
  stages: Stage[] | undefined
  check: Check
  formatName: string
  galleryId: string
  choosing: boolean
  onChoosing: (choosing: boolean) => void
}) {
  const intl = useIntl()
  const fit =
    stages !== undefined && stages.length > 0 && (choice.kind === 'preset' || check.ok)
      ? estimate(stages, teams)
      : undefined
  const presetStages = choice.kind === 'preset' ? presetFor(choice.preset, teams, names) : undefined
  const fitting = presetStages?.fits === true ? presetStages.stages : undefined
  const hasKnockout = Boolean(fitting?.some(isBracketStage))
  const defaultThird =
    fitting?.some((stage) => stage.kind === 'knockout' && stage.thirdPlace) ?? false

  return (
    <section
      aria-label={intl.formatMessage({ id: 'championship.new.format' })}
      className="flex flex-col gap-4 rounded-2xl border-2 border-text p-4"
      data-testid="championship-format-picked"
    >
      <div className="flex flex-wrap items-start gap-3">
        {fit !== undefined && stages !== undefined ? (
          <FormatPreview stages={stages} teams={teams} />
        ) : null}
        {/* Wide enough to read on a phone: "Trocar formato" then takes the next row. */}
        <div className="flex min-w-40 flex-1 flex-col">
          <span className="flex items-center gap-2">
            <h2 className="min-w-0 font-semibold">{formatName}</h2>
            {choice.kind === 'preset' ? (
              <FieldHelp
                label={formatName}
                help={intl.formatMessage({ id: `preset.${choice.preset}.description` })}
              />
            ) : choice.kind === 'custom' ? (
              <FieldHelp label={formatName} help={intl.formatMessage({ id: 'builder.hint' })} />
            ) : (
              <FieldHelp
                label={formatName}
                help={intl.formatMessage({ id: 'create.championship.copied.description' })}
              />
            )}
            {choice.kind === 'preset' ? null : <FormatStatus check={check} teams={teams} />}
          </span>
          {choice.kind === 'copied' && stages !== undefined && stages.length > 1 ? (
            <StageChain stages={stages} className="flex text-sm text-text-muted" />
          ) : null}
          {/* Holds its line while a format is re-tested, so nothing under it jumps. */}
          <span className={cn('min-h-5 text-sm', fit ? 'text-text-muted' : 'text-danger')}>
            {fit ? (
              <FormattedMessage
                id="championship.new.estimate"
                values={{ games: fit.games, dates: fit.dates }}
              />
            ) : choice.kind === 'preset' ? (
              <FormattedMessage id="championship.new.misfit" />
            ) : null}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="pointer-coarse:min-h-11"
          aria-expanded={choosing}
          aria-controls={galleryId}
          data-testid="championship-format-change"
          onClick={() => {
            onChoosing(!choosing)
          }}
        >
          <FormattedMessage id="create.championship.format.change" />
          <ChevronDown
            aria-hidden="true"
            className={cn('size-4 transition-transform', choosing && 'rotate-180')}
          />
        </Button>
      </div>

      {hasKnockout ? (
        <div className="flex max-w-xl flex-col border-t border-border pt-2">
          <Switch
            label={intl.formatMessage({ id: 'championship.new.thirdPlace' })}
            checked={draft.thirdPlace ?? defaultThird}
            onCheckedChange={(thirdPlace) => {
              change({ thirdPlace })
            }}
          />
          <Switch
            label={intl.formatMessage({ id: 'championship.new.twoLegs' })}
            help={intl.formatMessage({ id: 'championship.new.twoLegs.hint' })}
            checked={draft.twoLegs}
            onCheckedChange={(twoLegs) => {
              change({ twoLegs })
            }}
          />
        </div>
      ) : null}

      {choice.kind === 'custom' ? (
        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <StageBuilder
            stages={draft.custom}
            teams={teams}
            names={names}
            onChange={(custom) => {
              change({ custom })
            }}
          />
          <FormatCheck check={check} teams={teams} />
        </div>
      ) : null}
    </section>
  )
}

/** Every format, searchable; one that does not fit these teams says why and cannot be picked. */
function Gallery({
  id,
  choice,
  teams,
  names,
  handBuilt,
  error,
  onChoose,
}: {
  id: string
  choice: FormatChoice | undefined
  teams: number
  names: StageNames
  handBuilt: Competition | undefined
  error: string | undefined
  onChoose: (choice: FormatChoice) => void
}) {
  const intl = useIntl()
  const [query, setQuery] = useState('')
  const needles = needlesOf(query)
  function matches(...texts: string[]): boolean {
    const haystack = normalize(texts.join(' '))
    return needles.every((needle) => haystack.includes(needle))
  }
  const shown = presetsInOrder.filter((preset) =>
    matches(
      intl.formatMessage({ id: `preset.${preset}.name` }),
      intl.formatMessage({ id: `preset.${preset}.description` }),
    ),
  )
  const customName = intl.formatMessage({ id: 'preset.custom.name' })
  const customShown = matches(customName, intl.formatMessage({ id: 'preset.custom.description' }))
  const copiedName =
    handBuilt === undefined
      ? undefined
      : intl.formatMessage({ id: 'create.championship.copied' }, { name: handBuilt.name })
  const copiedShown = copiedName !== undefined && matches(copiedName)
  const none = shown.length === 0 && !customShown && !copiedShown
  const card =
    'flex min-h-32 w-full flex-col gap-2 rounded-2xl border-2 p-4 pr-12 text-left transition-colors'

  return (
    <div
      id={id}
      className="@container flex flex-col gap-3"
      data-testid="championship-format-gallery"
    >
      <div className="flex flex-col gap-1">
        <p className="text-sm text-text-muted">
          <FormattedMessage id="create.championship.format.description" values={{ teams }} />
        </p>
        <div className="max-w-xl">
          <TextField
            label={intl.formatMessage({ id: 'create.championship.format.search' })}
            placeholder={intl.formatMessage({
              id: 'create.championship.format.searchPlaceholder',
            })}
            type="search"
            value={query}
            autoComplete="off"
            onChange={(event) => {
              setQuery(event.target.value)
            }}
            data-testid="championship-format-search"
          />
        </div>
      </div>
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div
        role="radiogroup"
        aria-label={intl.formatMessage({ id: 'championship.new.format' })}
        className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @5xl:grid-cols-3"
      >
        {handBuilt === undefined || !copiedShown ? null : (
          <div className="relative flex">
            <button
              type="button"
              role="radio"
              aria-checked={choice?.kind === 'copied'}
              data-testid="preset-copied"
              onClick={() => {
                onChoose({ kind: 'copied', stages: handBuilt.stages, from: handBuilt.name })
              }}
              className={cn(
                card,
                choice?.kind === 'copied' ? 'border-text' : 'border-border hover:border-text-muted',
              )}
            >
              <span className="flex items-center gap-3">
                <span className="min-w-0 flex-1 font-semibold">{copiedName}</span>
                {choice?.kind === 'copied' ? (
                  <Check aria-hidden="true" className="size-5 shrink-0" />
                ) : null}
              </span>
              <StageChain stages={handBuilt.stages} className="flex text-sm text-text-muted" />
            </button>
            <span className="absolute top-3 right-3 inline-flex size-8 items-center justify-center">
              <FieldHelp
                label={copiedName}
                help={intl.formatMessage({ id: 'create.championship.copied.description' })}
              />
            </span>
          </div>
        )}
        {shown.map((preset) => (
          <FormatCard
            key={preset}
            preset={preset}
            fit={presetFor(preset, teams, names)}
            teams={teams}
            selected={choice?.kind === 'preset' && choice.preset === preset}
            onSelect={() => {
              onChoose({ kind: 'preset', preset })
            }}
          />
        ))}
        {customShown ? (
          <div className="relative flex">
            <button
              type="button"
              role="radio"
              aria-checked={choice?.kind === 'custom'}
              data-testid="preset-custom"
              onClick={() => {
                onChoose({ kind: 'custom' })
              }}
              className={cn(
                card,
                choice?.kind === 'custom' ? 'border-text' : 'border-border hover:border-text-muted',
              )}
            >
              <span className="flex items-center gap-3">
                <Blocks aria-hidden="true" className="size-5" />
                <span className="min-w-0 flex-1 font-semibold">{customName}</span>
                {choice?.kind === 'custom' ? <Check aria-hidden="true" className="size-5" /> : null}
              </span>
              <span className="mt-auto text-sm text-text-muted">
                <FormattedMessage id="create.championship.custom" />
              </span>
            </button>
            <span className="absolute top-3 right-3 inline-flex size-8 items-center justify-center">
              <FieldHelp
                label={customName}
                help={intl.formatMessage({ id: 'preset.custom.description' })}
              />
            </span>
          </div>
        ) : null}
      </div>
      {none ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="create.championship.format.none" />
        </p>
      ) : null}
    </div>
  )
}
