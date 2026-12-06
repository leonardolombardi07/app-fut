import {
  type BirthDate,
  ClubName,
  CountryCode,
  DisplayName,
  type Foot,
  HeightCm,
  Line,
  PersonName,
  Position,
  WeightKg,
  lineOf,
  otherPositionLimit,
  otherPositionsOf,
  type Player,
  type SkillMoves,
  type WeakFoot,
} from '@repo/domain'
import { type ReactNode } from 'react'
import { type z } from 'zod'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp, TextField } from '@/components/ui/field'
import { NumberField } from '@/components/ui/number-field'
import { Rating } from '@/components/ui/rating'
import { Segmented } from '@/components/ui/segmented'
import { updatePlayerDetails } from '@/lib/data'
import { BirthDateField } from './birth-date-field'
import { Flag, useCountryOptions } from './country'
import { PlayerPhotoField } from './photo/player-photo-field'

/** `none` is the state before anything was said; it is never offered as an option. */
type FootChoice = Foot | 'none'

/** Laid out as the feet are: left on the left, right on the right, both between. */
const footOrder = ['left', 'both', 'right'] as const satisfies readonly Foot[]

/** Decorative, so not translated. */
const footEmoji = '🦶'

/** One foot emoji, mirrored for the left so the two point away from each other. */
const footMedia: Record<Foot, ReactNode> = {
  left: <span className="inline-block -scale-x-100">{footEmoji}</span>,
  both: '👣',
  right: footEmoji,
}

/** The facts about a player that are theirs, not a group's. */
export type Details = Pick<
  Player,
  | 'position'
  | 'ageBand'
  | 'birthDate'
  | 'country'
  | 'foot'
  | 'weakFoot'
  | 'skillMoves'
  | 'heightCm'
  | 'weightKg'
  | 'otherPositions'
  | 'club'
>

/** One edit of the details: only the fields it names change, and `null` clears one. */
export type DetailsChange = {
  birthDate?: BirthDate | null
  country?: CountryCode | null
  foot?: Foot | null
  weakFoot?: WeakFoot | null
  skillMoves?: SkillMoves | null
  heightCm?: number | null
  weightKg?: number | null
  otherPositions?: Position[] | null
  club?: string | null
}

/**
 * A value typed into a box, kept on leaving it: empty clears it, and what the
 * schema refuses is not kept. The browser's own range check shows why.
 */
function LeaveField<Value extends string | number>({
  label,
  help,
  placeholder,
  stored,
  schema,
  type,
  min,
  max,
  maxLength,
  testId,
  onSave,
}: {
  label: string
  /** Behind the label's "?". */
  help?: string
  placeholder?: string
  stored: Value | undefined
  schema: z.ZodType<Value>
  type: 'number' | 'text'
  min?: number
  max?: number
  maxLength?: number
  testId: string
  onSave: (value: Value | null) => void
}) {
  return (
    <TextField
      key={stored ?? 'none'}
      type={type}
      {...(type === 'number' ? { inputMode: 'numeric' as const, step: 1 } : {})}
      {...(min === undefined ? {} : { min })}
      {...(max === undefined ? {} : { max })}
      {...(maxLength === undefined ? {} : { maxLength })}
      {...(help === undefined ? {} : { help })}
      {...(placeholder === undefined ? {} : { placeholder })}
      label={label}
      defaultValue={stored ?? ''}
      data-testid={testId}
      onBlur={(event) => {
        const raw = event.target.value.trim()
        if (raw === '') {
          if (stored !== undefined) onSave(null)
          return
        }
        const parsed = schema.safeParse(type === 'number' ? Number(raw) : raw)
        if (parsed.success && parsed.data !== stored) onSave(parsed.data)
      }}
    />
  )
}

/**
 * The details as fields, all optional. Controlled: it shows `details` and hands
 * each edit to `onChange`. Boxes that are typed into hand theirs over on leaving.
 */
export function DetailsFields({
  details,
  onChange,
  testId = 'details',
}: {
  details: Details
  onChange: (change: DetailsChange) => void
  testId?: string
}) {
  const intl = useIntl()
  const countries = useCountryOptions()
  const teen = details.ageBand === 'teen'
  const others = new Set(otherPositionsOf(details))
  const full = others.size >= otherPositionLimit
  const footOptions = footOrder.map((value) => ({
    value: value satisfies FootChoice,
    label: intl.formatMessage({ id: `foot.${value}` }),
    media: footMedia[value],
  }))

  return (
    <div className="flex flex-col gap-4">
      {/* A minor's date of birth is not asked for, nor shown to whoever organizes. */}
      {teen ? null : (
        <BirthDateField
          value={details.birthDate}
          testId={`${testId}-birth`}
          onChange={(birthDate) => {
            onChange({ birthDate })
          }}
        />
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Combobox
          label={intl.formatMessage({ id: 'details.country' })}
          value={details.country ?? ''}
          data-testid={`${testId}-country`}
          options={[
            { value: '', label: intl.formatMessage({ id: 'details.country.none' }) },
            ...countries.map(({ code, name }) => ({
              value: code,
              label: name,
              media: <Flag code={code} />,
            })),
          ]}
          onValueChange={(next) => {
            const code = CountryCode.safeParse(next)
            onChange({ country: code.success ? code.data : null })
          }}
        />
      </div>

      <div data-testid={`${testId}-foot`}>
        <Segmented<FootChoice>
          label={intl.formatMessage({ id: 'details.foot' })}
          showLabel
          value={details.foot ?? 'none'}
          onValueChange={(value) => {
            if (value !== 'none') onChange({ foot: value })
          }}
          options={footOptions}
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Someone who uses both feet has no weak one. */}
        {details.foot === 'both' ? null : (
          <Rating
            label={intl.formatMessage({ id: 'details.weakFoot' })}
            value={details.weakFoot}
            testId={`${testId}-weak-foot`}
            onValueChange={(weakFoot) => {
              onChange({ weakFoot })
            }}
            onClear={() => {
              onChange({ weakFoot: null })
            }}
          />
        )}
        <Rating
          label={intl.formatMessage({ id: 'person.skillMoves' })}
          value={details.skillMoves}
          testId={`${testId}-skill-moves`}
          onValueChange={(skillMoves) => {
            onChange({ skillMoves })
          }}
          onClear={() => {
            onChange({ skillMoves: null })
          }}
        />
      </div>

      {/* Body measurements of a minor are not asked for either. */}
      {teen ? null : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField
            label={intl.formatMessage({ id: 'details.height' })}
            value={details.heightCm}
            min={HeightCm.minValue ?? 0}
            max={HeightCm.maxValue ?? 0}
            start={175}
            decreaseLabel={intl.formatMessage({ id: 'details.height.less' })}
            increaseLabel={intl.formatMessage({ id: 'details.height.more' })}
            data-testid={`${testId}-height`}
            onValueChange={(heightCm) => {
              onChange({ heightCm })
            }}
          />
          <NumberField
            label={intl.formatMessage({ id: 'details.weight' })}
            value={details.weightKg}
            min={WeightKg.minValue ?? 0}
            max={WeightKg.maxValue ?? 0}
            start={75}
            decreaseLabel={intl.formatMessage({ id: 'details.weight.less' })}
            increaseLabel={intl.formatMessage({ id: 'details.weight.more' })}
            data-testid={`${testId}-weight`}
            onValueChange={(weightKg) => {
              onChange({ weightKg })
            }}
          />
        </div>
      )}

      <LeaveField
        type="text"
        label={intl.formatMessage({ id: 'person.club' })}
        help={intl.formatMessage({ id: 'person.club.hint' })}
        stored={details.club}
        schema={ClubName}
        maxLength={40}
        testId={`${testId}-club`}
        onSave={(club) => {
          onChange({ club })
        }}
      />

      <fieldset className="flex flex-col gap-2" data-testid={`${testId}-other-positions`}>
        <legend className="mb-2 flex items-center gap-1 text-sm font-semibold">
          <FormattedMessage id="details.otherPositions" />
          <FieldHelp
            label={intl.formatMessage({ id: 'details.otherPositions' })}
            help={intl.formatMessage(
              { id: 'details.otherPositions.limit' },
              { count: otherPositionLimit },
            )}
          />
        </legend>
        {/* By line, in pitch order: thirteen names in one heap are hard to scan. */}
        {Line.options.map((line) => (
          <div key={line} className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold text-text-muted">
              <FormattedMessage id={`line.${line}`} />
            </p>
            <div className="flex flex-wrap gap-2">
              {Position.options
                .filter((position) => lineOf(position) === line && position !== details.position)
                .map((position) => {
                  const on = others.has(position)
                  return (
                    <Chip
                      key={position}
                      active={on}
                      disabled={!on && full}
                      data-testid={`${testId}-position-${position}`}
                      onClick={() => {
                        const next = Position.options.filter(
                          (candidate) =>
                            candidate !== details.position &&
                            (candidate === position ? !on : others.has(candidate)),
                        )
                        onChange({ otherPositions: next })
                      }}
                    >
                      <FormattedMessage id={`position.${position}`} />
                    </Chip>
                  )
                })}
            </div>
          </div>
        ))}
      </fieldset>
    </div>
  )
}

/** The player's own facts, or the organizer's to fill in for a guest. Saved as they are edited. */
export function DetailsEditor({ player }: { player: Player }) {
  const intl = useIntl()
  return (
    <Card className="flex flex-col gap-4" data-testid="details-editor">
      <p className="flex items-center gap-1 font-semibold">
        <FormattedMessage id="details.title" />
        <FieldHelp
          label={intl.formatMessage({ id: 'details.title' })}
          help={intl.formatMessage({ id: 'details.hint' })}
        />
      </p>
      <PlayerPhotoField player={player} />
      {/* The name the group sees comes first: it is the one shown everywhere. */}
      <LeaveField
        type="text"
        label={intl.formatMessage({ id: 'person.displayName' })}
        help={intl.formatMessage({ id: 'person.displayName.hint' })}
        placeholder={intl.formatMessage({ id: 'person.displayName.placeholder' })}
        stored={player.nickname}
        schema={DisplayName}
        maxLength={24}
        testId="details-display-name"
        onSave={(nickname) => {
          void updatePlayerDetails({ playerId: player.id, nickname })
        }}
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <LeaveField
          type="text"
          label={intl.formatMessage({ id: 'person.firstName' })}
          stored={player.firstName}
          schema={PersonName}
          maxLength={40}
          testId="details-first-name"
          onSave={(firstName) => {
            /* A first name is never cleared: leaving it empty keeps the one there. */
            if (firstName !== null) void updatePlayerDetails({ playerId: player.id, firstName })
          }}
        />
        <LeaveField
          type="text"
          label={intl.formatMessage({ id: 'person.lastName' })}
          stored={player.lastName}
          schema={PersonName}
          maxLength={40}
          testId="details-last-name"
          onSave={(lastName) => {
            void updatePlayerDetails({ playerId: player.id, lastName })
          }}
        />
      </div>
      <DetailsFields
        details={player}
        onChange={(change) => {
          void updatePlayerDetails({ playerId: player.id, ...change })
        }}
      />
    </Card>
  )
}
