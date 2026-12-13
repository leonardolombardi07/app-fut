import { Dialog } from '@base-ui/react/dialog'
import {
  Line,
  type Billing,
  type MemberRole,
  Position,
  copiedAttributes,
  displayName,
  fullName,
  initials,
  lineOf,
  lookAlikes,
  overallOf,
  playingProfileOf,
  type Attributes,
  type GroupId,
  type Membership,
  type PlayerId,
  type AnyPlaystyle,
} from '@repo/domain'
import {
  ClipboardList,
  ListPlus,
  Search,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { useOpenKey } from '@/components/ui/drawer'
import { FieldHelp, TextField } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Segmented } from '@/components/ui/segmented'
import { WhileOpen, useOpenChangeComplete } from '@/components/ui/sheet'
import { SidePanel, useSplitView } from '@/components/ui/side-panel'
import { ToastAnchor } from '@/lib/toast-region'
import {
  addExistingPerson,
  addPlayer,
  coreSubject,
  useMemberships,
  usePlayers,
  useStanding,
  useViewer,
  type FoundPerson,
  type NewPerson,
} from '@/lib/data'
import { CopyFrom, type CopySection } from './add-person/copy-button'
import { FindExisting, PickedPerson } from './add-person/existing'
import { BillingField } from './billing-field'
import { LookAlikes } from './add-person/look-alikes'
import { type Professional } from './add-person/professionals/pro-picker'
import { StartFrom, type Source } from './add-person/start-from'
import { StartFromOther, type FromOther } from './add-person/start-from-other'
import { useMyGroups } from './my-groups'
import { PersonSummary, type PersonStepId } from './add-person/summary'
import { DetailsFields, type Details, type DetailsChange } from './details-editor'
import { PhotoField, type PhotoValue } from './photo/photo-field'
import { SteppedForm, useSteppedForm, type Step, type StepState } from './stepped-form/stepped-form'
import { AttributeFields } from './skill/attribute-editor'
import { GuideFullScreen, GuideHelp, GuideOffer } from './skill/attribute-guide/guide-help'
import {
  AttributeDetails,
  attributeKicker,
  attributeName,
  explainedKey,
  type Explained,
  type RankingCandidate,
} from './skill/attribute-info'
import { type RatedPeer } from './skill/place-in-group'
import { PlaystyleEditor } from './skill/playstyle-editor'

type Props = {
  groupId: GroupId
  open: boolean
  onOpenChange: (open: boolean) => void
  /** After the flow closed on a person added. */
  onAdded?: (playerId: PlayerId) => void
  /** Each person added, the flow open or not: "add and continue" too. */
  onEach?: (playerId: PlayerId) => void
  /** A name already typed elsewhere: the first word is the first name, the rest the last. */
  initialName?: string
  /** What adding means where it was opened (a pelada's list...), behind the title's "?". */
  help?: string
}

/** Drawn only while open or closing: closed, it costs the screen nothing. */
export function AddPersonSheet(props: ComponentProps<typeof AddPersonContent>) {
  return (
    <WhileOpen open={props.open}>
      <AddPersonContent {...props} />
    </WhileOpen>
  )
}

/**
 * Nobody needs an account: the profile is claimed later. Someone found by the
 * search is not typed in again: only their role in this group is chosen, and
 * they are added, or invited if they have an account.
 */
function AddPersonContent(props: Props) {
  const key = useOpenKey(props.open)
  return <AddPersonFlow key={key} {...props} />
}

/** Kept on the device until the person is added. */
type PickedPhoto = Required<PhotoValue> & { blob: Blob }

/* In the order of how often each is chosen. No default: the person adding says which (C21.9). */
const roles = ['member', 'guest', 'admin'] as const satisfies readonly MemberRole[]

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

/** What gets the cursor once the step it is in shows. */
type FocusTarget = 'name' | 'role' | 'alikes' | 'search'

const stepIcons: Record<PersonStepId, LucideIcon> = {
  existing: Search,
  basic: UserRound,
  attributes: SlidersHorizontal,
  playstyles: Sparkles,
  details: ClipboardList,
}

/**
 * Adding someone, from a name alone to a whole profile, in steps that can
 * each be reached by a tap and finished from the first one with a name: the
 * same frame as creating a group, over the whole window and opened in place,
 * so whoever opened it (a lineup, a guest list) is where it was afterwards.
 * Steps a role may not use are not there for it.
 */
function AddPersonFlow({ groupId, open, onOpenChange, onAdded, onEach, initialName, help }: Props) {
  const intl = useIntl()
  const formId = useId()
  const onOpenChangeComplete = useOpenChangeComplete()
  const split = useSplitView()
  const nameField = useRef<HTMLInputElement>(null)
  const searchField = useRef<HTMLInputElement>(null)
  const roleField = useRef<HTMLDivElement>(null)
  const pickedRoleField = useRef<HTMLDivElement>(null)
  const alikesRef = useRef<HTMLDivElement>(null)
  const viewer = useViewer()
  const { can } = useStanding(groupId, viewer.playerId)
  const rates = can('ratings.edit')
  const memberships = useMemberships(groupId)
  const players = usePlayers([coreSubject(groupId)])
  /* A name typed where it was opened is who they meant: the search is a tap back. */
  const form = useSteppedForm<PersonStepId>(
    initialName === undefined || initialName.trim() === '' ? 'existing' : 'basic',
  )
  const { go } = form

  const [nickname, setNickname] = useState('')
  const [firstName, setFirstName] = useState(() => splitName(initialName).first)
  const [lastName, setLastName] = useState(() => splitName(initialName).last)
  const [role, setRole] = useState<MemberRole>()
  /* "Nao definido" is a choice of its own: the app charges them nothing until it changes. */
  const [billing, setBilling] = useState<Billing>('unset')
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
  /* A Player of another group the organizer runs, and what comes from it (owner's decision 6). */
  const [fromOther, setFromOther] = useState<FromOther>()
  const myGroups = useMyGroups()
  const otherGroupNames = new Map(
    myGroups
      .filter((mine) => mine.group.id !== groupId && mine.role === 'admin')
      .map((mine) => [mine.group.id, mine.group.name] as const),
  )
  const [showError, setShowError] = useState(false)
  const [saving, setSaving] = useState<'close' | 'another'>()
  const [added, setAdded] = useState<string>()
  /*
   * Added and closing: the form still holds its names while the sheet slides
   * away, and the new Player is no look-alike of itself. After "add another"
   * the form is empty, so a second entry of the same name is still warned.
   */
  const [closingWith, setClosingWith] = useState<PlayerId>()
  /* Invited is not in the group yet, and that is said. */
  const [invited, setInvited] = useState<string>()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<FoundPerson>()
  const [pickedRoleError, setPickedRoleError] = useState(false)
  const [bringing, setBringing] = useState(false)
  /* Look-alikes are keyed by who they are: a new match asks again. */
  const [clearedAlikes, setClearedAlikes] = useState<string>()
  const [warnedAlikes, setWarnedAlikes] = useState<string>()
  /* What a number means and where the player stands, beside the flow (or over it on a phone). */
  const [about, setAbout] = useState<Explained>()
  const [focus, setFocus] = useState<FocusTarget>()

  /* After the step it is in shows: a hidden field takes no focus. */
  useEffect(() => {
    if (focus === undefined) return
    const frame = requestAnimationFrame(() => {
      switch (focus) {
        case 'name':
          nameField.current?.focus()
          break
        case 'search':
          searchField.current?.focus()
          break
        case 'alikes':
          alikesRef.current?.focus()
          break
        case 'role': {
          const field = picked === undefined ? roleField : pickedRoleField
          field.current?.querySelector('input')?.focus()
          break
        }
      }
      setFocus(undefined)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [focus, picked])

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

  const first = firstName.trim()
  const last = lastName.trim()
  const called = nickname.trim()
  const named = first.length >= 1
  const ready = named && role !== undefined
  const whole =
    first === ''
      ? undefined
      : fullName({ firstName: first, ...(last === '' ? {} : { lastName: last }) })
  const shownName = called === '' ? whole : called
  const shownInitials = initials(shownName ?? '')
  /* Someone in the group whose name is close to this one: maybe the same person. */
  const alikes = useMemo(
    () =>
      lookAlikes(
        { firstName: first, lastName: last, nickname: called },
        members.map((member) => member.player).filter((player) => player.id !== closingWith),
      ).slice(0, lookAlikeLimit),
    [members, closingWith, first, last, called],
  )
  const alikesKey = alikes.map((alike) => alike.person.id).join(' ')
  const alikesPending = alikes.length > 0 && clearedAlikes !== alikesKey

  const candidate: RankingCandidate = {
    name: shownName ?? intl.formatMessage({ id: 'create.player.summary.unnamed' }),
    initials: shownInitials,
    photo: photo?.src,
    attributes,
    position,
  }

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
        break
      }
    }
  }

  /** All a professional has: their position and attributes, as "Copiar tudo" does for a group player. */
  function copyPro(pro: Professional): void {
    choosePosition(pro.position)
    setAttributes(copiedAttributes(pro.attributes, pro.position, pro.position))
    setSourceId(undefined)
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
  }

  /** Back to an empty "Basico", for the next one: nothing of the last is carried. */
  function clear(): void {
    setNickname('')
    setFirstName('')
    setLastName('')
    setRole(undefined)
    setBilling('unset')
    setPosition(undefined)
    setKnown({})
    setPhoto(undefined)
    setAttributes({})
    setPlaystyles([])
    setSourceId(undefined)
    setFromOther(undefined)
    setShowError(false)
    setClearedAlikes(undefined)
    setWarnedAlikes(undefined)
    setAbout(undefined)
  }

  async function submit(then: 'close' | 'another'): Promise<void> {
    if (!named || role === undefined) {
      setShowError(true)
      go('basic')
      setFocus(named ? 'role' : 'name')
      return
    }
    /* A look-alike is pointed at once; the next tap creates anyway. */
    if (alikesPending && warnedAlikes !== alikesKey) {
      setWarnedAlikes(alikesKey)
      go('basic')
      setFocus('alikes')
      return
    }
    const typed: NewPerson = {
      ...known,
      firstName: first,
      ...(last === '' ? {} : { lastName: last }),
      ...(called === '' ? {} : { nickname: called }),
      ...(position === undefined ? {} : { position }),
      role,
      ...(billing === 'unset' ? {} : { billing }),
      ...(rates ? { attributes, playstyles } : {}),
    }
    /* What the form says wins: a copied part fills only what it leaves empty. */
    const take = fromOther?.take.filter((part) =>
      part === 'attributes'
        ? Object.values(attributes).every((value) => value === undefined)
        : part === 'playstyles'
          ? playstyles.length === 0
          : typed[part] === undefined,
    )
    const person: NewPerson =
      fromOther === undefined || take === undefined
        ? typed
        : { ...typed, from: { playerId: fromOther.candidate.playerId, take } }
    setSaving(then)
    form.setSummaryOpen(false)
    const playerId = await addPlayer({
      groupId,
      person,
      ...(photo === undefined
        ? fromOther?.photo === true
          ? { copyPhotoOf: fromOther.candidate.playerId }
          : {}
        : { photo: photo.blob }),
    })
    setSaving(undefined)
    if (playerId === undefined) return
    onEach?.(playerId)
    if (then === 'close') {
      setClosingWith(playerId)
      onOpenChange(false)
      onAdded?.(playerId)
      return
    }
    clear()
    setAdded(called === '' ? first : called)
    setInvited(undefined)
    go('basic')
    setFocus('name')
  }

  function createNew(name: string): void {
    const parts = splitName(name)
    setFirstName(parts.first)
    setLastName(parts.last)
    setQuery('')
    go('basic')
    setFocus('name')
  }

  async function bring(person: FoundPerson): Promise<void> {
    if (role === undefined) {
      setPickedRoleError(true)
      setFocus('role')
      return
    }
    setBringing(true)
    const outcome = await addExistingPerson({
      groupId,
      playerId: person.playerId,
      role,
      code: person.code,
    })
    setBringing(false)
    if (outcome === undefined) return
    setInvited(displayName(person))
    setAdded(undefined)
    setPicked(undefined)
    setPickedRoleError(false)
    setQuery('')
    setRole(undefined)
    setBilling('unset')
    go('existing')
  }

  function label(id: PersonStepId): string {
    switch (id) {
      case 'existing':
        return intl.formatMessage({ id: 'create.player.existing' })
      case 'basic':
        return intl.formatMessage({ id: 'create.player.step.basic' })
      case 'attributes':
        return intl.formatMessage({ id: 'create.player.attributes' })
      case 'playstyles':
        return intl.formatMessage({ id: 'create.player.playstyles' })
      case 'details':
        return intl.formatMessage({ id: 'create.player.step.details' })
    }
  }
  /* Rating is the organizers' (ratings.edit): without it the two steps are not there at all. */
  const stepIds: readonly PersonStepId[] = rates
    ? ['existing', 'basic', 'attributes', 'playstyles', 'details']
    : ['existing', 'basic', 'details']

  const status =
    added === undefined && invited === undefined ? null : (
      <p
        role="status"
        className="rounded-xl bg-surface-muted px-3 py-2 text-sm"
        data-testid={invited === undefined ? 'person-added' : 'person-invited'}
      >
        {invited === undefined ? (
          <FormattedMessage id="create.player.added" values={{ name: added }} />
        ) : (
          <FormattedMessage id="create.player.existing.invited" values={{ name: invited }} />
        )}
      </p>
    )

  const startFrom =
    members.length === 0 && !rates ? null : (
      <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
        <StartFrom
          members={members}
          rates={rates}
          sourceId={sourceId}
          onSourceChange={(id) => {
            setSourceId(id)
          }}
          onCopyAll={copyAll}
          onCopyPro={copyPro}
        />
      </div>
    )

  /* Only for who runs another group: the Players of those groups, never this one's. */
  const startFromOther =
    otherGroupNames.size === 0 ? null : (
      <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
        <StartFromOther
          groupId={groupId}
          groupNames={otherGroupNames}
          rates={rates}
          value={fromOther}
          onChange={(next) => {
            setFromOther(next)
            if (next === undefined) return
            /* The names show in the form, where they may be edited: the form wins over the copy. */
            setFirstName(next.candidate.firstName)
            setLastName(next.candidate.lastName ?? '')
            setNickname(next.candidate.nickname ?? '')
          }}
        />
      </div>
    )

  const bodies: Record<PersonStepId, ReactNode> = {
    existing: (
      <div className="flex flex-col gap-4">
        {invited === undefined ? null : status}
        <FindExisting
          groupId={groupId}
          query={query}
          searchRef={searchField}
          onQueryChange={setQuery}
          onPick={(person) => {
            setPicked(person)
            setPickedRoleError(false)
          }}
          onCreateNew={createNew}
        />
      </div>
    ),
    basic: (
      <div className="flex flex-col gap-5">
        {added === undefined ? null : status}
        {startFromOther}
        <PhotoField
          initials={shownInitials}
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
          <div className="grid grid-cols-1 gap-3 @lg/stepped:grid-cols-2">
            <TextField
              ref={nameField}
              label={intl.formatMessage({ id: 'person.firstName' })}
              required
              value={firstName}
              maxLength={40}
              autoComplete="off"
              data-testid="person-name"
              onChange={(event) => {
                setFirstName(event.target.value)
              }}
              {...(showError && !named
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

          <div ref={roleField} data-testid="person-role">
            <Segmented<MemberRole>
              label={intl.formatMessage({ id: 'create.player.role' })}
              showLabel
              required
              help={intl.formatMessage({ id: 'create.player.role.help' })}
              value={role}
              {...(showError && role === undefined
                ? { error: intl.formatMessage({ id: 'create.player.role.error' }) }
                : {})}
              onValueChange={setRole}
              options={roles.map((value) => ({
                value,
                label: intl.formatMessage({ id: `member.role.${value}` }),
              }))}
            />
          </div>
          <BillingField value={billing} onValueChange={setBilling} testId="person-billing" />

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
            </div>
          </div>
        </form>
      </div>
    ),
    attributes: (
      <div className="flex flex-col gap-4">
        {startFrom}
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
        <CopyFrom
          section="attributes"
          source={source}
          members={members}
          onCopy={(from) => {
            copyPicked('attributes', from)
          }}
        />
        <AttributeFields
          attributes={attributes}
          position={position}
          peers={peers}
          onAbout={setAbout}
          onChange={setAttributes}
        />
      </div>
    ),
    playstyles: (
      <div className="flex flex-col gap-3">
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
        </div>
      </div>
    ),
    details: (
      <div className="flex flex-col gap-4">
        {/* Whoever does not rate players starts from someone here: it copies position and details. */}
        {rates ? null : startFrom}
        <div className="flex flex-col gap-1">
          <CopyFrom
            section="details"
            source={source}
            members={members}
            onCopy={(from) => {
              copyPicked('details', from)
            }}
          />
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
    ),
  }

  const changed: Record<Exclude<PersonStepId, 'basic'>, boolean> = {
    existing: false,
    attributes: Object.keys(attributes).length > 0,
    playstyles: playstyles.length > 0,
    details: Object.keys(known).length > 0,
  }
  const optional = intl.formatMessage({ id: 'create.player.step.optional' })
  const filled = intl.formatMessage({ id: 'create.player.step.filled' })
  const steps: Step<PersonStepId>[] = stepIds.map((id) => {
    /* Only "Basico" is needed to add someone; every other step may be left as it comes. */
    const state: StepState =
      id === 'basic' ? (ready ? 'ready' : 'required') : changed[id] ? 'set' : 'default'
    return {
      id,
      label: label(id),
      icon: stepIcons[id],
      state,
      ...(id === 'basic' ? {} : { stateText: changed[id] ? filled : optional }),
      ...(id === 'existing'
        ? { forward: intl.formatMessage({ id: 'create.player.step.existing.forward' }) }
        : {}),
      content: bodies[id],
    }
  })
  const summarySteps = Object.fromEntries(
    steps.map((step) => [step.id, { label: step.label, icon: step.icon }]),
  )

  const pending = saving !== undefined
  const missing = [
    ...(named ? [] : [intl.formatMessage({ id: 'person.firstName' })]),
    ...(role === undefined ? [intl.formatMessage({ id: 'create.player.role' })] : []),
  ]
  const another = intl.formatMessage({ id: 'create.player.submitAnother' })
  /* Searching is not adding: the final actions show once there is someone new to add. */
  const actions =
    form.current === 'existing' ? null : (
      <div className="flex items-center gap-2">
        {/* Where the footer is short of room the second action is its icon, named on hover and by ear. */}
        <IconButton
          label={another}
          className="@xl/stepped:hidden"
          disabled={pending}
          data-testid="person-submit-another-icon"
          onClick={() => {
            void submit('another')
          }}
        >
          <ListPlus aria-hidden="true" className="size-5" />
        </IconButton>
        <Button
          variant="secondary"
          className="hidden @xl/stepped:inline-flex"
          pending={saving === 'another'}
          disabled={pending}
          data-testid="person-submit-another"
          onClick={() => {
            void submit('another')
          }}
        >
          {another}
        </Button>
        <Button
          pending={saving === 'close'}
          disabled={pending}
          data-testid="person-submit"
          onClick={() => {
            void submit('close')
          }}
        >
          <FormattedMessage id="roster.add.submit" />
        </Button>
      </div>
    )

  const summary = (
    <PersonSummary
      name={shownName}
      fullName={whole}
      initials={shownInitials}
      photo={photo?.src}
      role={role}
      position={position}
      overall={rates ? overallOf(attributes, position) : undefined}
      playstyles={rates ? playstyles.length : undefined}
      details={Object.keys(known).length}
      showError={showError}
      steps={summarySteps}
      onGo={go}
    />
  )

  const title = intl.formatMessage({ id: 'roster.add.title' })

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        /* Escape in the panel closes the panel: what was typed for this person stays. */
        if (!next && details.reason === 'escape-key' && about !== undefined) {
          setAbout(undefined)
          return
        }
        onOpenChange(next)
      }}
      onOpenChangeComplete={onOpenChangeComplete}
    >
      <Dialog.Portal>
        <Dialog.Popup
          data-testid="add-person-sheet"
          initialFocus={form.current === 'existing' ? searchField : nameField}
          className="pt-safe fixed inset-0 z-50 flex bg-surface text-text"
        >
          <GuideFullScreen>
            <div className="pb-safe flex min-w-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-1 border-b border-border py-1 pr-2 pl-4 md:pl-6">
                <Dialog.Title className="min-w-0 truncate text-lg font-semibold">
                  {title}
                </Dialog.Title>
                {help === undefined ? null : <FieldHelp label={title} help={help} />}
                <span className="flex-1" />
                <IconButton
                  label={intl.formatMessage({ id: 'common.close' })}
                  data-testid="add-person-close"
                  onClick={() => {
                    onOpenChange(false)
                  }}
                >
                  <X aria-hidden="true" />
                </IconButton>
              </div>
              <ToastAnchor />
              <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4">
                <div className="mx-auto w-full max-w-7xl py-4">
                  {/* Hidden, not dropped, while a found person is picked: "Voltar" finds it as it was. */}
                  <div hidden={picked !== undefined}>
                    <SteppedForm
                      form={form}
                      steps={steps}
                      showError={showError}
                      disabled={pending}
                      host="full-screen"
                      testId="person-steps"
                      alert={
                        showError && missing.length > 0 ? (
                          <p
                            role="alert"
                            className="text-sm text-danger"
                            data-testid="person-incomplete"
                          >
                            <FormattedMessage
                              id="create.player.missing"
                              values={{ fields: intl.formatList(missing) }}
                            />
                          </p>
                        ) : null
                      }
                      submit={actions}
                      summary={{
                        title: intl.formatMessage({ id: 'create.player.summary' }),
                        content: summary,
                        footer: (
                          <Button
                            fullWidth
                            pending={saving === 'close'}
                            disabled={pending}
                            onClick={() => {
                              void submit('close')
                            }}
                          >
                            <FormattedMessage id="roster.add.submit" />
                          </Button>
                        ),
                      }}
                    />
                  </div>
                  {picked === undefined ? null : (
                    <div
                      className="mx-auto flex w-full max-w-xl flex-col gap-5"
                      ref={pickedRoleField}
                    >
                      <PickedPerson
                        person={picked}
                        role={role}
                        roles={roles}
                        roleError={
                          pickedRoleError && role === undefined
                            ? intl.formatMessage({ id: 'create.player.role.error' })
                            : undefined
                        }
                        onRoleChange={setRole}
                        billing={billing}
                        onBillingChange={setBilling}
                      />
                      <div className="sticky bottom-3 z-10 flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3 sm:flex-row sm:justify-end">
                        <Button
                          variant="secondary"
                          disabled={bringing}
                          data-testid="person-picked-back"
                          onClick={() => {
                            setPicked(undefined)
                          }}
                        >
                          <FormattedMessage id="create.player.existing.back" />
                        </Button>
                        <Button
                          pending={bringing}
                          data-testid="person-picked-submit"
                          onClick={() => {
                            void bring(picked)
                          }}
                        >
                          <FormattedMessage
                            id={`create.player.existing.submit.${picked.account}`}
                          />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            {about === undefined ? null : (
              <SidePanel
                key={explainedKey(about)}
                open
                fill={split ? 'parent' : 'viewport'}
                onClose={() => {
                  setAbout(undefined)
                }}
                title={attributeName(intl, about)}
                kicker={attributeKicker(intl, about)}
                labels={{
                  close: intl.formatMessage({ id: 'common.close' }),
                  resize: intl.formatMessage({ id: 'attribute.info.resize' }),
                }}
                testId="attribute-panel"
              >
                {/* Its rows do not lead away: following one would leave this person unsaved. */}
                <AttributeDetails
                  groupId={groupId}
                  attribute={about}
                  candidate={candidate}
                  linked={false}
                />
              </SidePanel>
            )}
          </GuideFullScreen>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
