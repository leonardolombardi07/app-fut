import {
  CountryCode,
  Foot,
  HeightCm,
  Line,
  Position,
  WeightKg,
  lineOf,
  otherPositionLimit,
  otherPositionsOf,
  type Player,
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
const weakFootChoices = ['1', '2', '3', '4', '5'] as const
type WeakFootChoice = (typeof weakFootChoices)[number] | 'none'

/**
 * A whole number typed into a box, saved on leaving it: empty clears it, and
 * what the schema refuses is not sent. The browser's own range check shows why.
 */
function MeasureField({
  label,
  stored,
  schema,
  min,
  max,
  testId,
  onSave,
}: {
  label: string
  stored: number | undefined
  schema: z.ZodType<number>
  min: number
  max: number
  testId: string
  onSave: (value: number | null) => void
}) {
  return (
    <TextField
      key={stored ?? 'none'}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={1}
      label={label}
      defaultValue={stored ?? ''}
      data-testid={testId}
      onBlur={(event) => {
        const raw = event.target.value.trim()
        if (raw === '') {
          if (stored !== undefined) onSave(null)
          return
        }
        const parsed = schema.safeParse(Number(raw))
        if (parsed.success && parsed.data !== stored) onSave(parsed.data)
      }}
    />
  )
}

/** The player's own facts, or the organizer's to fill in for a guest. All optional. */
export function DetailsEditor({ player }: { player: Player }) {
  const intl = useIntl()
  const countries = useCountryOptions()
  const stored = player.birthDate ?? ''
  const teen = player.ageBand === 'teen'
  const others = new Set(otherPositionsOf(player))
  const full = others.size >= otherPositionLimit
  const footOptions = Foot.options.map((value) => ({
    value: value satisfies FootChoice,
    label: intl.formatMessage({ id: `foot.${value}` }),
  }))
  const weakFootOptions = weakFootChoices.map((value) => ({
    value: value satisfies WeakFootChoice,
    label: value,
  }))
  const weakFoot: WeakFootChoice =
    weakFootChoices.find((choice) => choice === String(player.weakFoot)) ?? 'none'

  return (
    <Card className="flex flex-col gap-4" data-testid="details-editor">
      <p className="font-semibold">
        <FormattedMessage id="details.title" />
      </p>
      {/* A minor's date of birth is not asked for, nor shown to whoever organizes. */}
      {teen ? null : (
        <TextField
          /* Saved on leaving it: each part of a date being typed is already a valid date. */
          key={stored}
          type="date"
          label={intl.formatMessage({ id: 'details.birthDate' })}
          defaultValue={stored}
          max={now().slice(0, 10)}
          data-testid="details-birth"
          onBlur={(event) => {
            const { value, validity } = event.target
            if (value === stored || !validity.valid) return
            void updatePlayerDetails({
              playerId: player.id,
              birthDate: value === '' ? null : value,
            })
          }}
        />
      )}
      <Combobox
        label={intl.formatMessage({ id: 'details.country' })}
        value={player.country ?? ''}
        data-testid="details-country"
        options={[
          { value: '', label: intl.formatMessage({ id: 'details.country.none' }) },
          ...countries.map(({ code, name }) => ({ value: code, label: name })),
        ]}
        onValueChange={(next) => {
          const code = CountryCode.safeParse(next)
          void updatePlayerDetails({
            playerId: player.id,
            country: code.success ? code.data : null,
          })
        }}
      />

      <div className="flex flex-col gap-2" data-testid="details-foot">
        <p className="text-sm font-semibold">
          <FormattedMessage id="details.foot" />
        </p>
        <Segmented<FootChoice>
          label={intl.formatMessage({ id: 'details.foot' })}
          value={player.foot ?? 'none'}
          onValueChange={(value) => {
            if (value === 'none') return
            void updatePlayerDetails({ playerId: player.id, foot: value })
          }}
          options={footOptions}
        />
      </div>
      {/* Someone who uses both feet has no weak one. */}
      {player.foot === 'both' ? null : (
        <div className="flex flex-col gap-2" data-testid="details-weak-foot">
          <p className="text-sm font-semibold">
            <FormattedMessage id="details.weakFoot" />
          </p>
          <Segmented<WeakFootChoice>
            label={intl.formatMessage({ id: 'details.weakFoot' })}
            value={weakFoot}
            onValueChange={(value) => {
              if (value === 'none') return
              const stars: WeakFoot = Number(value)
              void updatePlayerDetails({ playerId: player.id, weakFoot: stars })
            }}
            options={weakFootOptions}
          />
        </div>
      )}

      {/* Body measurements of a minor are not asked for either. */}
      {teen ? null : (
        <div className="grid grid-cols-2 gap-3">
          <MeasureField
            label={intl.formatMessage({ id: 'details.height' })}
            stored={player.heightCm}
            schema={HeightCm}
            min={HeightCm.minValue ?? 0}
            max={HeightCm.maxValue ?? 0}
            testId="details-height"
            onSave={(heightCm) => {
              void updatePlayerDetails({ playerId: player.id, heightCm })
            }}
          />
          <MeasureField
            label={intl.formatMessage({ id: 'details.weight' })}
            stored={player.weightKg}
            schema={WeightKg}
            min={WeightKg.minValue ?? 0}
            max={WeightKg.maxValue ?? 0}
            testId="details-weight"
            onSave={(weightKg) => {
              void updatePlayerDetails({ playerId: player.id, weightKg })
            }}
          />
        </div>
      )}

      <fieldset className="flex flex-col gap-2" data-testid="details-other-positions">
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
                .filter((position) => lineOf(position) === line && position !== player.position)
                .map((position) => {
                  const on = others.has(position)
                  return (
                    <Chip
                      key={position}
                      active={on}
                      disabled={!on && full}
                      data-testid={`details-position-${position}`}
                      onClick={() => {
                        const next = Position.options.filter(
                          (candidate) =>
                            candidate !== player.position &&
                            (candidate === position ? !on : others.has(candidate)),
                        )
                        void updatePlayerDetails({ playerId: player.id, otherPositions: next })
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

      <p className="text-sm text-text-muted">
        <FormattedMessage id="details.hint" />
      </p>
    </Card>
  )
}
