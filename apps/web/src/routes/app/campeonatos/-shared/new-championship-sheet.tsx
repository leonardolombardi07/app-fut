import {
  GameFormat,
  TeamSize,
  estimate,
  formatTeamSize,
  isBracketStage,
  mainSlot,
  placeList,
  presetFor,
  presetIds,
  presetsInOrder,
  type Competition,
  type Discipline,
  type Group,
  type PresetId,
  type StageNames,
  type Stage,
  type PlayerId,
  type VenueUse,
  competitionPlayers,
  givenName,
} from '@repo/domain'
import { Link, useNavigate } from '@tanstack/react-router'
import { Blocks, Check } from 'lucide-react'
import { useId, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button, buttonClass } from '@/components/ui/button'
import { Drawer, useOpenKey } from '@/components/ui/drawer'
import { FieldHelp, RequiredMark, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import { FormatPreview } from '@/lib/competition/format-preview'
import { useStageNames } from '@/lib/competition/stage-names'
import { createChampionship, useGroupPlay, useMemberships, useNow, useVenues } from '@/lib/data'
import { needlesOf, normalize } from '@/lib/search'
import { type DraftTeam, TeamsField, teamsOfCount } from './entrants'
import { FormatCard } from './format-card'
import { Sheet, WhileOpen } from '@/components/ui/sheet'
import { FormatCheck, useFormatCheck } from './stage-builder'
import { ParticipantsField } from './participants-field'
import { DatesField, defaultDates, parsedDates, todayOf, type DatesDraft } from './dates-field'
import { PlacesField, courtSize, mainCourt } from './places-field'

/** The organizer's two most asked-for changes to any format, applied to its knockouts. */
export function adjusted(
  stages: Stage[],
  options: { thirdPlace: boolean; twoLegs: boolean },
): Stage[] {
  return stages.map((stage) =>
    stage.kind === 'knockout' && stage.rounds === undefined
      ? {
          ...stage,
          thirdPlace: options.thirdPlace,
          tie: options.twoLegs ? { ...stage.tie, legs: 2 } : stage.tie,
        }
      : stage,
  )
}

/**
 * A format from the gallery, sized to the teams, or the very stages of a past
 * championship that was built by hand.
 */
type FormatChoice =
  { kind: 'preset'; preset: PresetId } | { kind: 'copied'; stages: Stage[]; from: string }

/** The championship being set up: its teams and players are picked one by one. */
type Draft = {
  name: string
  teams: DraftTeam[]
  players: PlayerId[]
  choice: FormatChoice
  /** Absent: as the preset has it. */
  thirdPlace: boolean | undefined
  twoLegs: boolean
  format: GameFormat
  /** Absent: as the main court is played, until set by hand. */
  playersPerTeam: number | undefined
  matchMinutes: number
  restMinutes: number
  /** Where it is played, the main place first; each with the courts it uses (none: all). */
  places: VenueUse[]
  /** The first and last day of play. */
  dates: DatesDraft
  /** What only a copy carries: kept as the source had it. */
  copied: { source: Competition; discipline: Discipline; timeZone: string } | undefined
}

const fresh = 'fresh'

/** How many teams a new championship starts with: the number is all it asks. */
const startingTeams = 4

/**
 * The preset a championship can be rebuilt from: only while its stages are
 * still what that preset makes. A format changed afterwards keeps the preset's
 * name on the championship, so then its own stages are what a copy takes.
 */
function presetOf(competition: Competition, names: StageNames): PresetId | undefined {
  const preset = presetIds.find((id) => id === competition.preset)
  if (preset === undefined) return undefined
  const fit = presetFor(preset, competition.teams.length, names)
  if (!fit.fits) return undefined
  const knockouts = competition.stages.filter((stage) => stage.kind === 'knockout')
  const rebuilt = adjusted(fit.stages, {
    thirdPlace: knockouts.some((stage) => stage.thirdPlace),
    twoLegs: knockouts.some((stage) => stage.tie.legs === 2),
  })
  return JSON.stringify(rebuilt) === JSON.stringify(competition.stages) ? preset : undefined
}

/** The fewest teams a championship can start with here. */
const fewest = 3

/**
 * A copy starts with the source's teams and players, every one of them
 * removable: the next edition is usually the same people, but not all.
 */
function draftFrom(
  source: Competition,
  name: string,
  names: StageNames,
  /** Who is in the group now: someone who left does not come back with the copy. */
  members: ReadonlySet<PlayerId>,
  /** The days already typed: a copy is a new edition, never the source's dates. */
  dates: DatesDraft,
): Draft {
  const preset = presetOf(source, names)
  const knockouts = source.stages.filter((stage) => stage.kind === 'knockout')
  return {
    name,
    teams: [...source.teams]
      .sort((a, b) => a.order - b.order)
      .map((team) => ({
        key: team.id,
        name: team.name ?? '',
        colours: team.colours,
      })),
    players: competitionPlayers(source).filter((id) => members.has(id)),
    choice:
      preset === undefined
        ? { kind: 'copied', stages: source.stages, from: source.name }
        : { kind: 'preset', preset },
    thirdPlace: knockouts.length === 0 ? undefined : knockouts.some((stage) => stage.thirdPlace),
    twoLegs: knockouts.some((stage) => stage.tie.legs === 2),
    format: source.format,
    playersPerTeam: source.playersPerTeam,
    matchMinutes: source.matchMinutes,
    restMinutes: source.restMinutes,
    places: placeList({
      main: source.venueId === undefined ? undefined : { venueId: source.venueId },
      uses: source.places ?? [],
    }),
    dates,
    copied: {
      source,
      discipline: source.discipline,
      timeZone: source.timeZone,
    },
  }
}

type Props = {
  group: Group
  /** The group's championships, newest first: what a new one can start from. */
  past: readonly Competition[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function NewChampionshipSheet(props: ComponentProps<typeof NewChampionshipSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <NewChampionshipSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Start a championship with the least that makes one: a name, how many teams
 * and a format from the gallery. Timing, place and rules come with defaults
 * or from a past championship; teams, dates and the format itself are
 * adjusted later, inside the championship. A format built stage by stage
 * still has its own page.
 */
function NewChampionshipSheetContent(props: Props) {
  const key = useOpenKey(props.open)
  return <NewChampionshipDrawer key={key} {...props} />
}

function NewChampionshipDrawer({ group, past, open, onOpenChange }: Props) {
  const intl = useIntl()
  const at = useNow()
  const navigate = useNavigate()
  const formId = useId()
  const names = useStageNames()
  const venues = useVenues()
  /* What the group's usual court is played as: where a new championship starts from. */
  const usual = useGroupPlay(group.id)
  const memberships = useMemberships(group.id)
  const members = new Set(memberships.map((row) => row.playerId))
  const sources = past.slice(0, 4)
  const [chosen, setChosen] = useState(fresh)
  const defaultName = intl.formatMessage(
    { id: 'championship.new.defaultName' },
    { group: group.name, year: new Date(at).getFullYear() },
  )
  const blank: Draft = {
    name: defaultName,
    teams: teamsOfCount([], startingTeams),
    players: [],
    // Fits from three teams, so the first teams added already make a championship.
    choice: { kind: 'preset', preset: 'league' },
    thirdPlace: undefined,
    twoLegs: false,
    format: usual.format,
    playersPerTeam: undefined,
    matchMinutes: 40,
    restMinutes: 0,
    places: [{ venueId: mainSlot(group).venueId, courtIds: [] }],
    dates: defaultDates(todayOf(at)),
    copied: undefined,
  }
  const [draft, setDraft] = useState<Draft>(blank)
  const court = mainCourt(venues, draft.places)
  /* The size follows the main court, while it is of the format played; else the format's own. */
  const followedSize =
    court?.format === draft.format
      ? courtSize(court)
      : draft.format === usual.format
        ? usual.playersPerTeam
        : formatTeamSize[draft.format]
  const playersPerTeam = draft.playersPerTeam ?? followedSize
  const [showErrors, setShowErrors] = useState(false)
  const [saving, setSaving] = useState(false)
  const [choosingFormat, setChoosingFormat] = useState(false)

  function change(next: Partial<Draft>): void {
    setDraft((current) => ({ ...current, ...next }))
  }

  const { choice } = draft
  const teamCount = draft.teams.length
  const fit = choice.kind === 'preset' ? presetFor(choice.preset, teamCount, names) : undefined
  const presetStages = fit?.fits === true ? fit.stages : undefined
  const defaultThird =
    presetStages?.some((stage) => stage.kind === 'knockout' && stage.thirdPlace) ?? false
  const stages =
    choice.kind === 'copied'
      ? choice.stages
      : presetStages &&
        adjusted(presetStages, {
          thirdPlace: draft.thirdPlace ?? defaultThird,
          twoLegs: draft.twoLegs,
        })
  /* A past championship built by hand: its stages can be taken as they are. */
  const handBuilt =
    draft.copied !== undefined && presetOf(draft.copied.source, names) === undefined
      ? draft.copied.source
      : undefined
  const copiedCheck = useFormatCheck(handBuilt?.stages ?? [], teamCount)
  const usable = stages !== undefined && (choice.kind === 'preset' || copiedCheck.ok)
  const summary = usable && stages.length > 0 ? estimate(stages, teamCount) : undefined
  const hasKnockout = choice.kind === 'preset' && Boolean(presetStages?.some(isBracketStage))
  const nameError = draft.name.trim().length < 2
  const fewTeams = teamCount < fewest
  const dates = parsedDates(draft.dates)

  async function submit(): Promise<void> {
    if (nameError || fewTeams || !stages || !usable || dates === undefined) {
      setShowErrors(true)
      return
    }
    const [main] = draft.places
    setSaving(true)
    const competitionId = await createChampionship({
      name: draft.name.trim(),
      format: draft.format,
      groupId: group.id,
      ...(main === undefined
        ? {}
        : {
            venueId: main.venueId,
            /* The main venue's entry is kept only when it narrows its courts. */
            places: draft.places.filter((use) => use !== main || use.courtIds.length > 0),
          }),
      ...(choice.kind === 'preset' ? { preset: choice.preset } : {}),
      stages,
      playersPerTeam: TeamSize.parse(playersPerTeam),
      ...dates,
      matchMinutes: draft.matchMinutes,
      restMinutes: draft.restMinutes,
      ...(draft.copied === undefined
        ? {}
        : { discipline: draft.copied.discipline, timeZone: draft.copied.timeZone }),
      teams: draft.teams.map((team) => {
        /* A team left unnamed is sent without one: it is called by its place, "Time 2". */
        const name = givenName(team.name)
        return {
          ...(name === undefined ? {} : { name }),
          ...(team.colours === undefined ? {} : { colours: team.colours }),
        }
      }),
      players: draft.players,
    })
    setSaving(false)
    if (!competitionId) return
    onOpenChange(false)
    void navigate({ to: '/app/campeonatos/$competitionId', params: { competitionId } })
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={intl.formatMessage({ id: 'competitions.create.title' })}
      help={intl.formatMessage({ id: 'create.championship.description' })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="new-championship-sheet"
      footer={
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <p className="flex-1 text-sm" data-testid="championship-summary" aria-live="polite">
            {fewTeams ? (
              <span className="text-text-muted">
                <FormattedMessage id="championship.new.fewTeams" values={{ count: fewest }} />
              </span>
            ) : summary ? (
              <FormattedMessage
                id="championship.new.summary"
                values={{ teams: teamCount, games: summary.games, dates: summary.dates }}
              />
            ) : (
              <span className="text-danger">
                <FormattedMessage id="championship.new.misfit" />
              </span>
            )}
          </p>
          <Button
            type="submit"
            form={formId}
            pending={saving}
            disabled={!usable || fewTeams}
            className="w-full md:w-auto"
            data-testid="championship-create"
          >
            <FormattedMessage id="championship.new.create" />
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        noValidate
        className="@container flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {sources.length === 0 ? null : (
          <fieldset className="flex min-w-0 flex-col">
            <legend className="mb-2 text-sm font-semibold">
              <FormattedMessage id="create.startFrom" />
            </legend>
            <div className="scroll-strip -mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0">
              {[fresh, ...sources.map((source) => source.id)].map((id) => {
                const source = sources.find((row) => row.id === id)
                const active = id === chosen
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    data-testid={source ? 'championship-from-past' : 'championship-from-fresh'}
                    onClick={() => {
                      setChosen(id)
                      setDraft(
                        source
                          ? draftFrom(source, draft.name, names, members, draft.dates)
                          : { ...blank, name: draft.name, dates: draft.dates },
                      )
                    }}
                    className={cn(
                      'min-h-11 max-w-60 shrink-0 snap-start truncate rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold transition-colors',
                      active ? 'border-text' : 'border-border hover:border-text-muted',
                    )}
                  >
                    {source ? (
                      <FormattedMessage
                        id="create.championship.from"
                        values={{ name: source.name }}
                      />
                    ) : (
                      <FormattedMessage id="create.championship.fresh" />
                    )}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )}

        <TextField
          label={intl.formatMessage({ id: 'competitions.create.name' })}
          required
          value={draft.name}
          maxLength={60}
          data-testid="championship-name"
          {...(showErrors && nameError
            ? { error: intl.formatMessage({ id: 'competitions.create.error' }) }
            : {})}
          onChange={(event) => {
            change({ name: event.target.value })
          }}
        />
        <TeamsField
          teams={draft.teams}
          min={fewest}
          onChange={(next) => {
            change({ teams: next })
          }}
          {...(showErrors && fewTeams
            ? { error: intl.formatMessage({ id: 'championship.new.fewTeams' }, { count: fewest }) }
            : {})}
        />
        <ParticipantsField
          groupId={group.id}
          players={draft.players}
          onChange={(next) => {
            change({ players: next })
          }}
        />
        <div className="grid grid-cols-1 items-start gap-5 @2xl:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            <FormatField
              choice={choice}
              stages={stages}
              teams={teamCount}
              usable={usable}
              onOpen={() => {
                setChoosingFormat(true)
              }}
            />
            {choice.kind === 'copied' && !copiedCheck.ok ? (
              <FormatCheck check={copiedCheck} teams={teamCount} />
            ) : null}
            {hasKnockout ? (
              <div className="-mt-2 flex flex-col">
                <Switch
                  label={intl.formatMessage({ id: 'championship.new.thirdPlace' })}
                  checked={draft.thirdPlace ?? defaultThird}
                  onCheckedChange={(next) => {
                    change({ thirdPlace: next })
                  }}
                />
                <Switch
                  label={intl.formatMessage({ id: 'championship.new.twoLegs' })}
                  help={intl.formatMessage({ id: 'championship.new.twoLegs.hint' })}
                  checked={draft.twoLegs}
                  onCheckedChange={(next) => {
                    change({ twoLegs: next })
                  }}
                />
              </div>
            ) : null}
          </div>
          <PlacesField
            groupId={group.id}
            value={draft.places}
            onChange={(places) => {
              const next = mainCourt(venues, places)
              /* Another main court, another usual game: the rules follow it again. */
              change(
                next?.id === court?.id
                  ? { places }
                  : next === undefined
                    ? { places, playersPerTeam: undefined }
                    : { places, format: next.format, playersPerTeam: undefined },
              )
            }}
          />
          <DatesField
            value={draft.dates}
            onChange={(next) => {
              change({ dates: next })
            }}
            {...(showErrors && dates === undefined
              ? { error: intl.formatMessage({ id: 'championship.dates.error' }) }
              : {})}
          />
        </div>

        <section className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex items-center gap-1">
            <h3 className="text-sm font-semibold">
              <FormattedMessage id="create.championship.rules" />
            </h3>
            <FieldHelp
              label={intl.formatMessage({ id: 'create.championship.rules' })}
              help={intl.formatMessage({ id: 'championship.new.later' })}
            />
          </div>
          <Segmented
            label={intl.formatMessage({ id: 'championship.new.gameFormat' })}
            showLabel
            required
            value={draft.format}
            onValueChange={(next) => {
              change({ format: next, playersPerTeam: undefined })
            }}
            options={GameFormat.options.map((value) => ({
              value,
              label: intl.formatMessage({ id: `format.${value}` }),
            }))}
          />
          <Stepper
            label={intl.formatMessage({ id: 'championship.new.playersPerTeam' })}
            help={
              court?.format !== draft.format || draft.playersPerTeam !== undefined
                ? intl.formatMessage({ id: 'championship.new.playersPerTeam.help' })
                : intl.formatMessage(
                    { id: 'championship.new.playersPerTeam.court' },
                    { court: court.name, size: courtSize(court) },
                  )
            }
            required
            decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
            increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
            min={2}
            max={11}
            value={playersPerTeam}
            testId="championship-size"
            onValueChange={(next) => {
              change({ playersPerTeam: next })
            }}
          />
          <Stepper
            label={intl.formatMessage({ id: 'championship.new.minutes' })}
            required
            decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
            increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
            min={5}
            max={180}
            step={5}
            value={draft.matchMinutes}
            onValueChange={(next) => {
              change({ matchMinutes: next })
            }}
          />
          <Stepper
            label={intl.formatMessage({ id: 'championship.new.rest' })}
            required
            decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
            increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
            min={0}
            max={240}
            step={10}
            value={draft.restMinutes}
            onValueChange={(next) => {
              change({ restMinutes: next })
            }}
          />
        </section>
      </form>
      <FormatPicker
        open={choosingFormat}
        onOpenChange={setChoosingFormat}
        teams={teamCount}
        choice={choice}
        handBuilt={handBuilt}
        handBuiltFits={copiedCheck.ok}
        onChoose={(next) => {
          change({
            choice: next,
            thirdPlace: undefined,
            ...(next.kind === 'preset' && next.preset === 'lightning' ? { matchMinutes: 15 } : {}),
          })
          setChoosingFormat(false)
        }}
      />
    </Sheet>
  )
}

/** The chosen format as a field: its shape, its name and what it means for this many teams. */
function FormatField({
  choice,
  stages,
  teams,
  usable,
  onOpen,
}: {
  choice: FormatChoice
  stages: Stage[] | undefined
  teams: number
  usable: boolean
  onOpen: () => void
}) {
  const labelId = useId()
  const valueId = useId()
  const fit =
    usable && stages !== undefined && stages.length > 0 ? estimate(stages, teams) : undefined
  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-sm font-semibold">
        <FormattedMessage id="championship.new.format" />
        <RequiredMark />
      </span>
      <button
        type="button"
        aria-labelledby={`${labelId} ${valueId}`}
        aria-haspopup="dialog"
        data-testid="championship-format"
        onClick={onOpen}
        className="flex min-h-16 items-center gap-3 rounded-xl border border-border px-3 py-2 text-left hover:border-text-muted"
      >
        {fit && stages !== undefined ? <FormatPreview stages={stages} teams={teams} /> : null}
        <span id={valueId} className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {choice.kind === 'preset' ? (
              <FormattedMessage id={`preset.${choice.preset}.name`} />
            ) : (
              <FormattedMessage id="create.championship.copied" values={{ name: choice.from }} />
            )}
          </span>
          <span className={cn('block text-sm', fit ? 'text-text-muted' : 'text-danger')}>
            {fit ? (
              <FormattedMessage
                id="championship.new.estimate"
                values={{ games: fit.games, dates: fit.dates }}
              />
            ) : (
              <FormattedMessage id="championship.new.misfit" />
            )}
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold">
          <FormattedMessage id="create.championship.format.change" />
        </span>
      </button>
    </div>
  )
}

/**
 * The format gallery, on top of the drawer: every preset sized to the teams,
 * found by typing, and the hand-built format of the championship copied, if
 * any. Building one stage by stage is its own page.
 */
function FormatPicker({
  open,
  onOpenChange,
  teams,
  choice,
  handBuilt,
  handBuiltFits,
  onChoose,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  teams: number
  choice: FormatChoice
  handBuilt: Competition | undefined
  handBuiltFits: boolean
  onChoose: (choice: FormatChoice) => void
}) {
  const intl = useIntl()
  const names = useStageNames()
  const [query, setQuery] = useState('')
  const needles = needlesOf(query)
  const shown = presetsInOrder.filter((id) => {
    const haystack = normalize(
      [
        intl.formatMessage({ id: `preset.${id}.name` }),
        intl.formatMessage({ id: `preset.${id}.description` }),
      ].join(' '),
    )
    return needles.every((needle) => haystack.includes(needle))
  })

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={intl.formatMessage({ id: 'create.championship.format.title' })}
      help={intl.formatMessage({ id: 'create.championship.format.description' }, { teams })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      testId="championship-format-picker"
    >
      <TextField
        label={intl.formatMessage({ id: 'create.championship.format.search' })}
        placeholder={intl.formatMessage({ id: 'create.championship.format.searchPlaceholder' })}
        type="search"
        value={query}
        autoComplete="off"
        onChange={(event) => {
          setQuery(event.target.value)
        }}
        data-testid="championship-format-search"
      />
      <div
        role="radiogroup"
        aria-label={intl.formatMessage({ id: 'championship.new.format' })}
        className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
      >
        {handBuilt === undefined ? null : (
          <div className="relative flex">
            <button
              type="button"
              role="radio"
              aria-checked={choice.kind === 'copied'}
              data-testid="preset-copied"
              onClick={() => {
                onChoose({ kind: 'copied', stages: handBuilt.stages, from: handBuilt.name })
              }}
              className={cn(
                'flex min-h-32 w-full flex-col gap-2 rounded-2xl border-2 p-4 pr-12 text-left transition-colors',
                choice.kind === 'copied' ? 'border-text' : 'border-border hover:border-text-muted',
              )}
            >
              <span className="flex items-center gap-3">
                {handBuiltFits ? <FormatPreview stages={handBuilt.stages} teams={teams} /> : null}
                <span className="min-w-0 flex-1 font-semibold">
                  <FormattedMessage
                    id="create.championship.copied"
                    values={{ name: handBuilt.name }}
                  />
                </span>
                {choice.kind === 'copied' ? (
                  <Check aria-hidden="true" className="size-5 shrink-0" />
                ) : null}
              </span>
            </button>
            <span className="absolute top-3 right-3 inline-flex size-8 items-center justify-center">
              <FieldHelp
                label={intl.formatMessage(
                  { id: 'create.championship.copied' },
                  { name: handBuilt.name },
                )}
                help={intl.formatMessage({ id: 'create.championship.copied.description' })}
              />
            </span>
          </div>
        )}
        {shown.map((id) => (
          <FormatCard
            key={id}
            preset={id}
            fit={presetFor(id, teams, names)}
            teams={teams}
            selected={choice.kind === 'preset' && choice.preset === id}
            onSelect={() => {
              onChoose({ kind: 'preset', preset: id })
            }}
          />
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="create.championship.format.none" />
        </p>
      ) : null}
      <Link
        to="/app/campeonatos/novo"
        data-testid="championship-custom"
        className={cn(buttonClass({ variant: 'secondary' }), 'self-start whitespace-normal')}
      >
        <Blocks aria-hidden="true" className="size-4 shrink-0" />
        <FormattedMessage id="create.championship.custom" />
      </Link>
    </Drawer>
  )
}
