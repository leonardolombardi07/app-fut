import { type Competition, type GroupId, type Venue } from '@repo/domain'
import { type MessageKey } from '@repo/i18n'
import { CalendarDays, Flag, Timer, Users, Workflow, type LucideIcon } from 'lucide-react'
import { type ReactNode } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { TextField } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { Section } from '../../../-shared/screen'
import { PlayField, TimingFields, type PlayPick } from '../../-shared/championship-play'
import { DatesField } from '../../-shared/dates-field'
import { PlayersField, TeamsField } from '../../-shared/entrants'
import { PlacesField } from '../../-shared/places-field'
import { fewestTeams, type Draft } from './draft'

/*
 * Five steps, in the order a championship is thought of: what it is and how
 * many teams, who plays, how it is decided, when and where, how a game is
 * played. Each is short enough for a phone without a sheet over it.
 */
export type StepId = 'basico' | 'participantes' | 'formato' | 'quando' | 'regras'

export const stepIds: readonly StepId[] = ['basico', 'participantes', 'formato', 'quando', 'regras']

/** A championship of no group: its creator is the only one in it yet, so nobody to pick. */
export const openStepIds: readonly StepId[] = stepIds.filter((id) => id !== 'participantes')

export const stepById: Record<StepId, { label: MessageKey; icon: LucideIcon }> = {
  basico: { label: 'championship.new.step.basics', icon: Flag },
  participantes: { label: 'championship.new.step.players', icon: Users },
  formato: { label: 'championship.new.step.format', icon: Workflow },
  quando: { label: 'championship.new.step.when', icon: CalendarDays },
  regras: { label: 'championship.new.step.rules', icon: Timer },
}

export type StepProps = {
  draft: Draft
  change: (next: Partial<Draft>) => void
  showError: boolean
}

/** The name, where to start from and how many teams: the least that makes it. */
export function BasicsStep({
  draft,
  change,
  showError,
  sources,
  onStartFrom,
  address,
}: StepProps & {
  /** The latest championships of the group, newest first. */
  sources: readonly Competition[]
  /** Undefined: from nothing. */
  onStartFrom: (source: Competition | undefined) => void
  /** A championship of no group: its address, under the name it is made from. */
  address?: ReactNode
}) {
  const intl = useIntl()
  const nameError = draft.name.trim().length < 2
  const fewTeams = draft.teams.length < fewestTeams
  const chosen = draft.copied?.source.id
  return (
    <div className="flex flex-col gap-6">
      {sources.length === 0 ? null : (
        <fieldset className="flex min-w-0 flex-col">
          <legend className="mb-2 text-sm font-semibold">
            <FormattedMessage id="create.startFrom" />
          </legend>
          <div className="scroll-strip -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 @2xl/screen:mx-0 @2xl/screen:flex-wrap @2xl/screen:px-0">
            {[undefined, ...sources].map((source) => {
              const active = source?.id === chosen
              return (
                <button
                  key={source?.id ?? 'fresh'}
                  type="button"
                  aria-pressed={active}
                  data-testid={source ? 'championship-from-past' : 'championship-from-fresh'}
                  onClick={() => {
                    onStartFrom(source)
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
      <div className="max-w-xl">
        <TextField
          label={intl.formatMessage({ id: 'competitions.create.name' })}
          placeholder={intl.formatMessage({ id: 'competitions.create.namePlaceholder' })}
          required
          value={draft.name}
          maxLength={60}
          data-testid="championship-name"
          {...(showError && nameError
            ? { error: intl.formatMessage({ id: 'competitions.create.error' }) }
            : {})}
          onChange={(event) => {
            change({ name: event.target.value })
          }}
        />
      </div>
      {address}
      <div className="@container">
        <TeamsField
          teams={draft.teams}
          min={fewestTeams}
          onChange={(teams) => {
            change({ teams })
          }}
          {...(showError && fewTeams
            ? {
                error: intl.formatMessage(
                  { id: 'championship.new.fewTeams' },
                  { count: fewestTeams },
                ),
              }
            : {})}
        />
      </div>
    </div>
  )
}

/** Who plays: picked one by one, never the whole group by default. */
export function PlayersStep({ draft, change, groupId }: StepProps & { groupId: GroupId }) {
  return (
    <div className="@container">
      <PlayersField
        groupId={groupId}
        players={draft.players}
        onChange={(players) => {
          change({ players })
        }}
      />
    </div>
  )
}

/** When it starts and ends (asked for: nothing is assumed), and where it is played. */
export function WhenStep({
  draft,
  change,
  showError,
  groupId,
  datesOk,
}: StepProps & { groupId: GroupId | undefined; datesOk: boolean }) {
  const intl = useIntl()
  const empty = draft.dates.startDay === '' || draft.dates.endDay === ''
  return (
    <div className="flex flex-col gap-6">
      <DatesField
        value={draft.dates}
        onChange={(dates) => {
          change({ dates })
        }}
        {...(showError && !datesOk
          ? {
              error: intl.formatMessage({
                id: empty ? 'championship.dates.required' : 'championship.dates.error',
              }),
            }
          : {})}
      />
      <PlacesField
        groupId={groupId}
        value={draft.places}
        onChange={(places) => {
          change({ places })
        }}
      />
    </div>
  )
}

/** How a game is played: the courts say the format and size; how long a game is is asked for. */
export function RulesStep({
  draft,
  change,
  showError,
  play,
  venues,
}: StepProps & { play: PlayPick; venues: readonly Venue[] }) {
  const intl = useIntl()
  return (
    <Section
      title={intl.formatMessage({ id: 'create.championship.rules' })}
      help={intl.formatMessage({ id: 'championship.new.rules.help' })}
    >
      {/* One column: the form keeps a narrow middle column beside the steps and the summary. */}
      <div className="flex max-w-xl flex-col gap-4">
        <div>
          <PlayField
            pick={play}
            venues={venues}
            onChoose={(court) => {
              change({ playCourt: court })
            }}
          />
        </div>
        <TimingFields
          matchMinutes={draft.matchMinutes}
          restMinutes={draft.restMinutes}
          onMatchMinutes={(matchMinutes) => {
            change({ matchMinutes })
          }}
          onRestMinutes={(restMinutes) => {
            change({ restMinutes })
          }}
          {...(showError && draft.matchMinutes === undefined
            ? { error: intl.formatMessage({ id: 'championship.new.minutes.error' }) }
            : {})}
        />
      </div>
    </Section>
  )
}
