import {
  ClockTime,
  GameFormat,
  GroupName,
  centavos,
  parseCentavos,
  type Centavos,
  type GroupColour,
  type GroupIcon,
  type VenueId,
} from '@repo/domain'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/field'
import { Segmented } from '@/components/ui/segmented'
import { Stepper } from '@/components/ui/stepper'
import { createGroup, setGroupIdentity, uploadGroupPicture, useVenues } from '@/lib/data'
import { pageHead } from '@/lib/head'
import { Screen, Section } from '../../-shared/screen'
import { HeaderColourPicker, IconPicker } from '../-shared/look-pickers'
import { NewVenueSheet } from '../../-shared/places/new-venue-sheet'
import { DaysField } from './-index/days-field'
import { courtOfDay, dayAt, type DayDraft } from './-index/draft'
import { AvatarChoice, type AvatarKind } from '../-shared/avatar-choice'
import { PictureField, type PictureDraft } from './-index/picture-field'
import { PlacesField } from './-index/places-field'

export const Route = createFileRoute('/app/grupo/novo/')({
  head: () => pageHead({ title: 'meta.group.create.title' }),
  component: NewGroupScreen,
})

const sizeOf: Record<GameFormat, number> = { society: 7, futsal: 5, campo: 11 }

/** A price as typed. Empty is free; anything that is not a price is `undefined`. */
function priceOf(typed: string): Centavos | undefined {
  if (typed.trim() === '') return centavos(0)
  const value = parseCentavos(typed)
  return value === undefined || value < 0 ? undefined : value
}

/*
 * Target: from nothing to a group with a roster in under ten minutes. The
 * shortest way through is a name and one place: the place brings its first
 * day, and the defaults start from that place's court.
 *
 * Asked in the order a group is made of: what it is called and looks like,
 * where it plays, on which days at those places, and what a new pelada starts
 * from. On a phone the icon and colour come last, since a group needs neither.
 */
function NewGroupScreen() {
  const intl = useIntl()
  const navigate = useNavigate()
  const venues = useVenues()

  const [name, setName] = useState('')
  const [picture, setPicture] = useState<PictureDraft>()
  const [icon, setIcon] = useState<GroupIcon | null>(null)
  const [avatarKind, setAvatarKind] = useState<AvatarKind>('icon')
  const [colour, setColour] = useState<GroupColour | null>(null)
  const [placeIds, setPlaceIds] = useState<readonly VenueId[]>([])
  const [days, setDays] = useState<readonly DayDraft[]>([])
  /* Left alone, the format and team size follow the main day's court. */
  const [pickedFormat, setPickedFormat] = useState<GameFormat>()
  const [pickedSize, setPickedSize] = useState<number>()
  const [dropIn, setDropIn] = useState('30')
  const [monthly, setMonthly] = useState('')
  const [addingVenue, setAddingVenue] = useState(false)
  const [showError, setShowError] = useState(false)
  const [sending, setSending] = useState(false)

  const places = placeIds.flatMap((id) => venues.find((venue) => venue.id === id) ?? [])
  const [mainDay, ...otherDays] = days
  const mainCourt = mainDay === undefined ? undefined : courtOfDay(venues, mainDay)
  const format = pickedFormat ?? mainCourt?.format ?? 'society'
  const size =
    pickedSize ??
    (pickedFormat === undefined ? mainCourt?.playersPerTeam : undefined) ??
    sizeOf[format]

  const named = GroupName.safeParse(name)
  const dropInFee = priceOf(dropIn)
  const monthlyFee = priceOf(monthly)
  const shownName = name.trim() || intl.formatMessage({ id: 'newGroup.namePlaceholder' })

  /* Every place has a day and every day a time: nothing chosen here is dropped on the way. */
  const complete =
    named.success &&
    mainDay !== undefined &&
    dropInFee !== undefined &&
    monthlyFee !== undefined &&
    places.every((place) => days.some((day) => day.venueId === place.id)) &&
    days.every((day) => ClockTime.safeParse(day.startTime).success)

  /*
   * By id and from the latest state: a venue put in the app a moment ago calls
   * this from the render before it, where the list of venues does not have it yet.
   */
  function addPlace(venueId: VenueId): void {
    const venue = venues.find((row) => row.id === venueId)
    setPlaceIds((current) => (current.includes(venueId) ? current : [...current, venueId]))
    /* A place is in the group only through a day there, so it comes with one. */
    setDays((current) =>
      current.some((day) => day.venueId === venueId)
        ? current
        : [...current, dayAt(venueId, venue, current.at(-1))],
    )
  }

  function addDay(venueId: VenueId | undefined): void {
    /* Where there is still no day; else where the last one is. */
    const unused = places.find((place) => !days.some((day) => day.venueId === place.id))
    const last = days.at(-1)
    const venue =
      places.find((place) => place.id === venueId) ??
      unused ??
      places.find((place) => place.id === last?.venueId) ??
      places[0]
    if (venue === undefined) return
    setDays([...days, dayAt(venue.id, venue, last)])
  }

  async function submit(): Promise<void> {
    if (!complete) {
      setShowError(true)
      return
    }
    setSending(true)
    const groupId = await createGroup({
      name: named.data,
      ...(icon === null ? {} : { icon }),
      ...(colour === null ? {} : { colour }),
      format,
      playersPerTeam: size,
      dropInFee,
      monthlyFee,
      slots: [mainDay, ...otherDays],
    })
    if (groupId === undefined) {
      setSending(false)
      return
    }
    /* The picture is one of the group's files, so it waits for the group. A failure is reported, and the group stays. */
    if (picture !== undefined) {
      const avatar = await uploadGroupPicture(groupId, picture.blob)
      if (avatar !== undefined) await setGroupIdentity({ groupId, avatar })
    }
    void navigate({ to: '/app/grupo/$groupId/jogadores', params: { groupId } })
  }

  return (
    <Screen
      title={intl.formatMessage({ id: 'newGroup.title' })}
      /* The header shows the group as it will look, as it is being made. */
      group={{
        name: shownName,
        ...(icon === null ? {} : { icon }),
        ...(colour === null ? {} : { colour }),
      }}
      back={{ to: '/app/voce' }}
    >
      {/*
       * One column in the order above. With room: the group beside its places
       * and days, and the defaults in a third column once that fits.
       */}
      <div className="flex flex-col gap-6 @4xl/screen:grid @4xl/screen:grid-cols-2 @4xl/screen:items-start @4xl/screen:gap-x-10 @7xl/screen:grid-cols-3">
        <div className="contents @4xl/screen:flex @4xl/screen:flex-col @4xl/screen:gap-6">
          <div className="order-1">
            <Section title={intl.formatMessage({ id: 'newGroup.identity' })}>
              <div className="flex flex-col gap-4">
                <TextField
                  label={intl.formatMessage({ id: 'newGroup.name' })}
                  required
                  placeholder={intl.formatMessage({ id: 'newGroup.namePlaceholder' })}
                  value={name}
                  maxLength={40}
                  disabled={sending}
                  onChange={(event) => {
                    setName(event.target.value)
                  }}
                  data-testid="group-name"
                  {...(showError && !named.success
                    ? { error: intl.formatMessage({ id: 'newGroup.error' }) }
                    : {})}
                />
              </div>
            </Section>
          </div>
          <div className="order-3">
            <Section
              title={intl.formatMessage({ id: 'newGroup.look' })}
              help={intl.formatMessage({ id: 'newGroup.look.help' })}
            >
              <div className="flex flex-col gap-4">
                <AvatarChoice
                  kind={avatarKind}
                  onKindChange={setAvatarKind}
                  image={
                    <PictureField
                      name={shownName}
                      icon={icon}
                      colour={colour}
                      value={picture}
                      onChange={(next) => {
                        setPicture(next)
                        /* A picture replaces the icon: the group is one or the other. */
                        if (next !== undefined) setIcon(null)
                      }}
                      disabled={sending}
                    />
                  }
                  icon={
                    <IconPicker
                      name={shownName}
                      legend="hidden"
                      value={picture === undefined ? icon : undefined}
                      onChange={(next) => {
                        setIcon(next)
                        setPicture(undefined)
                      }}
                      disabled={sending}
                    />
                  }
                />
                <HeaderColourPicker value={colour} onChange={setColour} disabled={sending} />
              </div>
            </Section>
          </div>
        </div>

        <div className="order-2 grid grid-cols-1 gap-6 @7xl/screen:col-span-2 @7xl/screen:grid-cols-2 @7xl/screen:items-start @7xl/screen:gap-x-10">
          <div className="flex flex-col gap-6">
            <PlacesField
              venues={venues}
              places={places}
              days={days}
              showError={showError}
              disabled={sending}
              onAdd={addPlace}
              onRemove={(venueId) => {
                setPlaceIds(placeIds.filter((id) => id !== venueId))
                setDays(days.filter((day) => day.venueId !== venueId))
              }}
              onAddDay={addDay}
              onNew={() => {
                setAddingVenue(true)
              }}
            />
            <DaysField
              places={places}
              days={days}
              showError={showError}
              disabled={sending}
              onChange={setDays}
              onAdd={() => {
                addDay(undefined)
              }}
            />
          </div>

          <Section
            title={intl.formatMessage({ id: 'newGroup.defaults' })}
            help={intl.formatMessage({ id: 'newGroup.defaults.help' })}
          >
            <div className="@container flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4">
              <Segmented
                label={intl.formatMessage({ id: 'newGroup.format' })}
                help={intl.formatMessage({ id: 'newGroup.format.help' })}
                showLabel
                required
                disabled={sending}
                value={format}
                onValueChange={(next) => {
                  setPickedFormat(next)
                  setPickedSize(undefined)
                }}
                options={GameFormat.options.map((value) => ({
                  value,
                  label: intl.formatMessage({ id: `format.${value}` }),
                }))}
              />
              <Stepper
                label={intl.formatMessage({ id: 'newGroup.size' })}
                help={intl.formatMessage({ id: 'newGroup.size.help' })}
                required
                decreaseLabel={intl.formatMessage({ id: 'team.size.less' })}
                increaseLabel={intl.formatMessage({ id: 'team.size.more' })}
                min={2}
                max={11}
                disabled={sending}
                value={size}
                testId="group-size"
                onValueChange={setPickedSize}
              />
              <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
                <TextField
                  label={intl.formatMessage({ id: 'newGroup.dropIn' })}
                  help={intl.formatMessage({ id: 'newGroup.dropIn.help' })}
                  inputMode="decimal"
                  value={dropIn}
                  disabled={sending}
                  data-testid="group-dropInFee"
                  onChange={(event) => {
                    setDropIn(event.target.value)
                  }}
                  {...(showError && dropInFee === undefined
                    ? { error: intl.formatMessage({ id: 'newGroup.money.error' }) }
                    : {})}
                />
                <TextField
                  label={intl.formatMessage({ id: 'newGroup.monthly' })}
                  help={intl.formatMessage({ id: 'newGroup.monthly.help' })}
                  inputMode="decimal"
                  value={monthly}
                  disabled={sending}
                  data-testid="group-monthlyFee"
                  onChange={(event) => {
                    setMonthly(event.target.value)
                  }}
                  {...(showError && monthlyFee === undefined
                    ? { error: intl.formatMessage({ id: 'newGroup.money.error' }) }
                    : {})}
                />
              </div>
            </div>
          </Section>
        </div>
      </div>

      {/* Always within reach: over the phone's bar, and at the foot of the window from there up. */}
      <div className="bottom-over-nav sticky z-10 flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3 @2xl/screen:flex-row @2xl/screen:items-center @2xl/screen:justify-end">
        {showError && !complete ? (
          <p role="alert" className="text-sm text-danger" data-testid="group-incomplete">
            <FormattedMessage id="newGroup.incomplete" />
          </p>
        ) : null}
        <Button
          className="w-full @2xl/screen:w-auto"
          disabled={sending}
          data-testid="group-submit"
          onClick={() => {
            void submit()
          }}
        >
          <FormattedMessage id="newGroup.submit" />
        </Button>
      </div>

      <NewVenueSheet
        open={addingVenue}
        onOpenChange={setAddingVenue}
        near={placeIds[0]}
        onCreated={(venueId) => {
          setAddingVenue(false)
          addPlace(venueId)
        }}
      />
    </Screen>
  )
}
