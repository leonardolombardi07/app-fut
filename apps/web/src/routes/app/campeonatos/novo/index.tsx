import {
  estimate,
  presetFor,
  presetsInOrder,
  type CourtId,
  type GroupId,
  type PlayerId,
  type PresetId,
  type Stage,
  type VenueUse,
  isBracketStage,
  mainSlot,
  givenName,
  playsInUse,
} from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Blocks, Check } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import {
  createChampionship,
  useNow,
  useGroup,
  useGroupPlay,
  useHomeGroupId,
  useStanding,
  useVenues,
  useViewer,
} from '@/lib/data'
import { NotFound } from '../../-shared/not-found'
import { Screen, Section } from '../../-shared/screen'
import { FormatCard } from '../-shared/format-card'
import { type DraftTeam, TeamsField, teamsOfCount } from '../-shared/entrants'
import { ParticipantsField } from '../-shared/participants-field'
import {
  DatesField,
  defaultDates,
  parsedDates,
  todayOf,
  type DatesDraft,
} from '../-shared/dates-field'
import { PlacesField } from '../-shared/places-field'
import { adjusted } from '../-shared/new-championship-sheet'
import {
  FormatDisclosure,
  FormatStatus,
  StageBuilder,
  newStage,
  useFormatCheck,
} from '../-shared/stage-builder'
import { PlayField, TimingFields, pickPlay, pickedFacts } from '../-shared/championship-play'
import { ChampionshipSummary, type Missing } from '../-shared/championship-summary'
import { useStageNames } from '@/lib/competition/stage-names'
import { pageHead } from '@/lib/head'

export const Route = createFileRoute('/app/campeonatos/novo/')({
  head: () => pageHead({ title: 'meta.competition.create.title' }),
  component: NewChampionshipScreen,
})

function NewChampionshipScreen() {
  const viewer = useViewer()
  const groupId = useHomeGroupId(viewer.playerId)
  return groupId === undefined ? <NotFound /> : <Organizers groupId={groupId} />
}

/* A group's championships are created by its organizers. */
function Organizers({ groupId }: { groupId: GroupId }) {
  const viewer = useViewer()
  const { standing } = useStanding(groupId, viewer.playerId)
  return standing === 'admin' ? <NewChampionship groupId={groupId} /> : <NotFound />
}

function NewChampionship({ groupId }: { groupId: GroupId }) {
  const intl = useIntl()
  const navigate = useNavigate()
  const group = useGroup(groupId)
  const names = useStageNames()
  const venues = useVenues()
  /* What the group's usual court is played as: where a new championship starts from. */
  const usual = useGroupPlay(groupId)
  const [draftTeams, setDraftTeams] = useState<DraftTeam[]>(() => teamsOfCount([], 4))
  const [players, setPlayers] = useState<PlayerId[]>([])
  const teamCount = draftTeams.length
  const fewTeams = teamCount < 3
  const [preset, setPreset] = useState<PresetId | 'custom'>('league')
  const [custom, setCustom] = useState<Stage[]>([])
  const [thirdPlace, setThirdPlace] = useState<boolean>()
  const [twoLegs, setTwoLegs] = useState(false)
  // No name is made up: the organizer gives one, guided by the placeholder (C16.6).
  const [name, setName] = useState('')
  const nameField = useRef<HTMLInputElement>(null)
  /* Whether the format built by hand is unfolded (C16.7): it is, right after it is chosen. */
  const [customOpen, setCustomOpen] = useState(true)
  const [places, setPlaces] = useState<VenueUse[]>(() =>
    group ? [{ venueId: mainSlot(group).venueId, courtIds: [] }] : [],
  )
  /** A court to follow when the courts picked are played differently (C16.8). */
  const [playCourt, setPlayCourt] = useState<CourtId>()
  const play = pickPlay(playsInUse(places, venues), playCourt, usual)
  const at = useNow()
  const [dates, setDates] = useState<DatesDraft>(() => defaultDates(todayOf(at)))
  const parsed = parsedDates(dates)
  const [matchMinutes, setMatchMinutes] = useState(40)
  const [restMinutes, setRestMinutes] = useState(0)
  const [saving, setSaving] = useState(false)
  const [showErrors, setShowErrors] = useState(false)

  const fit = preset === 'custom' ? undefined : presetFor(preset, teamCount, names)
  const hasKnockout = fit?.fits === true && fit.stages.some(isBracketStage)
  const defaultThird =
    fit?.fits === true && fit.stages.some((stage) => stage.kind === 'knockout' && stage.thirdPlace)
  const stages =
    preset === 'custom'
      ? custom
      : fit?.fits
        ? adjusted(fit.stages, { thirdPlace: thirdPlace ?? defaultThird, twoLegs })
        : undefined
  const check = useFormatCheck(stages ?? [], teamCount)
  const usable = stages !== undefined && (preset !== 'custom' || check.ok)
  const summary = stages && stages.length > 0 ? estimate(stages, teamCount) : undefined

  const nameError = name.trim().length < 2
  const missing: Missing[] = []
  if (nameError) missing.push('name')
  if (fewTeams) missing.push('teams')
  if (!usable) missing.push('format')
  if (parsed === undefined) missing.push('dates')
  const formatName = intl.formatMessage({ id: `preset.${preset}.name` })

  async function create(): Promise<void> {
    if (nameError || fewTeams || !stages || !usable || parsed === undefined) {
      setShowErrors(true)
      if (nameError) nameField.current?.focus()
      return
    }
    const [main] = places
    setSaving(true)
    const competitionId = await createChampionship({
      name: name.trim(),
      ...pickedFacts(play),
      groupId,
      ...(main === undefined
        ? {}
        : {
            venueId: main.venueId,
            /* The main venue's entry is kept only when it narrows its courts. */
            places: places.filter((use) => use !== main || use.courtIds.length > 0),
          }),
      ...(preset === 'custom' ? {} : { preset }),
      stages,
      ...parsed,
      matchMinutes,
      restMinutes,
      teams: draftTeams.map((team) => {
        /* A team left unnamed is sent without one: it is called by its place. */
        const name = givenName(team.name)
        return {
          ...(name === undefined ? {} : { name }),
          ...(team.colours === undefined ? {} : { colours: team.colours }),
        }
      }),
      players,
    })
    setSaving(false)
    if (competitionId) {
      void navigate({ to: '/app/campeonatos/$competitionId', params: { competitionId } })
    }
  }

  return (
    <Screen
      group={group}
      title={intl.formatMessage({ id: 'competitions.create.title' })}
      back={{ to: '/app/grupo/$groupId/campeonatos', params: { groupId } }}
    >
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
          {/* First: the one thing that has no default (C16.6). */}
          <div className="max-w-xl">
            <TextField
              ref={nameField}
              label={intl.formatMessage({ id: 'competitions.create.name' })}
              placeholder={intl.formatMessage({ id: 'competitions.create.namePlaceholder' })}
              required
              value={name}
              maxLength={60}
              data-testid="championship-name"
              {...(showErrors && nameError
                ? { error: intl.formatMessage({ id: 'competitions.create.error' }) }
                : {})}
              onChange={(event) => {
                setName(event.target.value)
              }}
            />
          </div>
          <Section
            title={intl.formatMessage({ id: 'championship.new.teamsTitle' })}
            help={intl.formatMessage({ id: 'championship.new.teamsHint' })}
          >
            {/* Laid out by the width the section gets: the summary column takes a third from xl. */}
            <div className="grid grid-cols-1 items-start gap-6 @3xl/screen:grid-cols-2">
              <div className="@container min-w-0">
                <TeamsField
                  teams={draftTeams}
                  min={3}
                  onChange={setDraftTeams}
                  {...(showErrors && fewTeams
                    ? {
                        error: intl.formatMessage(
                          { id: 'championship.new.fewTeams' },
                          { count: 3 },
                        ),
                      }
                    : {})}
                />
              </div>
              <ParticipantsField groupId={groupId} players={players} onChange={setPlayers} />
            </div>
          </Section>

          <FormatSection
            custom={preset === 'custom'}
            title={intl.formatMessage({ id: 'championship.new.format' })}
            name={formatName}
            stages={custom}
            check={check}
            teams={teamCount}
            open={customOpen}
            onOpenChange={setCustomOpen}
          >
            <div
              role="radiogroup"
              aria-label={intl.formatMessage({ id: 'championship.new.format' })}
              className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3"
            >
              {presetsInOrder.map((id) => (
                <FormatCard
                  key={id}
                  preset={id}
                  fit={presetFor(id, teamCount, names)}
                  teams={teamCount}
                  selected={id === preset}
                  onSelect={() => {
                    setPreset(id)
                    setThirdPlace(undefined)
                    if (id === 'lightning') setMatchMinutes(15)
                  }}
                />
              ))}
              <div className="relative flex">
                <button
                  type="button"
                  role="radio"
                  aria-checked={preset === 'custom'}
                  data-testid="preset-custom"
                  onClick={() => {
                    setPreset('custom')
                    setCustomOpen(true)
                    if (custom.length === 0) {
                      setCustom(
                        stages && stages.length > 0 ? stages : [newStage('league', [], names)],
                      )
                    }
                  }}
                  className={cn(
                    'flex min-h-32 w-full flex-col gap-2 rounded-2xl border-2 p-4 pr-12 text-left transition-colors',
                    preset === 'custom' ? 'border-text' : 'border-border hover:border-text-muted',
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Blocks aria-hidden="true" className="size-5" />
                    <span className="min-w-0 flex-1 font-semibold">
                      <FormattedMessage id="preset.custom.name" />
                    </span>
                    {preset === 'custom' ? <Check aria-hidden="true" className="size-5" /> : null}
                  </span>
                </button>
                <span className="absolute top-3 right-3 inline-flex size-8 items-center justify-center">
                  <FieldHelp
                    label={intl.formatMessage({ id: 'preset.custom.name' })}
                    help={intl.formatMessage({ id: 'preset.custom.description' })}
                  />
                </span>
              </div>
            </div>
            {preset === 'custom' ? (
              <StageBuilder stages={custom} teams={teamCount} names={names} onChange={setCustom} />
            ) : null}
            {hasKnockout ? (
              <div className="flex max-w-xl flex-col">
                <Switch
                  label={intl.formatMessage({ id: 'championship.new.thirdPlace' })}
                  checked={thirdPlace ?? defaultThird}
                  onCheckedChange={setThirdPlace}
                />
                <Switch
                  label={intl.formatMessage({ id: 'championship.new.twoLegs' })}
                  help={intl.formatMessage({ id: 'championship.new.twoLegs.hint' })}
                  checked={twoLegs}
                  onCheckedChange={setTwoLegs}
                />
              </div>
            ) : null}
          </FormatSection>

          <Section
            title={intl.formatMessage({ id: 'championship.new.details' })}
            help={intl.formatMessage({ id: 'championship.new.later' })}
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <PlacesField groupId={groupId} value={places} onChange={setPlaces} />
              </div>
              <div className="md:col-span-2">
                <DatesField
                  value={dates}
                  onChange={setDates}
                  {...(showErrors && parsed === undefined
                    ? { error: intl.formatMessage({ id: 'championship.dates.error' }) }
                    : {})}
                />
              </div>
              <div className="md:col-span-2">
                <PlayField pick={play} venues={venues} onChoose={setPlayCourt} />
              </div>
              <TimingFields
                matchMinutes={matchMinutes}
                restMinutes={restMinutes}
                onMatchMinutes={setMatchMinutes}
                onRestMinutes={setRestMinutes}
              />
            </div>
          </Section>
        </div>

        {/*
         * Below xl the summary comes after the form: it floats at the bottom,
         * over the bar, so "Criar campeonato" is always in reach.
         */}
        <aside className="z-10 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 max-xl:sticky max-xl:bottom-over-nav max-xl:shadow-lg xl:sticky xl:top-24">
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 font-display text-2xl uppercase">{formatName}</h2>
            {preset === 'custom' ? <FormatStatus check={check} teams={teamCount} /> : null}
          </div>
          <ChampionshipSummary
            name={name}
            formatName={formatName}
            stages={usable ? stages : undefined}
            estimate={summary}
            teams={teamCount}
            players={players.length}
            places={places}
            venues={venues}
            play={play}
            dates={parsed}
            matchMinutes={matchMinutes}
            restMinutes={restMinutes}
            missing={missing}
            foldBelow="xl"
          />
          {/* Never disabled: a press shows what is missing, at the field that needs it. */}
          <Button
            fullWidth
            pending={saving}
            data-testid="championship-create"
            onClick={() => {
              void create()
            }}
          >
            <FormattedMessage id="championship.new.create" />
          </Button>
        </aside>
      </div>
    </Screen>
  )
}

/**
 * The format's section. With a preset it is a plain section; with a format
 * built by hand it folds (C16.7), its title then carrying the stages in order.
 */
function FormatSection({
  custom,
  title,
  name,
  stages,
  check,
  teams,
  open,
  onOpenChange,
  children,
}: {
  custom: boolean
  title: string
  name: string
  stages: readonly Stage[]
  check: ReturnType<typeof useFormatCheck>
  teams: number
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  const intl = useIntl()
  if (!custom) return <Section title={title}>{children}</Section>
  return (
    <FormatDisclosure
      title={title}
      name={name}
      stages={stages}
      check={check}
      teams={teams}
      help={intl.formatMessage({ id: 'builder.hint' })}
      open={open}
      onOpenChange={onOpenChange}
    >
      {children}
    </FormatDisclosure>
  )
}
