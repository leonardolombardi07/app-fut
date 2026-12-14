import { competitionPlaces, placeCourts, sessionPlaces } from '@repo/domain'
import { MapPin } from 'lucide-react'
import { useState } from 'react'
import { useIntl } from 'react-intl'
import { IconButton } from '@/components/ui/icon-button'
import { lazySheet } from '@/components/ui/sheet'
import { coreSubject, cupSubject, daySubject, useNamedVenues } from '@/lib/data'
import { type PlacesTarget } from './places-sheet'

const editor = lazySheet(() => import('./places-sheet').then((module) => module.PlacesSheet))

export function PlacesButton({
  target,
  open: openElsewhere,
}: {
  target: PlacesTarget
  /**
   * Where the places are edited inside a larger sheet (a pelada's settings):
   * opens that, and fetches its code ahead of the press, instead of a sheet of
   * their own.
   */
  open?: { onOpen: () => void; onIntent: () => void }
}) {
  const intl = useIntl()
  const venues = useNamedVenues(
    target.kind === 'session'
      ? [daySubject(target.session.id), coreSubject(target.session.groupId)]
      : [
          cupSubject(target.competition.id),
          ...(target.competition.groupId === undefined
            ? []
            : [coreSubject(target.competition.groupId)]),
        ],
  )
  const [open, setOpen] = useState(false)
  const places =
    target.kind === 'session'
      ? sessionPlaces(target.session)
      : competitionPlaces(target.competition)
  const listed = placeCourts(venues, places)
  const courts = listed.reduce((sum, row) => sum + row.courts.length, 0)
  const label =
    listed.length > 1
      ? intl.formatMessage({ id: 'places.open.count' }, { venues: listed.length, courts })
      : intl.formatMessage({ id: 'places.open' })
  const intent =
    openElsewhere === undefined
      ? editor.intent
      : {
          onPointerEnter: openElsewhere.onIntent,
          onFocus: openElsewhere.onIntent,
          onTouchStart: openElsewhere.onIntent,
        }

  return (
    <>
      <IconButton
        label={label}
        data-testid="places-open"
        className="relative sm:size-9 [&>svg]:size-4.5"
        {...intent}
        onClick={() => {
          if (openElsewhere === undefined) setOpen(true)
          else openElsewhere.onOpen()
        }}
      >
        <MapPin aria-hidden="true" />
        {listed.length > 1 ? (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0 min-w-4 rounded-full bg-action px-1 text-center text-xs leading-4 font-semibold text-on-action"
          >
            {listed.length}
          </span>
        ) : null}
      </IconButton>
      {openElsewhere === undefined ? (
        <editor.Sheet open={open} onOpenChange={setOpen} target={target} />
      ) : null}
    </>
  )
}
