import {
  ClubName,
  CountryCode,
  DisplayName,
  Foot,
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
import { type z } from 'zod'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { now, updatePlayerDetails } from '@/lib/data'
import { useCountryOptions } from './country'

/** `none` is the state before anything was said; it is never offered as an option. */
type FootChoice = Foot | 'none'
const starChoices = ['1', '2', '3', '4', '5'] as const
type StarChoice = (typeof starChoices)[number] | 'none'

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
  birthDate?: string | null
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
  hint,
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
  hint?: string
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
      {...(hint === undefined ? {} : { hint })}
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

/** One to five stars as five buttons in a row; nothing chosen until one is. */
function Stars({
  label,
  value,
  testId,
  onChange,
}: {
  label: string
  value: number | undefined
  testId: string
  onChange: (stars: 1 | 2 | 3 | 4 | 5) => void
}) {
  const choice: StarChoice = starChoices.find((star) => star === String(value)) ?? 'none'
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <p className="text-sm font-semibold">{label}</p>
      <Segmented<StarChoice>
        label={label}
        value={choice}
        onValueChange={(next) => {
          const stars = ([1, 2, 3, 4, 5] as const).find((star) => String(star) === next)
          if (stars !== undefined) onChange(stars)
        }}
        options={starChoices.map((star) => ({ value: star, label: star }))}
      />
    </div>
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
  const stored = details.birthDate ?? ''
  const teen = details.ageBand === 'teen'
  const others = new Set(otherPositionsOf(details))
  const full = others.size >= otherPositionLimit
  const footOptions = Foot.options.map((value) => ({
    value: value satisfies FootChoice,
    label: intl.formatMessage({ id: `foot.${value}` }),
  }))

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* A minor's date of birth is not asked for, nor shown to whoever organizes. */}
        {teen ? null : (
          <TextField
            /* Kept on leaving it: each part of a date being typed is already a valid date. */
            key={stored}
            type="date"
            label={intl.formatMessage({ id: 'details.birthDate' })}
            defaultValue={stored}
            max={now().slice(0, 10)}
            data-testid={`${testId}-birth`}
            onBlur={(event) => {
              const { value, validity } = event.target
              if (value === stored || !validity.valid) return
              onChange({ birthDate: value === '' ? null : value })
            }}
          />
        )}
        <Combobox
          label={intl.formatMessage({ id: 'details.country' })}
          value={details.country ?? ''}
          data-testid={`${testId}-country`}
          options={[
            { value: '', label: intl.formatMessage({ id: 'details.country.none' }) },
            ...countries.map(({ code, name }) => ({ value: code, label: name })),
          ]}
          onValueChange={(next) => {
            const code = CountryCode.safeParse(next)
            onChange({ country: code.success ? code.data : null })
          }}
        />
      </div>

      <div className="flex flex-col gap-2" data-testid={`${testId}-foot`}>
        <p className="text-sm font-semibold">
          <FormattedMessage id="details.foot" />
        </p>
        <Segmented<FootChoice>
          label={intl.formatMessage({ id: 'details.foot' })}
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
          <Stars
            label={intl.formatMessage({ id: 'details.weakFoot' })}
            value={details.weakFoot}
            testId={`${testId}-weak-foot`}
            onChange={(weakFoot) => {
              onChange({ weakFoot })
            }}
          />
        )}
        <Stars
          label={intl.formatMessage({ id: 'person.skillMoves' })}
          value={details.skillMoves}
          testId={`${testId}-skill-moves`}
          onChange={(skillMoves) => {
            onChange({ skillMoves })
          }}
        />
      </div>

      {/* Body measurements of a minor are not asked for either. */}
      {teen ? null : (
        <div className="grid grid-cols-2 gap-3">
          <LeaveField
            type="number"
            label={intl.formatMessage({ id: 'details.height' })}
            stored={details.heightCm}
            schema={HeightCm}
            min={HeightCm.minValue ?? 0}
            max={HeightCm.maxValue ?? 0}
            testId={`${testId}-height`}
            onSave={(heightCm) => {
              onChange({ heightCm })
            }}
          />
          <LeaveField
            type="number"
            label={intl.formatMessage({ id: 'details.weight' })}
            stored={details.weightKg}
            schema={WeightKg}
            min={WeightKg.minValue ?? 0}
            max={WeightKg.maxValue ?? 0}
            testId={`${testId}-weight`}
            onSave={(weightKg) => {
              onChange({ weightKg })
            }}
          />
        </div>
      )}

      <LeaveField
        type="text"
        label={intl.formatMessage({ id: 'person.club' })}
        hint={intl.formatMessage({ id: 'person.club.hint' })}
        stored={details.club}
        schema={ClubName}
        maxLength={40}
        testId={`${testId}-club`}
        onSave={(club) => {
          onChange({ club })
        }}
      />

      <fieldset className="flex flex-col gap-2" data-testid={`${testId}-other-positions`}>
        <legend className="mb-2 text-sm font-semibold">
          <FormattedMessage id="details.otherPositions" />
        </legend>
        <p className="-mt-1 text-xs text-text-muted">
          <FormattedMessage
            id="details.otherPositions.limit"
            values={{ count: otherPositionLimit }}
          />
        </p>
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
      <p className="font-semibold">
        <FormattedMessage id="details.title" />
      </p>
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
      <LeaveField
        type="text"
        label={intl.formatMessage({ id: 'person.displayName' })}
        hint={intl.formatMessage({ id: 'person.displayName.hint' })}
        stored={player.nickname}
        schema={DisplayName}
        maxLength={24}
        testId="details-display-name"
        onSave={(nickname) => {
          void updatePlayerDetails({ playerId: player.id, nickname })
        }}
      />
      <DetailsFields
        details={player}
        onChange={(change) => {
          void updatePlayerDetails({ playerId: player.id, ...change })
        }}
      />
      <p className="text-sm text-text-muted">
        <FormattedMessage id="details.hint" />
      </p>
    </Card>
  )
}
