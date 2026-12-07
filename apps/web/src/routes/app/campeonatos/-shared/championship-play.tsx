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

/*
 * What football a new championship plays (C16.8): the format and how many a
 * side are facts of the courts it uses (`play.ts`), never a free choice of
 * the championship. The championship still stores both, so its games keep a
 * stable size when a court is edited later; they are only read here.
 */

/** What the championship plays, and where that was read from. */
export type PlayPick =
  /** Read from the courts picked; `options` holds more than one when they differ. */
  | { kind: 'courts'; play: CourtPlay; options: readonly CourtPlay[] }
  /** No court picked: as the group's usual court is played, else the fallback. */
  | { kind: 'usual'; play: Play }

/**
 * The way the championship follows: the one holding the court the organizer
 * chose, else the first in use (the main place's). A choice no longer among
 * the courts picked is ignored.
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

/** The two facts a championship stores. */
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

/** "Society · 7 por time". */
export function playText(intl: IntlShape, play: Pick<Play, 'format' | 'playersPerTeam'>): string {
  return intl.formatMessage(
    { id: 'championship.new.play.fact' },
    {
      format: intl.formatMessage({ id: `format.${play.format}` }),
      size: play.playersPerTeam,
    },
  )
}

/** "Quadra 1 (Arena Leblon), Quadra 2 (Arena Leblon)". */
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

/**
 * The format and team size as a fact with its source. When the courts picked
 * are played differently, the organizer says which of them the championship
 * follows; the courts themselves are changed in Locais, or on the venue.
 */
export function PlayField({
  pick,
  venues,
  onChoose,
}: {
  pick: PlayPick
  venues: readonly Venue[]
  /** A court of the way chosen. */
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
          <span className="font-semibold">{playText(intl, pick.play)}</span>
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
                    <span className="font-semibold">{playText(intl, option)}</span>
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
          <span className="font-semibold">{playText(intl, pick.play)}</span>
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

/**
 * How long a game is and the least rest between two of a team's games. Both
 * are defaults: each game can be given its own (C16.9).
 */
export function TimingFields({
  matchMinutes,
  restMinutes,
  onMatchMinutes,
  onRestMinutes,
}: {
  matchMinutes: number
  restMinutes: number
  onMatchMinutes: (minutes: number) => void
  onRestMinutes: (minutes: number) => void
}) {
  const intl = useIntl()
  return (
    <>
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
        onValueChange={onMatchMinutes}
      />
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
