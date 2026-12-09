import {
  type CourtId,
  type CourtPlay,
  type GameFormat,
  type Play,
  type TeamSize,
  type Venue,
} from '@repo/domain'
import { useId } from 'react'
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl'
import { FieldHelp } from '@/components/ui/field'
import { Stepper } from '@/components/ui/stepper'
import { cn } from '@/lib/cn'
import { FormatIcon } from '../../-shared/places/format-icon'

/*
 * The format and how many a side are facts of the courts it uses (`play.ts`),
 * never a free choice. The championship stores both when created, so its
 * games keep their size when a court is edited later.
 */

export type PlayPick =
  /** `options` holds more than one when the courts differ. */
  | { kind: 'courts'; play: CourtPlay; options: readonly CourtPlay[] }
  /** No court in use: as the group's usual court is played. */
  | { kind: 'usual'; play: Play }

/**
 * The one holding the court the organizer chose, else the first in use (the
 * main place's). A choice no longer among the courts picked is ignored.
 */
export function pickPlay(
  options: readonly CourtPlay[],
  chosen: CourtId | undefined,
  usual: Play,
): PlayPick {
  const [first] = options
  if (first === undefined) return { kind: 'usual', play: usual }
  const play =
    options.find((option) => option.courts.some((row) => row.court.id === chosen)) ?? first
  return { kind: 'courts', play, options }
}

export function pickedFacts(pick: PlayPick): { format: GameFormat; playersPerTeam: TeamSize } {
  return { format: pick.play.format, playersPerTeam: pick.play.playersPerTeam }
}

/** A court that plays as a past championship did: what a copy starts following. */
export function courtPlayedAs(
  options: readonly CourtPlay[],
  facts: { format: GameFormat; playersPerTeam: number },
): CourtId | undefined {
  return options.find(
    (option) => option.format === facts.format && option.playersPerTeam === facts.playersPerTeam,
  )?.courts[0]?.court.id
}

export function playText(intl: IntlShape, play: Pick<Play, 'format' | 'playersPerTeam'>): string {
  return intl.formatMessage(
    { id: 'championship.new.play.fact' },
    {
      format: intl.formatMessage({ id: `format.${play.format}` }),
      size: play.playersPerTeam,
    },
  )
}

export function courtsText(
  intl: IntlShape,
  venues: readonly Venue[],
  courts: CourtPlay['courts'],
): string {
  return intl.formatList(
    courts.map((row) =>
      intl.formatMessage(
        { id: 'championship.new.play.court' },
        {
          court: row.court.name,
          venue: venues.find((venue) => venue.id === row.venueId)?.name ?? '',
        },
      ),
    ),
    { type: 'conjunction' },
  )
}

/** When the courts picked are played differently, the organizer says which one to follow. */
export function PlayField({
  pick,
  venues,
  onChoose,
}: {
  pick: PlayPick
  venues: readonly Venue[]
  onChoose: (court: CourtId) => void
}) {
  const intl = useIntl()
  const labelId = useId()
  const label = intl.formatMessage({ id: 'championship.new.play' })
  const differ = pick.kind === 'courts' && pick.options.length > 1
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-testid="championship-play">
      <div className="flex items-center gap-1">
        <span id={labelId} className="text-sm font-semibold">
          {label}
        </span>
        <FieldHelp label={label} help={intl.formatMessage({ id: 'championship.new.play.help' })} />
      </div>
      {pick.kind === 'usual' ? (
        <div className="flex flex-col rounded-xl border border-border px-3 py-2">
          <span className="flex items-center gap-1.5 font-semibold">
            <FormatIcon format={pick.play.format} />
            {playText(intl, pick.play)}
          </span>
          <span className="text-sm text-text-muted">
            {pick.play.court === undefined ? (
              <FormattedMessage id="championship.new.play.fallback" />
            ) : (
              <FormattedMessage
                id="championship.new.play.usual"
                values={{ court: pick.play.court.name }}
              />
            )}
          </span>
        </div>
      ) : differ ? (
        <>
          {/* Read before choosing: the courts picked disagree, and the choice is the organizer's. */}
          <p className="text-sm text-text-muted">
            <FormattedMessage id="championship.new.play.differ" />
          </p>
          <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-2">
            {pick.options.map((option) => {
              const first = option.courts[0]
              if (first === undefined) return null
              const active = option === pick.play
              return (
                <label
                  key={`${option.format}-${String(option.playersPerTeam)}`}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 px-3 py-2',
                    active ? 'border-text' : 'border-border hover:border-text-muted',
                  )}
                >
                  <input
                    type="radio"
                    name={labelId}
                    checked={active}
                    className="mt-1 size-4 shrink-0 accent-action"
                    data-testid={`championship-play-${option.format}-${String(option.playersPerTeam)}`}
                    onChange={() => {
                      onChoose(first.court.id)
                    }}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <FormatIcon format={option.format} />
                      {playText(intl, option)}
                    </span>
                    <span className="text-sm text-text-muted">
                      {courtsText(intl, venues, option.courts)}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        </>
      ) : (
        <div className="flex flex-col rounded-xl border border-border px-3 py-2">
          <span className="flex items-center gap-1.5 font-semibold">
            <FormatIcon format={pick.play.format} />
            {playText(intl, pick.play)}
          </span>
          <span className="text-sm text-text-muted">
            <FormattedMessage
              id="championship.new.play.from"
              values={{ courts: courtsText(intl, venues, pick.play.courts) }}
            />
          </span>
        </div>
      )}
    </div>
  )
}

export function TimingFields({
  matchMinutes,
  restMinutes,
  onMatchMinutes,
  onRestMinutes,
  error,
}: {
  /** Absent: not given yet (a new championship assumes no length). */
  matchMinutes: number | undefined
  restMinutes: number
  onMatchMinutes: (minutes: number) => void
  onRestMinutes: (minutes: number) => void
  /** Under the match length, once creating without it was tried. */
  error?: string | undefined
}) {
  const intl = useIntl()
  return (
    <>
      <div className="flex flex-col">
        <Stepper
          label={intl.formatMessage({ id: 'championship.new.minutes' })}
          help={intl.formatMessage({ id: 'championship.new.minutes.help' })}
          required
          decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
          increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
          min={5}
          max={180}
          step={5}
          value={matchMinutes}
          testId="championship-minutes"
          onValueChange={onMatchMinutes}
        />
        {error === undefined ? null : (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <Stepper
        label={intl.formatMessage({ id: 'championship.new.rest' })}
        help={intl.formatMessage({ id: 'championship.new.rest.help' })}
        required
        decreaseLabel={intl.formatMessage({ id: 'championship.new.minutes.less' })}
        increaseLabel={intl.formatMessage({ id: 'championship.new.minutes.more' })}
        min={0}
        max={240}
        step={10}
        value={restMinutes}
        onValueChange={onRestMinutes}
      />
    </>
  )
}
