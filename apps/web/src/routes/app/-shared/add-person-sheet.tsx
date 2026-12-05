import {
  Position,
  defaultPosition,
  displayName,
  fullName,
  groupValue,
  groupsFor,
  initials,
  lineOf,
  overallOf,
  type Attributes,
  type GroupId,
  type Membership,
  type Player,
  type PlayerId,
  type AnyPlaystyle,
} from '@repo/domain'
import { ChevronDown, Copy } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Drawer, useOpenKey } from '@/components/ui/drawer'
import { TextField } from '@/components/ui/field'
import {
  addPlayer,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
  type NewPerson,
} from '@/lib/data'
import { useFormat } from '@/lib/format'
import { dot } from '@/lib/punctuation'
import { normalize } from '@/lib/search'
import { DetailsFields, type Details, type DetailsChange } from './details-editor'
import { PhotoField, type PhotoValue } from './photo/photo-field'
import { PlayerAvatar } from './player-avatar'
import { AttributeFields } from './skill/attribute-editor'
import { PlaystyleEditor } from './skill/playstyle-editor'
import { WhileOpen } from '@/components/ui/sheet'
import { ScoreBar } from './skill/score-bar'

type Props = {
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
  /** After the drawer closed on a person added, e.g. to open their details. */
  onAdded?: (playerId: PlayerId) => void
  /**
   * Each person added, the drawer open or not: "add and continue" too. For
   * where they go next, such as a board's column.
   */
  onEach?: (playerId: PlayerId) => void
  /** A name already typed elsewhere: the first word is the first name, the rest the last. */
  initialName?: string
  /** `false` where a step follows that is not undone with the adding (an answer, a sign-up). */
  undoable?: boolean
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function AddPersonSheet(props: ComponentProps<typeof AddPersonSheetContent>) {
  return (
    <WhileOpen open={props.open}>
      <AddPersonSheetContent {...props} />
    </WhileOpen>
  )
}

/**
 * Add one person to the group: their names, where they play, what else is
 * known of them and, for whoever rates players, their attributes. The quickest
 * way to rate someone new is to start from someone in the group who plays like
 * them: pick them, compare, copy, then adjust. They enter as a guest with no
 * account and claim the profile later.
 */
function AddPersonSheetContent(props: Props) {
  const key = useOpenKey(props.open)
  return <AddPersonDrawer key={key} {...props} />
}

/** The photo framed for the new person, kept on the device until they are added. */
type PickedPhoto = Required<PhotoValue> & { blob: Blob }

/** Someone in the group whose attributes can be copied. */
type Source = { membership: Membership; player: Player }

type Rated = { source: Source; overall: ReturnType<typeof overallOf> }

/**
 * Best first, unrated last, then by name. At module scope because React
 * Compiler cannot yet lower `??` inside `||` in a component.
 */
function byRating(a: Rated, b: Rated): number {
  const ratingOrder = (b.overall ?? -1) - (a.overall ?? -1)
  return (
    ratingOrder || displayName(a.source.player).localeCompare(displayName(b.source.player), 'pt-BR')
  )
}

/** What is known of the new person besides names, position and attributes. */
type Known = Omit<Details, 'position' | 'ageBand'>

/** A field after an edit: `undefined` leaves it, `null` forgets it. */
function merged<Value>(
  current: Value | undefined,
  change: Value | null | undefined,
): Value | undefined {
  if (change === undefined) return current
  return change ?? undefined
}

/** An edit applied to what is known. */
function applied(known: Known, change: DetailsChange): Known {
  const birthDate = merged(known.birthDate, change.birthDate)
  const country = merged(known.country, change.country)
  const foot = merged(known.foot, change.foot)
  const weakFoot = merged(known.weakFoot, change.weakFoot)
  const skillMoves = merged(known.skillMoves, change.skillMoves)
  const heightCm = merged(known.heightCm, change.heightCm)
  const weightKg = merged(known.weightKg, change.weightKg)
  const otherPositions = merged(known.otherPositions, change.otherPositions)
  const club = merged(known.club, change.club)
  return {
    ...(birthDate === undefined ? {} : { birthDate }),
    ...(country === undefined ? {} : { country }),
    ...(foot === undefined ? {} : { foot }),
    ...(weakFoot === undefined ? {} : { weakFoot }),
    ...(skillMoves === undefined ? {} : { skillMoves }),
    ...(heightCm === undefined ? {} : { heightCm }),
    ...(weightKg === undefined ? {} : { weightKg }),
    ...(otherPositions === undefined ? {} : { otherPositions }),
    ...(club === undefined ? {} : { club }),
  }
}

/** A typed name as first and last name: "Ana Maria Souza" is Ana, Maria Souza. */
function splitName(name: string | undefined): { first: string; last: string } {
  const [first = '', ...rest] = (name ?? '').trim().split(/\s+/)
  return { first, last: rest.join(' ') }
}

function AddPersonDrawer({
  groupId,
  open,
  onOpenChange,
  onAdded,
  onEach,
  initialName,
  undoable,
}: Props) {
  const intl = useIntl()
  const format = useFormat()
  const formId = useId()
  const firstField = useRef<HTMLInputElement>(null)
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const rates = can('ratings.edit')
  const memberships = useMemberships(groupId)
  const players = usePlayers()

  const [firstName, setFirstName] = useState(() => splitName(initialName).first)
  const [lastName, setLastName] = useState(() => splitName(initialName).last)
  const [nickname, setNickname] = useState('')
  const [position, setPosition] = useState<Position>(defaultPosition(false))
  const [known, setKnown] = useState<Known>({})
  const [photo, setPhoto] = useState<PickedPhoto>()
  /* Each preview address lives as long as its photo is the one shown. */
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.src)
    },
    [photo],
  )
  const [attributes, setAttributes] = useState<Attributes>({})
  const [playstyles, setPlaystyles] = useState<AnyPlaystyle[]>([])
  const [sourceId, setSourceId] = useState<Membership['id']>()
  const [copiedFrom, setCopiedFrom] = useState<string>()
  const [showError, setShowError] = useState(false)
  const [saving, setSaving] = useState<'close' | 'another'>()
  /* Who was just added with "add and continue", to say so. */
  const [added, setAdded] = useState<string>()

  const members = useMemo(
    () =>
      memberships.flatMap((membership): Source[] => {
        const player = players.get(membership.playerId)
        return player ? [{ membership, player }] : []
      }),
    [memberships, players],
  )
  /* The group's rated players, best first for the position being added. */
  const rated = useMemo(
    () =>
      members
        .filter(({ membership }) => Object.keys(membership.attributes).length > 0)
        .map((source) => ({ source, overall: overallOf(source.membership.attributes, position) }))
        .sort(byRating),
    [members, position],
  )
  const source = rated.find((row) => row.source.membership.id === sourceId)?.source

  const first = firstName.trim()
  const last = lastName.trim()
  const called = nickname.trim()
  const valid = first.length >= 1
  /* Someone in the group already goes by the name this person would be shown with. */
  const namesake = useMemo(() => {
    if (first === '') return undefined
    const shown = normalize(
      called === ''
        ? fullName({ firstName: first, ...(last === '' ? {} : { lastName: last }) })
        : called,
    )
    return members.find(
      ({ player }) =>
        normalize(displayName(player)) === shown || normalize(fullName(player)) === shown,
    )?.player
  }, [members, first, last, called])

  async function submit(then: 'close' | 'another'): Promise<void> {
    if (!valid) {
      setShowError(true)
      firstField.current?.focus()
      return
    }
    const person: NewPerson = {
      ...known,
      firstName: first,
      ...(last === '' ? {} : { lastName: last }),
      ...(called === '' ? {} : { nickname: called }),
      position,
      ...(rates ? { attributes, playstyles } : {}),
    }
    setSaving(then)
    const playerId = await addPlayer(
      {
        groupId,
        person,
        ...(photo === undefined ? {} : { photo: photo.blob }),
      },
      { ...(undoable === undefined ? {} : { undoable }) },
    )
    setSaving(undefined)
    if (playerId === undefined) return
    onEach?.(playerId)
    if (then === 'close') {
      onOpenChange(false)
      onAdded?.(playerId)
      return
    }
    /* Ready for the next one: same position, nothing else carried over. */
    setAdded(called === '' ? first : called)
    setFirstName('')
    setLastName('')
    setNickname('')
    setKnown({})
    setPhoto(undefined)
    setAttributes({})
    setPlaystyles([])
    setSourceId(undefined)
    setCopiedFrom(undefined)
    setShowError(false)
    firstField.current?.focus()
  }

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size={rates ? 'wide' : 'base'}
      title={intl.formatMessage({ id: 'roster.add.title' })}
      description={intl.formatMessage({ id: 'roster.add.description' })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      initialFocus={firstField}
      testId="add-person-sheet"
      footer={
        /* Stacked on a narrow phone, the main action last, nearest the thumb; side by side from there. */
        <div className="flex flex-col gap-2 sm:flex-row md:justify-end">
          <Button
            variant="secondary"
            className="sm:flex-1 md:flex-none"
            pending={saving === 'another'}
            disabled={saving !== undefined}
            data-testid="person-submit-another"
            onClick={() => {
              void submit('another')
            }}
          >
            <FormattedMessage id="create.player.submitAnother" />
          </Button>
          <Button
            type="submit"
            form={formId}
            className="sm:flex-1 md:flex-none"
            pending={saving === 'close'}
            disabled={saving !== undefined}
            data-testid="person-submit"
          >
            <FormattedMessage id="roster.add.submit" />
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-x-8">
        <div className="flex min-w-0 flex-col gap-4">
          {added === undefined ? null : (
            <p role="status" className="rounded-xl bg-surface-muted px-3 py-2 text-sm">
              <FormattedMessage id="create.player.added" values={{ name: added }} />
            </p>
          )}
          <PhotoField
            initials={initials(
              fullName({ firstName: first, ...(last === '' ? {} : { lastName: last }) }),
            )}
            value={photo}
            testId="person-photo"
            onChange={({ blob, picture, crop }) => {
              setPhoto({ blob, src: URL.createObjectURL(blob), source: { picture, crop } })
            }}
            onRemove={() => {
              setPhoto(undefined)
            }}
          />
          {/* Only who and where: Enter there adds the person, never in a search or a score. */}
          <form
            id={formId}
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void submit('close')
            }}
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                ref={firstField}
                label={intl.formatMessage({ id: 'person.firstName' })}
                required
                value={firstName}
                maxLength={40}
                autoComplete="off"
                data-testid="person-name"
                onChange={(event) => {
                  setFirstName(event.target.value)
                }}
                {...(showError && !valid
                  ? { error: intl.formatMessage({ id: 'person.firstName.error' }) }
                  : {})}
              />
              <TextField
                label={intl.formatMessage({ id: 'person.lastName' })}
                value={lastName}
                maxLength={40}
                autoComplete="off"
                data-testid="person-last-name"
                onChange={(event) => {
                  setLastName(event.target.value)
                }}
              />
            </div>
            <TextField
              label={intl.formatMessage({ id: 'person.displayName' })}
              {...(first === '' ? {} : { placeholder: first })}
              value={nickname}
              maxLength={24}
              autoComplete="off"
              data-testid="person-display-name"
              onChange={(event) => {
                setNickname(event.target.value)
              }}
              help={intl.formatMessage({ id: 'person.displayName.hint' })}
              {...(namesake === undefined
                ? {}
                : {
                    hint: intl.formatMessage(
                      { id: 'create.player.sameName' },
                      { name: displayName(namesake) },
                    ),
                  })}
            />
            <Combobox
              label={intl.formatMessage({ id: 'create.player.position' })}
              required
              value={position}
              data-testid="person-position"
              options={Position.options.map((value) => ({
                value,
                label: intl.formatMessage({ id: `position.${value}` }),
                group: intl.formatMessage({ id: `line.${lineOf(value)}` }),
              }))}
              onValueChange={(next) => {
                setPosition(next)
                /* The main position is never one of the others. */
                if (known.otherPositions?.includes(next)) {
                  setKnown(
                    applied(known, {
                      otherPositions: known.otherPositions.filter((other) => other !== next),
                    }),
                  )
                }
              }}
            />
          </form>
          <details className="group rounded-xl border border-border" data-testid="person-more">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 font-semibold">
              <span className="flex-1">
                <FormattedMessage id="create.player.more" />
              </span>
              <ChevronDown
                aria-hidden="true"
                className="size-4 text-text-muted transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="border-t border-border p-3">
              <DetailsFields
                details={{ ...known, position, ageBand: 'adult' }}
                testId="person-details"
                onChange={(change) => {
                  setKnown(applied(known, change))
                }}
              />
            </div>
          </details>
          {rates ? (
            <section className="flex flex-col gap-1 border-t border-border pt-5">
              <h3 className="font-semibold">
                <FormattedMessage id="create.player.playstyles" />
              </h3>
              <PlaystyleEditor
                position={position}
                value={playstyles}
                onChange={setPlaystyles}
                hintId="create.player.playstyles.hint"
                testId="person-playstyles"
              />
            </section>
          ) : null}
        </div>

        {rates ? (
          <section className="flex min-w-0 flex-col gap-3 max-lg:border-t max-lg:border-border max-lg:pt-5 lg:border-l lg:border-border lg:pl-8">
            <div>
              <h3 className="font-semibold">
                <FormattedMessage id="create.player.attributes" />
              </h3>
              <p className="text-sm text-text-muted">
                {copiedFrom === undefined ? (
                  <FormattedMessage id="create.player.attributes.hint" />
                ) : (
                  <FormattedMessage id="create.player.copy.applied" values={{ name: copiedFrom }} />
                )}
              </p>
            </div>
            {rated.length === 0 ? (
              <p className="text-sm text-text-muted">
                <FormattedMessage id="create.player.copy.none" />
              </p>
            ) : (
              <Combobox
                label={intl.formatMessage({ id: 'create.player.copy.title' })}
                help={intl.formatMessage({ id: 'create.player.copy.hint' })}
                placeholder={intl.formatMessage({ id: 'create.player.copy.searchPlaceholder' })}
                value={sourceId}
                data-testid="person-copy"
                options={rated.map(({ source: row, overall }) => ({
                  value: row.membership.id,
                  label: displayName(row.player),
                  media: <PlayerAvatar player={row.player} size="sm" zoomable={false} />,
                  detail: [
                    intl.formatMessage({ id: `position.short.${row.player.position}` }),
                    format.score(overall),
                  ].join(dot),
                }))}
                onValueChange={setSourceId}
              />
            )}
            {source === undefined ? null : (
              <Comparison
                name={displayName(source.player)}
                theirs={source.membership.attributes}
                yours={attributes}
                position={position}
                onCopy={() => {
                  setAttributes(source.membership.attributes)
                  setCopiedFrom(displayName(source.player))
                }}
              />
            )}
            <AttributeFields attributes={attributes} position={position} onChange={setAttributes} />
          </section>
        ) : null}
      </div>
    </Drawer>
  )
}

/** Someone's attributes beside the new player's, over the groups that count for the position. */
function Comparison({
  name,
  theirs,
  yours,
  position,
  onCopy,
}: {
  name: string
  theirs: Attributes
  yours: Attributes
  position: Position
  onCopy: () => void
}) {
  const intl = useIntl()
  const format = useFormat()
  return (
    <div
      className="flex flex-col gap-3 rounded-xl bg-surface-muted p-3"
      data-testid="person-compare"
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-text-muted">
            <th scope="col" className="w-2/5 py-1 text-left font-normal">
              <FormattedMessage
                id="create.player.copy.overallAs"
                values={{ position: intl.formatMessage({ id: `position.${position}` }) }}
              />
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              <FormattedMessage id="create.player.copy.theirs" values={{ name }} />
            </th>
            <th scope="col" className="w-12 py-1 text-right font-normal">
              <FormattedMessage id="create.player.copy.yours" />
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className="font-semibold">
            <th scope="row" className="py-1 text-left">
              <FormattedMessage id="attribute.overall" />
            </th>
            <td className="py-1 text-right tabular-nums">
              {format.score(overallOf(theirs, position))}
            </td>
            <td className="py-1 text-right tabular-nums">
              {format.score(overallOf(yours, position))}
            </td>
          </tr>
          {groupsFor(position).map((group) => {
            const value = groupValue(theirs, group)
            return (
              <tr key={group}>
                <th scope="row" className="py-1 text-left font-normal">
                  <FormattedMessage id={`attribute.group.${group}`} />
                </th>
                <td className="py-1">
                  <span className="flex items-center justify-end gap-2">
                    <span className="hidden w-16 sm:block">
                      <ScoreBar value={value} />
                    </span>
                    <span className="tabular-nums">{format.score(value)}</span>
                  </span>
                </td>
                <td className="py-1 text-right text-text-muted tabular-nums">
                  {format.score(groupValue(yours, group))}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <Button size="sm" data-testid="person-copy-apply" onClick={onCopy}>
        <Copy aria-hidden="true" className="size-4" />
        <FormattedMessage id="create.player.copy.apply" values={{ name }} />
      </Button>
    </div>
  )
}
