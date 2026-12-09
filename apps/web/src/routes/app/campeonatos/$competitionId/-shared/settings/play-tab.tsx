import {
  competitionPlayStarted,
  settingsOf,
  type CompetitionSettings,
  type GameFormat,
  type MatchEvent,
  type TeamSize,
} from '@repo/domain'
import { Link } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { type Championship } from '@/lib/competition/use-championship'
import { changeSettings, updateCompetition } from '@/lib/data'
import { TimingFields } from '../../../-shared/championship-play'
import { FormatIcon } from '../../../../-shared/places/format-icon'

const formats: readonly GameFormat[] = ['society', 'futsal', 'campo']

export const timeZones = [
  'America/Sao_Paulo',
  'America/Bahia',
  'America/Fortaleza',
  'America/Recife',
  'America/Belem',
  'America/Noronha',
  'America/Cuiaba',
  'America/Campo_Grande',
  'America/Manaus',
  'America/Porto_Velho',
  'America/Boa_Vista',
  'America/Rio_Branco',
] as const

/** "America/Campo_Grande" read as "Campo Grande". */
export function zoneName(zone: string): string {
  return zone.replace('America/', '').replaceAll('_', ' ')
}

const noEvents: readonly MatchEvent[] = []

/**
 * How its games are played. Each control applies at once; only a new team
 * size asks first, as it drops every team's kept formations for good.
 */
export function PlayTab({
  championship,
  onLeave,
}: {
  championship: Championship
  /** The stages live in their own area: going there closes the sheet. */
  onLeave: () => void
}) {
  const intl = useIntl()
  const { competition, matches, events } = championship
  const settings = settingsOf(competition)
  /* The API refuses both once a game has a date or was played: the controls say so first. */
  const started = competitionPlayStarted(matches, (match) => events.get(match.id) ?? noEvents)
  /* A size stepped to and not yet agreed: sent only once the question is answered. */
  const [size, setSize] = useState<TeamSize>()
  const asking = size !== undefined && size !== competition.playersPerTeam && !started
  const [sending, setSending] = useState(false)

  function save(after: CompetitionSettings): void {
    void changeSettings({ competitionId: competition.id, before: settings, after })
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex min-w-0 flex-col gap-4" data-testid="championship-settings-play">
        <Segmented
          label={intl.formatMessage({ id: 'championship.settings.format' })}
          showLabel
          required
          disabled={started}
          value={competition.format}
          onValueChange={(format) => {
            /* Sent alone, a format keeps the size (`updateCompetition`). */
            void updateCompetition({ competitionId: competition.id, format })
          }}
          options={formats.map((format) => ({
            value: format,
            label: intl.formatMessage({ id: `format.${format}` }),
            media: <FormatIcon format={format} plain={competition.format === format} />,
          }))}
        />
        <Stepper
          label={intl.formatMessage({ id: 'championship.settings.size' })}
          help={intl.formatMessage({ id: 'championship.settings.size.help' })}
          required
          disabled={started || sending}
          decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
          increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
          min={2}
          max={11}
          value={size ?? competition.playersPerTeam}
          testId="championship-settings-size"
          onValueChange={(next) => {
            setSize(next === competition.playersPerTeam ? undefined : next)
          }}
        />
        {started ? (
          <p className="text-sm text-text-muted" data-testid="championship-settings-locked">
            <FormattedMessage id="championship.settings.locked" />
          </p>
        ) : null}
        {asking ? (
          /* Read before acting: it cannot be undone, so it stays in sight. */
          <section
            className="flex flex-col gap-3 rounded-xl border border-warning p-3 text-sm"
            data-testid="championship-settings-size-ask"
          >
            <p role="alert" className="flex items-start gap-2 font-semibold">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
              <FormattedMessage id="championship.settings.size.ask" values={{ size }} />
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="ghost"
                disabled={sending}
                data-testid="championship-settings-size-keep"
                onClick={() => {
                  setSize(undefined)
                }}
              >
                <FormattedMessage
                  id="championship.settings.size.keep"
                  values={{ size: competition.playersPerTeam }}
                />
              </Button>
              <Button
                variant="danger"
                pending={sending}
                data-testid="championship-settings-size-confirm"
                onClick={() => {
                  setSending(true)
                  void updateCompetition({
                    competitionId: competition.id,
                    playersPerTeam: size,
                  }).then((saved) => {
                    setSending(false)
                    if (saved) setSize(undefined)
                  })
                }}
              >
                <FormattedMessage id="championship.settings.size.confirm" values={{ size }} />
              </Button>
            </div>
          </section>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-4">
        <TimingFields
          matchMinutes={settings.matchMinutes}
          restMinutes={settings.restMinutes}
          onMatchMinutes={(matchMinutes) => {
            save({ ...settings, matchMinutes })
          }}
          onRestMinutes={(restMinutes) => {
            save({ ...settings, restMinutes })
          }}
        />
        <Combobox
          label={intl.formatMessage({ id: 'rules.timeZone' })}
          required
          help={intl.formatMessage({ id: 'rules.timeZone.hint' })}
          value={settings.timeZone}
          options={timeZones.map((zone) => ({ value: zone, label: zoneName(zone) }))}
          onValueChange={(timeZone) => {
            save({ ...settings, timeZone })
          }}
        />
      </div>

      <section className="flex flex-col gap-2" data-testid="championship-settings-stages">
        <div className="flex items-center gap-1">
          <h3 className="text-sm font-semibold">
            <FormattedMessage id="championship.settings.stages" />
          </h3>
          <FieldHelp
            label={intl.formatMessage({ id: 'championship.settings.stages' })}
            help={intl.formatMessage({ id: 'championship.settings.stages.help' })}
          />
        </div>
        <p className="text-sm">
          {intl.formatList(
            competition.stages.map((stage) => stage.name),
            { type: 'unit' },
          )}
        </p>
        <Link
          to="/app/campeonatos/$competitionId/formato"
          params={{ competitionId: competition.id }}
          className="flex min-h-11 items-center self-start font-semibold text-action underline-offset-4 hover:underline"
          data-testid="championship-settings-stages-open"
          onClick={onLeave}
        >
          <FormattedMessage id="championship.settings.stages.open" />
        </Link>
      </section>
    </div>
  )
}
