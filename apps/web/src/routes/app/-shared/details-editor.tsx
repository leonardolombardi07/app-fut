import {
  type BirthDate,
  ClubName,
  CountryCode,
  DisplayName,
  displayName,
  type Foot,
  fullName,
  HeightCm,
  type IdentityTrait,
  isGuest,
  Line,
  isMinorOn,
  PersonName,
  Position,
  WeightKg,
  lineOf,
  otherPositionLimit,
  otherPositionsOf,
  PersonId,
  type Player,
  shownAge,
  type SkillMoves,
  type WeakFoot,
  whoSomeoneIs,
} from '@repo/domain'
import { Fragment, type ReactNode } from 'react'
import { type z } from 'zod'
import { FormattedMessage, useIntl } from 'react-intl'
import { Card } from '@/components/ui/card'
import { Chip } from '@/components/ui/chip'
import { Combobox } from '@/components/ui/combobox'
import { FieldHelp, TextField } from '@/components/ui/field'
import { NumberField } from '@/components/ui/number-field'
import { Rating } from '@/components/ui/rating'
import { Segmented } from '@/components/ui/segmented'
import { cn } from '@/lib/cn'
import { updatePlayerDetails, useNow, useToday, useViewer } from '@/lib/data'
import { unknownValue } from '@/lib/punctuation'
import { BirthDateField } from './birth-date-field'
import { Flag, useCountryOptions } from './country'
import { PlayerPhotoField } from './photo/player-photo-field'
import { PlayerAvatar } from './player-avatar'

/** `none` is never offered as an option. */
type FootChoice = Foot | 'none'

/** Laid out as the feet are. */
const footOrder = ['left', 'both', 'right'] as const satisfies readonly Foot[]

/** Decorative, so not translated. */
const footEmoji = '🦶'

/** Mirrored for the left so the two point away from each other. */
const footMedia: Record<Foot, ReactNode> = {
  left: <span className="inline-block -scale-x-100">{footEmoji}</span>,
  both: '👣',
  right: footEmoji,
}

/** Theirs, not a group's. */
export type Details = Pick<
  Player,
  | 'position'
  | 'ageBand'
  | 'adultFrom'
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

/** Only the fields it names change, and `null` clears one. */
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
 * Whether a group may set this field while who the Player is belongs to a
 * person: the server's own list (`whoSomeoneIs`) says, so the two never part.
 */
function groupMaySet(field: string): boolean {
  return !whoSomeoneIs.some((trait) => trait === field)
}

/** Kept on leaving: what the schema refuses is not kept, and the browser's range check shows why. */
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

/** Controlled. Boxes that are typed into hand theirs over on leaving. */
export function DetailsFields({
  details,
  onChange,
  testId = 'details',
  theirs = false,
}: {
  details: Details
  onChange: (change: DetailsChange) => void
  testId?: string
  /** Who they are is a person's: those fields are left out, shown elsewhere as values. */
  theirs?: boolean
}) {
  const intl = useIntl()
  function open(field: keyof DetailsChange): boolean {
    return !theirs || groupMaySet(field)
  }
  const countries = useCountryOptions()
  const teen = isMinorOn(details, useToday())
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
      {teen || !open('birthDate') ? null : (
        <BirthDateField
          value={details.birthDate}
          testId={`${testId}-birth`}
          onChange={(birthDate) => {
            onChange({ birthDate })
          }}
        />
      )}
      {open('country') ? (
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
      ) : null}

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
      {teen || (!open('heightCm') && !open('weightKg')) ? null : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {open('heightCm') ? (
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
          ) : null}
          {open('weightKg') ? (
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
          ) : null}
        </div>
      )}

      {open('club') ? (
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
      ) : null}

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

/** A face and a fact, as the profile shows them. */
function Fact({
  label,
  wide = false,
  children,
}: {
  label: string
  /** Across every column. */
  wide?: boolean
  children: ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-0.5', wide && 'col-span-full')}>
      <dt className="truncate text-xs text-text-muted">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2 font-semibold">{children}</dd>
    </div>
  )
}

/**
 * Who a linked Player is, as values: the server refuses a group's edit of
 * them, so they are not offered as controls. The birth date reads as the age,
 * as the profile shows it, since a group-mate gets only its year and month.
 */
function TheirIdentity({ player }: { player: Player }) {
  const intl = useIntl()
  const at = useNow()
  const minor = isMinorOn(player, at)
  const age = shownAge(player, at)
  /* One entry per trait the server keeps as theirs: a new trait cannot be left out here. */
  const shown: Record<IdentityTrait, ReactNode> = {
    firstName: (
      <Fact label={intl.formatMessage({ id: 'profile.fact.name' })} wide>
        <PlayerAvatar player={player} size="sm" />
        <span className="truncate">{fullName(player)}</span>
      </Fact>
    ),
    /* The last name and the photo are in the name's entry. */
    lastName: null,
    photo: null,
    /* A minor's age and body are not shown to whoever organizes, as in the form. */
    birthDate: minor ? null : (
      <Fact label={intl.formatMessage({ id: 'profile.fact.age' })}>
        {age === null ? (
          unknownValue
        ) : (
          <FormattedMessage id="profile.fact.ageValue" values={{ age }} />
        )}
      </Fact>
    ),
    country: (
      <Fact label={intl.formatMessage({ id: 'profile.fact.country' })}>
        {player.country === undefined ? (
          unknownValue
        ) : (
          <>
            <Flag code={player.country} className="h-4 w-6" />
            <span className="truncate">
              {intl.formatDisplayName(player.country, { type: 'region' }) ?? player.country}
            </span>
          </>
        )}
      </Fact>
    ),
    heightCm: minor ? null : (
      <Fact label={intl.formatMessage({ id: 'profile.fact.height' })}>
        {player.heightCm === undefined ? (
          unknownValue
        ) : (
          <FormattedMessage id="profile.fact.heightValue" values={{ cm: player.heightCm }} />
        )}
      </Fact>
    ),
    weightKg: minor ? null : (
      <Fact label={intl.formatMessage({ id: 'profile.fact.weight' })}>
        {player.weightKg === undefined ? (
          unknownValue
        ) : (
          <FormattedMessage id="profile.fact.weightValue" values={{ kg: player.weightKg }} />
        )}
      </Fact>
    ),
    club: (
      <Fact label={intl.formatMessage({ id: 'person.club' })}>
        <span className="truncate">{player.club ?? unknownValue}</span>
      </Fact>
    ),
  }
  return (
    <div className="flex flex-col gap-3" data-testid="details-theirs">
      <p className="text-sm text-text-muted">
        <FormattedMessage id="details.theirs" values={{ name: displayName(player) }} />
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @xl:grid-cols-3">
        {whoSomeoneIs.map((trait) => (
          <Fragment key={trait}>{shown[trait]}</Fragment>
        ))}
      </dl>
    </div>
  )
}

/** Saved as they are edited. */
export function DetailsEditor({ player }: { player: Player }) {
  const intl = useIntl()
  const viewer = useViewer()
  /*
   * Someone editing themself writes their Person, as `updatePlayerDetails`
   * decides it (a Person's id is their first Player's); anyone else, the
   * group's Player.
   */
  const own = player.id === viewer.playerId || player.personId === PersonId.parse(viewer.playerId)
  /*
   * A person stands behind it (not a guest's record): who they are is theirs,
   * and the server refuses a group's edit of it. A Player under an erasure's
   * hold reads as a guest's to everyone, so there the server's refusal stays
   * the only guard.
   */
  const theirs = !own && !isGuest(player)
  return (
    <Card className="flex flex-col gap-4" data-testid="details-editor">
      <p className="flex items-center gap-1 font-semibold">
        <FormattedMessage id="details.title" />
        <FieldHelp
          label={intl.formatMessage({ id: 'details.title' })}
          help={intl.formatMessage({ id: 'details.hint' })}
        />
      </p>
      {theirs ? <TheirIdentity player={player} /> : null}
      {theirs && !groupMaySet('photo') ? null : <PlayerPhotoField player={player} />}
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
      {theirs && !groupMaySet('firstName') ? null : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <LeaveField
            type="text"
            label={intl.formatMessage({ id: 'person.firstName' })}
            stored={player.firstName}
            schema={PersonName}
            maxLength={40}
            testId="details-first-name"
            onSave={(firstName) => {
              /* A first name is never cleared. */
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
      )}
      {/* The main position, one value on the player, the same one a group shows. */}
      <Combobox<Position | ''>
        label={intl.formatMessage({ id: 'details.position' })}
        value={player.position ?? ''}
        data-testid="details-position"
        options={[
          { value: '', label: intl.formatMessage({ id: 'position.none' }) },
          /* Thirteen positions read faster grouped by line, in pitch order. */
          ...Line.options.flatMap((line) =>
            Position.options
              .filter((position) => lineOf(position) === line)
              .map((position) => ({
                value: position,
                label: intl.formatMessage({ id: `position.${position}` }),
                group: intl.formatMessage({ id: `line.${line}` }),
              })),
          ),
        ]}
        onValueChange={(next) => {
          const position = Position.safeParse(next)
          void updatePlayerDetails({
            playerId: player.id,
            position: position.success ? position.data : null,
          })
        }}
      />
      <DetailsFields
        details={player}
        theirs={theirs}
        onChange={(change) => {
          void updatePlayerDetails({ playerId: player.id, ...change })
        }}
      />
    </Card>
  )
}
