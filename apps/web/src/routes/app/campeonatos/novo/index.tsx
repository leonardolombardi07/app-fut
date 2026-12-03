import {
  GameFormat,
  paletteColours,
  teamPalette,
  type PaletteName,
  TeamSize,
  estimate,
  formatTeamSize,
  presetFor,
  presetsInOrder,
  type GroupId,
  type PresetId,
  type Stage,
  isBracketStage,
  mainSlot,
} from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Blocks, Check } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/cn'
import { createChampionship, useGroup, useHomeGroupId, useStanding, useViewer } from '@/lib/data'
import { NotFound } from '../../-shared/not-found'
import { Screen, Section } from '../../-shared/screen'
import { FormatCard } from '../-shared/format-card'
import { adjusted } from '../-shared/new-championship-sheet'
import { FormatCheck, StageBuilder, newStage, useFormatCheck } from '../-shared/stage-builder'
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
  const [teamCount, setTeamCount] = useState(8)
  const [preset, setPreset] = useState<PresetId | 'custom'>('worldCup')
  const [custom, setCustom] = useState<Stage[]>([])
  const [thirdPlace, setThirdPlace] = useState<boolean>()
  const [twoLegs, setTwoLegs] = useState(false)
  const [name, setName] = useState(() =>
    intl.formatMessage(
      { id: 'championship.new.defaultName' },
      { group: group?.name ?? '', year: new Date().getFullYear() },
    ),
  )
  const [format, setFormat] = useState<GameFormat>(group?.format ?? 'society')
  const [playersPerTeam, setPlayersPerTeam] = useState<number>(
    group?.playersPerTeam ?? formatTeamSize.society,
  )
  const [matchMinutes, setMatchMinutes] = useState(40)
  const [restMinutes, setRestMinutes] = useState(0)
  const [teamNames, setTeamNames] = useState<string[]>([])
  const [shirts, setShirts] = useState<PaletteName[]>([])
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

  const teams = Array.from({ length: teamCount }, (_, index) => {
    const entry = teamPalette[index % teamPalette.length] ?? teamPalette[0]
    const shirt = teamPalette.find((option) => option.name === shirts[index]) ?? entry
    const fallback =
      index < teamPalette.length
        ? intl.formatMessage({ id: `colour.${entry.name}` })
        : intl.formatMessage({ id: 'competitions.create.teamName' }, { number: index + 1 })
    const typed = teamNames[index]?.trim() ?? ''
    return {
      name: typed === '' ? fallback : typed,
      shirt: shirt.name,
      colours: paletteColours(shirt),
    }
  })
  const nameError = name.trim().length < 2

  async function create(): Promise<void> {
    if (nameError || !stages || !usable) {
      setShowErrors(true)
      return
    }
    setSaving(true)
    const competitionId = await createChampionship({
      name: name.trim(),
      format,
      groupId,
      ...(group ? { venueId: mainSlot(group).venueId } : {}),
      ...(preset === 'custom' ? {} : { preset }),
      stages,
      playersPerTeam: TeamSize.parse(playersPerTeam),
      matchMinutes,
      restMinutes,
      teams: teams.map((team) => ({ name: team.name, colours: team.colours })),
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
          <Section title={intl.formatMessage({ id: 'championship.new.format' })}>
            <div className="max-w-sm">
              <Stepper
                label={intl.formatMessage({ id: 'competitions.create.teams' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'championship.new.teams.less' })}
                increaseLabel={intl.formatMessage({ id: 'championship.new.teams.more' })}
                min={3}
                max={32}
                value={teamCount}
                testId="championship-teams"
                onValueChange={setTeamCount}
              />
            </div>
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
              <button
                type="button"
                role="radio"
                aria-checked={preset === 'custom'}
                data-testid="preset-custom"
                onClick={() => {
                  setPreset('custom')
                  if (custom.length === 0) {
                    setCustom(
                      stages && stages.length > 0 ? stages : [newStage('league', [], names)],
                    )
                  }
                }}
                className={cn(
                  'flex min-h-32 flex-col gap-2 rounded-2xl border-2 p-4 text-left transition-colors',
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
                <span className="text-sm text-text-muted">
                  <FormattedMessage id="preset.custom.description" />
                </span>
              </button>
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
          </Section>

          <Section title={intl.formatMessage({ id: 'championship.new.details' })}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <TextField
                label={intl.formatMessage({ id: 'competitions.create.name' })}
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
              <Segmented
                label={intl.formatMessage({ id: 'championship.new.gameFormat' })}
                showLabel
                required
                value={format}
                onValueChange={(next) => {
                  setFormat(next)
                  setPlayersPerTeam(formatTeamSize[next])
                }}
                options={GameFormat.options.map((value) => ({
                  value,
                  label: intl.formatMessage({ id: `format.${value}` }),
                }))}
              />
              <Stepper
                label={intl.formatMessage({ id: 'championship.new.playersPerTeam' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
                increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
                min={2}
                max={11}
                value={playersPerTeam}
                onValueChange={setPlayersPerTeam}
              />
              <Stepper
                label={intl.formatMessage({ id: 'championship.new.minutes' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
                increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
                min={5}
                max={180}
                step={5}
                value={matchMinutes}
                onValueChange={setMatchMinutes}
              />
              <Stepper
                label={intl.formatMessage({ id: 'championship.new.rest' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
                increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
                min={0}
                max={240}
                step={10}
                value={restMinutes}
                onValueChange={setRestMinutes}
              />
            </div>
          </Section>

          <Section
            title={intl.formatMessage({ id: 'championship.new.teamsTitle' })}
            action={
              <FieldHelp
                label={intl.formatMessage({ id: 'championship.new.teamsTitle' })}
                help={intl.formatMessage({ id: 'championship.new.teamsHint' })}
              />
            }
          >
            <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {teams.map((team, index) => (
                <li key={index} className="grid grid-cols-3 items-end gap-2">
                  <div className="col-span-2">
                    <TextField
                      label={intl.formatMessage(
                        { id: 'championship.new.teamName' },
                        { number: index + 1 },
                      )}
                      placeholder={team.name}
                      value={teamNames[index] ?? ''}
                      maxLength={24}
                      onChange={(event) => {
                        const next = [...teamNames]
                        next[index] = event.target.value
                        setTeamNames(next)
                      }}
                    />
                  </div>
                  <Combobox
                    label={intl.formatMessage({ id: 'team.colour' })}
                    required
                    value={team.shirt}
                    options={teamPalette.map((option) => ({
                      value: option.name,
                      label: intl.formatMessage({ id: `colour.${option.name}` }),
                    }))}
                    onValueChange={(shirt) => {
                      const next = [...shirts]
                      next[index] = shirt
                      setShirts(next)
                    }}
                  />
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <aside className="flex flex-col gap-3 rounded-2xl border border-border p-4 xl:sticky xl:top-24">
          <h2 className="font-display text-2xl uppercase">
            <FormattedMessage id={`preset.${preset}.name`} />
          </h2>
          {preset === 'custom' ? <FormatCheck check={check} teams={teamCount} /> : null}
          {summary ? (
            <p data-testid="championship-summary">
              <FormattedMessage
                id="championship.new.summary"
                values={{ teams: teamCount, games: summary.games, dates: summary.dates }}
              />
            </p>
          ) : (
            <p className="text-danger">
              <FormattedMessage id="championship.new.misfit" />
            </p>
          )}
          <p className="text-sm text-text-muted">
            <FormattedMessage id="championship.new.later" />
          </p>
          <Button
            fullWidth
            pending={saving}
            disabled={!usable}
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
