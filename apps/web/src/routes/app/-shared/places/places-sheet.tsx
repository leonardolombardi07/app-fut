import {
  courtsInUse,
  maxPlaces,
  placeList,
  type Competition,
  type CourtId,
  type MatchPlace,
  type Session,
  type Venue,
  type VenueUse,
  competitionPlaces,
  sessionPlaces,
} from '@repo/domain'
import { Plus, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { FormattedMessage, useIntl } from 'react-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { IconButton } from '@/components/ui/icon-button'
import { Sheet } from '@/components/ui/sheet'
import { setCompetitionPlaces, setSessionPlaces, useVenues } from '@/lib/data'
import { CourtChips } from './court-chips'
import { placeKey, placeLabel } from './place-label'
import { PlacePickerSheet } from './place-picker'
import { VenuePreviewButton } from './venue-preview-sheet'

/** What the places are edited for. */
export type PlacesTarget =
  { kind: 'session'; session: Session } | { kind: 'competition'; competition: Competition }

/**
 * The venues and courts a pelada or championship uses, edited live: each
 * change is sent as it is made (architecture.md 19).
 */
export function PlacesSheet({
  open,
  onOpenChange,
  target,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: PlacesTarget
}) {
  const intl = useIntl()
  return (
    <Sheet
      labels={{ close: intl.formatMessage({ id: 'common.close' }) }}
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({ id: 'places.title' })}
      help={intl.formatMessage({
        id:
          target.kind === 'session'
            ? 'places.description.session'
            : 'places.description.competition',
      })}
      testId="places-sheet"
    >
      {open ? <PlacesEditor target={target} /> : null}
    </Sheet>
  )
}

/** The list and the default as one value, so a change in flight shows until the API has it. */
export type PlacesDraft = { list: VenueUse[]; main: MatchPlace | undefined }

type Draft = PlacesDraft

export function storedPlaces(target: PlacesTarget): Draft {
  if (target.kind === 'session') {
    const { session } = target
    const places = sessionPlaces(session)
    return { list: placeList(places), main: places.main }
  }
  const places = competitionPlaces(target.competition)
  return { list: placeList(places), main: places.main }
}

/**
 * The places themselves, live in their own sheet. With `form`, the pelada's
 * settings hold them until Save (architecture.md 18 "One settings sheet for a
 * pelada").
 */
export function PlacesEditor({
  target,
  form,
}: {
  target: PlacesTarget
  form?: { value: Draft; onChange: (next: Draft) => void }
}) {
  const intl = useIntl()
  const venues = useVenues()
  const [draft, setDraft] = useState<Draft>()
  const value = form?.value ?? draft ?? storedPlaces(target)
  const { list, main } = value
  const [adding, setAdding] = useState(false)
  /* The group's venues come first in the picker. */
  const groupId = target.kind === 'session' ? target.session.groupId : target.competition.groupId
  /* The default moves only before the day: a match already played keeps its place. */
  const mainLocked = target.kind === 'session' && target.session.status !== 'scheduled'

  function change(next: Draft): void {
    if (form !== undefined) {
      form.onChange(next)
      return
    }
    setDraft(next)
    const sent =
      target.kind === 'session'
        ? next.main === undefined
          ? Promise.resolve(false)
          : setSessionPlaces({
              sessionId: target.session.id,
              places: { main: next.main, uses: next.list },
            })
        : setCompetitionPlaces({
            competitionId: target.competition.id,
            places: { main: next.list[0]?.venueId ?? null, uses: next.list },
          })
    void sent.then(() => {
      /* Unless it moved on while this was on its way. */
      setDraft((current) => (current === next ? undefined : current))
    })
  }

  /** The main venue first, as the list always keeps it. */
  function withMain(nextList: VenueUse[], nextMain: MatchPlace | undefined): Draft {
    if (nextMain === undefined)
      return { list: nextList, main: nextList[0] && { venueId: nextList[0].venueId } }
    const own = nextList.find((use) => use.venueId === nextMain.venueId) ?? {
      venueId: nextMain.venueId,
      courtIds: [],
    }
    return {
      list: [own, ...nextList.filter((use) => use.venueId !== nextMain.venueId)],
      main: nextMain,
    }
  }

  function setCourts(use: VenueUse, courtIds: CourtId[]): void {
    const next = { venueId: use.venueId, courtIds }
    change({ ...value, list: list.map((row) => (row.venueId === use.venueId ? next : row)) })
  }

  return (
    <div className="flex flex-col gap-4 pb-2" data-testid="places-editor">
      {target.kind === 'session' && main !== undefined ? (
        <DefaultPlace
          venues={venues}
          list={list}
          main={main}
          locked={mainLocked}
          onChange={(place) => {
            change(withMain(list, place))
          }}
        />
      ) : null}

      {list.length === 0 ? (
        <p className="text-sm text-text-muted">
          <FormattedMessage id="places.none" />
        </p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {list.map((use, index) => {
          const venue = venues.find((row) => row.id === use.venueId)
          if (venue === undefined) return null
          const isMain = index === 0
          return (
            <li
              key={use.venueId}
              className="flex flex-col gap-2 rounded-2xl border border-border p-3"
              data-testid={`places-venue-${venue.id}`}
            >
              <div className="flex min-h-11 items-center gap-2">
                <h3 className="min-w-0 flex-1 truncate font-semibold">{venue.name}</h3>
                <VenuePreviewButton venue={venue} />
                {isMain ? (
                  <Badge tone="neutral">
                    <FormattedMessage
                      id={target.kind === 'session' ? 'places.isDefault' : 'places.main'}
                    />
                  </Badge>
                ) : (
                  <>
                    {target.kind === 'competition' ? (
                      <IconButton
                        label={intl.formatMessage({ id: 'places.makeMain' }, { venue: venue.name })}
                        data-testid={`places-main-${venue.id}`}
                        onClick={() => {
                          change(withMain(list, { venueId: venue.id }))
                        }}
                      >
                        <Star aria-hidden="true" />
                      </IconButton>
                    ) : null}
                    <IconButton
                      label={intl.formatMessage({ id: 'places.remove' }, { venue: venue.name })}
                      data-testid={`places-remove-${venue.id}`}
                      onClick={() => {
                        change({
                          ...value,
                          list: list.filter((row) => row.venueId !== use.venueId),
                        })
                      }}
                    >
                      <Trash2 aria-hidden="true" />
                    </IconButton>
                  </>
                )}
              </div>
              <CourtChips
                venue={venue}
                testId={`places-court-${venue.id}`}
                selection={{
                  kind: 'many',
                  value: use.courtIds,
                  /* The default court stays in use while it is the default. */
                  fixed:
                    target.kind === 'session' && main?.venueId === venue.id
                      ? main.courtId
                      : undefined,
                  onChange: (courtIds) => {
                    setCourts(use, courtIds)
                  },
                }}
              />
            </li>
          )
        })}
      </ul>

      {list.length >= maxPlaces ? null : (
        <Button
          variant="secondary"
          className="self-start"
          data-testid="places-add"
          onClick={() => {
            setAdding(true)
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          <FormattedMessage id={list.length === 0 ? 'places.add' : 'places.add.other'} />
        </Button>
      )}
      <PlacePickerSheet
        open={adding}
        onOpenChange={setAdding}
        groupId={groupId}
        value={undefined}
        title={intl.formatMessage({ id: list.length === 0 ? 'places.add' : 'places.add.other' })}
        exclude={list.map((use) => use.venueId)}
        onPick={(use) => {
          setAdding(false)
          const next = [...list, use]
          change(
            target.kind === 'session'
              ? { ...value, list: next }
              : withMain(next, main ?? { venueId: use.venueId }),
          )
        }}
      />
    </div>
  )
}

/** The session's default venue and court: where every new match starts. */
function DefaultPlace({
  venues,
  list,
  main,
  locked,
  onChange,
}: {
  venues: readonly Venue[]
  list: readonly VenueUse[]
  main: MatchPlace
  locked: boolean
  onChange: (place: MatchPlace) => void
}) {
  const intl = useIntl()
  const choices = list.flatMap((use) => {
    const venue = venues.find((row) => row.id === use.venueId)
    if (venue === undefined) return []
    return [
      ...courtsInUse(venue, use).map((court) => ({ venueId: venue.id, courtId: court.id })),
      { venueId: venue.id },
    ]
  })
  const byKey = new Map(choices.map((place): [string, MatchPlace] => [placeKey(place), place]))
  return (
    <Combobox
      label={intl.formatMessage({ id: 'places.default' })}
      help={intl.formatMessage({ id: locked ? 'places.default.locked' : 'places.default.help' })}
      disabled={locked}
      value={placeKey(main)}
      data-testid="places-default"
      options={choices.map((place) => ({
        value: placeKey(place),
        group: venues.find((venue) => venue.id === place.venueId)?.name ?? '',
        label: placeLabel(intl, venues, place) ?? '',
      }))}
      onValueChange={(key) => {
        const place = byKey.get(key)
        if (place !== undefined) onChange(place)
      }}
    />
  )
}
