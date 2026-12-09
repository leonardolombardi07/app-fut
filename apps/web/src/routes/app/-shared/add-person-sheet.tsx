import {
  Line,
  type MemberRole,
  Position,
  copiedAttributes,
  displayName,
  fullName,
  initials,
  lineOf,
  lookAlikes,
  playingProfileOf,
  type Attributes,
  type GroupId,
  type Membership,
  type PlayerId,
  type AnyPlaystyle,
} from '@repo/domain'
import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ComponentProps } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Drawer, useOpenKey } from '@/components/ui/drawer'
import { FieldHelp, TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { WhileOpen } from '@/components/ui/sheet'
import {
  addExistingPerson,
  addPlayer,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
  type FoundPerson,
  type NewPerson,
} from '@/lib/data'
import { cn } from '@/lib/cn'
import { Comparison } from './add-person/comparison'
import { CopyFrom, hasSection, type CopySection } from './add-person/copy-button'
import { FindExisting, PickedPerson } from './add-person/existing'
import { LookAlikes } from './add-person/look-alikes'
import { type Professional } from './add-person/professionals/pro-picker'
import { StartFrom, type Source } from './add-person/start-from'
import { DetailsFields, type Details, type DetailsChange } from './details-editor'
import { PhotoField, type PhotoValue } from './photo/photo-field'
import { AttributeFields } from './skill/attribute-editor'
import { GuideHelp, GuideOffer } from './skill/attribute-guide/guide-help'
import { type RatedPeer } from './skill/place-in-group'
import { PlaystyleEditor } from './skill/playstyle-editor'

type Props = {
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
  /** After the drawer closed on a person added. */
  onAdded?: (playerId: PlayerId) => void
  /** Each person added, the drawer open or not: "add and continue" too. */
  onEach?: (playerId: PlayerId) => void
  /** A name already typed elsewhere: the first word is the first name, the rest the last. */
  initialName?: string
  /** What adding means where it was opened (a pelada's list...), behind the title's "?". */
  help?: string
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
 * Nobody needs an account: the profile is claimed later. Someone found by the
 * search is not typed in again: only their role in this group is chosen, and
 * they are added, or invited if they have an account.
 */
function AddPersonSheetContent(props: Props) {
  const key = useOpenKey(props.open)
  return <AddPersonDrawer key={key} {...props} />
}

/** Kept on the device until the person is added. */
type PickedPhoto = Required<PhotoValue> & { blob: Blob }

/** The usual one for someone new first: a member (C20.4); a guest only on purpose. */
const roles = ['member', 'guest', 'admin'] as const satisfies readonly MemberRole[]

type Copied = {
  section: CopySection | 'all' | 'pro'
  name: string
  /** The position came along, as the new player had none. */
  withPosition?: boolean
}

/** At most this many look-alikes are shown: more is a common first name, and a full name narrows it. */
const lookAlikeLimit = 3

type Known = Omit<Details, 'position' | 'ageBand'>

/** `undefined` leaves it, `null` forgets it. */
function merged<Value>(
  current: Value | undefined,
  change: Value | null | undefined,
): Value | undefined {
  if (change === undefined) return current
  return change ?? undefined
}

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

/**
 * Never anything personal. What the source does not say is cleared, so the
 * copy is theirs and not a mix.
 */
function withPlayingOf(known: Known, source: Source, main: Position | undefined): Known {
  const profile = playingProfileOf(source.player)
  const others = (profile.otherPositions ?? []).filter((other) => other !== main)
  return applied(known, {
    foot: profile.foot ?? null,
    weakFoot: profile.weakFoot ?? null,
    skillMoves: profile.skillMoves ?? null,
    otherPositions: others.length === 0 ? null : others,
  })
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
  help,
}: Props) {
  const intl = useIntl()
  const formId = useId()
  const firstField = useRef<HTMLInputElement>(null)
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const rates = can('ratings.edit')
  const memberships = useMemberships(groupId)
  const players = usePlayers()

  const [nickname, setNickname] = useState('')
  const [firstName, setFirstName] = useState(() => splitName(initialName).first)
  const [lastName, setLastName] = useState(() => splitName(initialName).last)
  const [role, setRole] = useState<MemberRole>('member')
  /* No default: a position nobody said is no position. */
  const [position, setPosition] = useState<Position>()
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
  const [copied, setCopied] = useState<Copied>()
  const [showError, setShowError] = useState(false)
  const [saving, setSaving] = useState<'close' | 'another'>()
  const [added, setAdded] = useState<string>()
  /* Invited is not in the group yet, and that is said. */
  const [invited, setInvited] = useState<string>()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<FoundPerson>()
  const [bringing, setBringing] = useState(false)
  /* Look-alikes are keyed by who they are: a new match asks again. */
  const [clearedAlikes, setClearedAlikes] = useState<string>()
  const [warnedAlikes, setWarnedAlikes] = useState<string>()
  const alikesRef = useRef<HTMLDivElement>(null)

  const members = useMemo(
    () =>
      memberships.flatMap((membership): Source[] => {
        const player = players.get(membership.playerId)
        return player ? [{ membership, player }] : []
      }),
    [memberships, players],
  )
  /* Everyone already in the group: where the new player's numbers sit among theirs. */
  const peers = useMemo(
    () =>
      members.map((member): RatedPeer => ({
        attributes: member.membership.attributes,
        position: member.player.position,
      })),
    [members],
  )
  const source = members.find((row) => row.membership.id === sourceId)
  const sourceName = source === undefined ? undefined : displayName(source.player)

  const first = firstName.trim()
  const last = lastName.trim()
  const called = nickname.trim()
  const valid = first.length >= 1
  /* Someone in the group whose name is close to this one: maybe the same person. */
  const alikes = useMemo(
    () =>
      lookAlikes(
        { firstName: first, lastName: last, nickname: called },
        members.map((member) => member.player),
      ).slice(0, lookAlikeLimit),
    [members, first, last, called],
  )
  const alikesKey = alikes.map((alike) => alike.person.id).join(' ')
  const alikesPending = alikes.length > 0 && clearedAlikes !== alikesKey

  function choosePosition(next: Position | undefined): void {
    setPosition(next)
    if (next !== undefined && known.otherPositions?.includes(next)) {
      setKnown(
        applied(known, {
          otherPositions: known.otherPositions.filter((other) => other !== next),
        }),
      )
    }
  }

  function copy(section: CopySection, from: Source): void {
    const name = displayName(from.player)
    switch (section) {
      case 'position':
        choosePosition(from.player.position)
        break
      case 'details':
        setKnown(withPlayingOf(known, from, position))
        break
      case 'playstyles':
        setPlaystyles([...(from.membership.playstyles ?? [])])
        break
      case 'attributes': {
        /* Their position comes along when there is none yet, or their groups would not show. */
        const main = position ?? from.player.position
        if (position === undefined && main !== undefined) choosePosition(main)
        setAttributes(copiedAttributes(from.membership.attributes, from.player.position, main))
        setCopied({ section, name, withPosition: position === undefined && main !== undefined })
        return
      }
    }
    setCopied({ section, name })
  }

  /** Only the scale: their attributes, and their position when the new player has none. */
  function startFromPro(pro: Professional): void {
    const main = position ?? pro.position
    if (position === undefined) choosePosition(pro.position)
    setAttributes(copiedAttributes(pro.attributes, pro.position, main))
    setSourceId(undefined)
    setCopied({ section: 'pro', name: pro.name, withPosition: position === undefined })
  }

  /** The look-alike is who they meant: that person, as if just added. */
  function pickExisting(playerId: PlayerId): void {
    onEach?.(playerId)
    onOpenChange(false)
    onAdded?.(playerId)
  }

  /** Who it is copied from becomes the starting player too. */
  function copyPicked(section: CopySection, from: Source): void {
    setSourceId(from.membership.id)
    copy(section, from)
  }

  function copyAll(from: Source): void {
    const main = from.player.position
    setPosition(main)
    setKnown(withPlayingOf(known, from, main))
    if (rates) {
      setPlaystyles([...(from.membership.playstyles ?? [])])
      setAttributes(copiedAttributes(from.membership.attributes, main, main))
    }
    setCopied({ section: 'all', name: displayName(from.player) })
  }

  function copiedNote(section: Copied['section']) {
    if (copied?.section !== section) return null
    const id =
      section === 'attributes' && copied.withPosition === true
        ? 'create.player.copied.attributesPosition'
        : section === 'pro' && copied.withPosition === true
          ? 'create.player.copied.proPosition'
          : (`create.player.copied.${section}` as const)
    return (
      <p role="status" className="text-sm text-text-muted" data-testid={`person-copied-${section}`}>
        <FormattedMessage id={id} values={{ name: copied.name }} />
      </p>
    )
  }

  async function submit(then: 'close' | 'another'): Promise<void> {
    if (!valid) {
      setShowError(true)
      firstField.current?.focus()
      return
    }
    /* A look-alike is pointed at once; the next tap creates anyway. */
    if (alikesPending && warnedAlikes !== alikesKey) {
      setWarnedAlikes(alikesKey)
      alikesRef.current?.focus()
      return
    }
    const person: NewPerson = {
      ...known,
      firstName: first,
      ...(last === '' ? {} : { lastName: last }),
      ...(called === '' ? {} : { nickname: called }),
      ...(position === undefined ? {} : { position }),
      role,
      ...(rates ? { attributes, playstyles } : {}),
    }
    setSaving(then)
    const playerId = await addPlayer({
      groupId,
      person,
      ...(photo === undefined ? {} : { photo: photo.blob }),
    })
    setSaving(undefined)
    if (playerId === undefined) return
    onEach?.(playerId)
    if (then === 'close') {
      onOpenChange(false)
      onAdded?.(playerId)
      return
    }
    /* Same role and position for the next one. Organizer is never carried: it is chosen for one person. */
    if (role === 'admin') setRole('member')
    setAdded(called === '' ? first : called)
    setInvited(undefined)
    setNickname('')
    setFirstName('')
    setLastName('')
    setKnown({})
    setPhoto(undefined)
    setAttributes({})
    setPlaystyles([])
    setSourceId(undefined)
    setCopied(undefined)
    setShowError(false)
    setClearedAlikes(undefined)
    setWarnedAlikes(undefined)
    firstField.current?.focus()
  }

  function createNew(name: string): void {
    const split = splitName(name)
    setFirstName(split.first)
    setLastName(split.last)
    setQuery('')
    firstField.current?.focus()
  }

  async function bring(person: FoundPerson): Promise<void> {
    setBringing(true)
    const outcome = await addExistingPerson({
      groupId,
      playerId: person.playerId,
      account: person.account,
      role,
      code: person.code,
    })
    setBringing(false)
    if (outcome === undefined) return
    if (outcome === 'added') {
      onEach?.(person.playerId)
      onOpenChange(false)
      onAdded?.(person.playerId)
      return
    }
    setInvited(displayName(person))
    setAdded(undefined)
    setPicked(undefined)
    setQuery('')
    if (role === 'admin') setRole('member')
  }

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size={rates && picked === undefined ? 'wide' : 'base'}
      title={intl.formatMessage({ id: 'roster.add.title' })}
      {...(help === undefined ? {} : { help })}
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      initialFocus={firstField}
      testId="add-person-sheet"
      footer={
        picked === undefined ? (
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
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row md:justify-end">
            <Button
              variant="secondary"
              className="sm:flex-1 md:flex-none"
              disabled={bringing}
              data-testid="person-picked-back"
              onClick={() => {
                setPicked(undefined)
              }}
            >
              <FormattedMessage id="create.player.existing.back" />
            </Button>
            <Button
              className="sm:flex-1 md:flex-none"
              pending={bringing}
              data-testid="person-picked-submit"
              onClick={() => {
                void bring(picked)
              }}
            >
              <FormattedMessage id={`create.player.existing.submit.${picked.account}`} />
            </Button>
          </div>
        )
      }
    >
      {picked === undefined ? null : (
        <PickedPerson person={picked} role={role} roles={roles} onRoleChange={setRole} />
      )}
      <div
        className={cn(
          'grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-x-8',
          picked !== undefined && 'hidden',
        )}
      >
        <div className="flex min-w-0 flex-col gap-5">
          {added === undefined ? null : (
            <p role="status" className="rounded-xl bg-surface-muted px-3 py-2 text-sm">
              <FormattedMessage id="create.player.added" values={{ name: added }} />
            </p>
          )}
          {invited === undefined ? null : (
            <p
              role="status"
              className="rounded-xl bg-surface-muted px-3 py-2 text-sm"
              data-testid="person-invited"
            >
              <FormattedMessage id="create.player.existing.invited" values={{ name: invited }} />
            </p>
          )}

          <FindExisting
            groupId={groupId}
            query={query}
            onQueryChange={setQuery}
            onPick={setPicked}
            onCreateNew={createNew}
          />

          {members.length === 0 && !rates ? null : (
            <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
              <StartFrom
                members={members}
                position={position}
                rates={rates}
                sourceId={sourceId}
                onSourceChange={(id) => {
                  setSourceId(id)
                  setCopied(undefined)
                }}
                onCopyAll={copyAll}
                onPickPro={startFromPro}
              />
              {copiedNote('all')}
              {copiedNote('pro')}
            </div>
          )}

          <PhotoField
            initials={initials(
              called === ''
                ? fullName({ firstName: first, ...(last === '' ? {} : { lastName: last }) })
                : called,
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
              /* Portalled, but React bubbles it to a form it was opened from (a championship's). */
              event.stopPropagation()
              void submit('close')
            }}
          >
            <TextField
              label={intl.formatMessage({ id: 'person.displayName' })}
              placeholder={intl.formatMessage({ id: 'person.displayName.placeholder' })}
              value={nickname}
              maxLength={24}
              autoComplete="off"
              data-testid="person-display-name"
              onChange={(event) => {
                setNickname(event.target.value)
              }}
              help={intl.formatMessage({ id: 'person.displayName.hint' })}
            />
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
            {alikesPending ? (
              <LookAlikes
                ref={alikesRef}
                alikes={alikes}
                warned={warnedAlikes === alikesKey}
                onUse={pickExisting}
                onDifferent={() => {
                  setClearedAlikes(alikesKey)
                }}
              />
            ) : null}

            <div data-testid="person-role">
              <Segmented<MemberRole>
                label={intl.formatMessage({ id: 'create.player.role' })}
                showLabel
                help={intl.formatMessage({ id: 'create.player.role.help' })}
                value={role}
                onValueChange={setRole}
                options={roles.map((value) => ({
                  value,
                  label: intl.formatMessage({ id: `member.role.${value}` }),
                }))}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Combobox<Position | ''>
                label={intl.formatMessage({ id: 'create.player.position' })}
                help={intl.formatMessage({ id: 'create.player.position.help' })}
                placeholder={intl.formatMessage({ id: 'create.player.position.placeholder' })}
                value={position}
                data-testid="person-position"
                options={[
                  ...(position === undefined
                    ? []
                    : [{ value: '' as const, label: intl.formatMessage({ id: 'position.none' }) }]),
                  ...Line.options.flatMap((line) =>
                    Position.options
                      .filter((each) => lineOf(each) === line)
                      .map((each) => ({
                        value: each,
                        label: intl.formatMessage({ id: `position.${each}` }),
                        group: intl.formatMessage({ id: `line.${line}` }),
                      })),
                  ),
                ]}
                onValueChange={(next) => {
                  choosePosition(next === '' ? undefined : next)
                }}
              />
              <div className="flex flex-col gap-1">
                <CopyFrom
                  section="position"
                  source={source}
                  members={members}
                  onCopy={(from) => {
                    copyPicked('position', from)
                  }}
                />
                {copiedNote('position')}
              </div>
            </div>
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
            <div className="flex flex-col gap-4 border-t border-border p-3">
              <div className="flex flex-col gap-1">
                <CopyFrom
                  section="details"
                  source={source}
                  members={members}
                  onCopy={(from) => {
                    copyPicked('details', from)
                  }}
                />
                {copiedNote('details')}
              </div>
              <DetailsFields
                details={{
                  ...known,
                  ...(position === undefined ? {} : { position }),
                  ageBand: 'adult',
                }}
                testId="person-details"
                onChange={(change) => {
                  setKnown(applied(known, change))
                }}
              />
            </div>
          </details>

          {rates ? (
            <section className="flex flex-col gap-2 border-t border-border pt-5">
              <PlaystyleEditor
                label={intl.formatMessage({ id: 'create.player.playstyles' })}
                position={position}
                value={playstyles}
                onChange={setPlaystyles}
                hintId="create.player.playstyles.hint"
                testId="person-playstyles"
              />
              <div className="flex flex-col gap-1">
                <CopyFrom
                  section="playstyles"
                  source={source}
                  members={members}
                  onCopy={(from) => {
                    copyPicked('playstyles', from)
                  }}
                />
                {copiedNote('playstyles')}
              </div>
            </section>
          ) : null}
        </div>

        {rates ? (
          <section className="flex min-w-0 flex-col gap-3 max-lg:border-t max-lg:border-border max-lg:pt-5 lg:border-l lg:border-border lg:pl-8">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <h3 className="flex items-center gap-1 font-semibold">
                <FormattedMessage id="create.player.attributes" />
                <FieldHelp
                  label={intl.formatMessage({ id: 'create.player.attributes' })}
                  help={intl.formatMessage({ id: 'create.player.attributes.help' })}
                />
              </h3>
              <GuideHelp look="link" target="scale" className="-mr-4" />
            </div>
            <GuideOffer />
            {source === undefined ||
            sourceName === undefined ||
            !hasSection('attributes', source) ? (
              <CopyFrom
                section="attributes"
                source={undefined}
                members={members}
                onCopy={(from) => {
                  copyPicked('attributes', from)
                }}
              />
            ) : (
              <Comparison
                name={sourceName}
                theirs={source.membership.attributes}
                yours={attributes}
                position={position}
                onCopy={() => {
                  copy('attributes', source)
                }}
              />
            )}
            {copiedNote('attributes')}
            <AttributeFields
              attributes={attributes}
              position={position}
              peers={peers}
              onChange={setAttributes}
            />
          </section>
        ) : null}
      </div>
    </Drawer>
  )
}
